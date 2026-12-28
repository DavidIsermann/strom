import {
  Color,
  DynamicDrawUsage,
  type Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  type MeshStandardMaterial,
  Vector3,
} from 'three'
import { Path, seeded, wrap, type XYZ } from '../world/path'
import { contactShadow } from './contact'
import { vehicle, halfWheelbase, type Model } from './vehicle'

const vanColours = [0, 2, 5, 8]
const colours = [
  0xe7e6df, 0x456880, 0xbec5ca, 0x8b302a, 0x303b47, 0xd8d2c5, 0x498081, 0x8a98ab, 0xedeee9, 0xb86832,
  0x49555d, 0x2d4b68,
].map((c) => new Color(c))

/** One speed per lane. Even neighbouring slots at opposite jitter limits
 * retain at least half the nominal interval, including across the repeat. */
export function lane(points: XYZ[], speed: number, spacing: number, seed: number, secondShare: number) {
  const path = new Path(points, false)
  const random = seeded(seed)
  const phase = random() * spacing
  const slots = Array.from({ length: 32 }, () => ({
    offset: (random() - 0.5) * spacing * 0.5,
    model: Number(random() < secondShare),
    colour: Math.floor(random() * colours.length),
  }))
  const centre = path.position(path.length / 2)
  return { path, centre, speed, spacing, phase, slots }
}

type Lane = ReturnType<typeof lane>

// The bridge shares one material with deck, balusters and tram. Only
// instanced cars use the paint colour and the custom coverage attribute.
const vehicleShader: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  if (!shader.instancingColor) return
  // The models use uv for the finish instead of deck grain.
  shader.vertexShader =
    'attribute float coverage; varying float surfaceKind;\n' +
    shader.vertexShader.replace(
      '#include <color_vertex>',
      `
        surfaceKind = uv.x;
        vColor = vec4(color * (uv.x == 1.0 ? instanceColor : vec3(1.0)), coverage);
      `,
    )
  shader.fragmentShader =
    'varying float surfaceKind;\n' +
    shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
          // Screen-door coverage avoids transparent sorting and fades the
          // emissive lenses together with the shell, without another pass.
          if (vColor.a < 1.0 && vColor.a <= fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;
          diffuseColor.rgb = vec3(1.0);
        `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = surfaceKind > 1.5 ? .17 : surfaceKind > .5 ? .31 : .65;',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = surfaceKind > 1.5 ? .32 : .11;',
      )
}

export function fleet(
  parent: Group,
  material: MeshStandardMaterial,
  models: [Model, Model],
  lanes: Lane[],
  range: number,
) {
  const capacity = lanes.reduce((n, l) => n + Math.ceil(l.path.length / l.spacing) + 1, 1)
  material.onBeforeCompile = vehicleShader
  const cars = models.map((name) => {
    const mesh = new InstancedMesh(vehicle(name), material, capacity)
    const coverage = new InstancedBufferAttribute(new Float32Array(capacity), 1)
    mesh.geometry.setAttribute('coverage', coverage.setUsage(DynamicDrawUsage))
    mesh.name = name
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0, colours[0])
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.receiveShadow = true
    reset(mesh)
    mesh.visible = false
    parent.add(mesh)
    return { mesh, coverage, half: halfWheelbase(name), van: name === 'Transporter' }
  })
  const shadow = contactShadow(capacity)
  shadow.instanceMatrix.array.fill(0)
  // One contact batch belongs to the moving models, never to the static
  // span. Both instance meshes have identity object transforms.
  cars[0].mesh.add(shadow)
  const scale = new Vector3()
  const matrix = new Matrix4(),
    forward = new Vector3(),
    right = new Vector3(),
    up = new Vector3()
  // Clear only recycled entries. A seek back to a smaller set reproduces
  // the complete buffers, including the inactive tail of each instance list.
  function reset(mesh: InstancedMesh) {
    mesh.instanceMatrix.array.fill(0, 0, 16 * mesh.count)
    mesh.instanceColor?.array.fill(0, 0, 3 * mesh.count)
    mesh.count = 0
  }
  function update(x: number, z: number, time: number) {
    reset(shadow)
    for (const { mesh, coverage } of cars) {
      coverage.array.fill(0, 0, mesh.count)
      reset(mesh)
    }
    for (const { path, centre, speed, spacing, phase, slots } of lanes) {
      const radius = path.length / 2 + range
      if ((centre.x - x) ** 2 + (centre.z - z) ** 2 > radius ** 2) continue
      const shift = wrap(time * speed + phase, slots.length * spacing)
      const first = Math.ceil(-shift / spacing - 0.25)
      const last = Math.floor((path.length - shift) / spacing + 0.25)
      for (let j = first; j <= last; j++) {
        const slot = slots[wrap(j, slots.length)]
        const s = j * spacing + shift + slot.offset
        const edge = Math.min(s, path.length - s) - 3
        if (edge <= 0) continue
        const { model, colour } = slot
        const { mesh, coverage, half, van } = cars[model]
        // Fit the rigid wheelbase to the actual facets of the slab. The
        // surveyed centreline can sit several cm above them at a crest.
        const a = path.position(s - half)
        if ((a.x - x) ** 2 + (a.z - z) ** 2 > (range + half) ** 2) continue
        const b = path.position(s + half)
        const cx = (a.x + b.x) / 2,
          cz = (a.z + b.z) / 2
        const distance = Math.hypot(cx - x, cz - z)
        if (distance >= range) continue
        forward
          .set(b.x - a.x, b.y - a.y, b.z - a.z)
          .normalize()
          .multiplyScalar(Math.sign(speed))
        right.set(-forward.z, 0, forward.x).normalize()
        up.crossVectors(right, forward)
        matrix.makeBasis(forward, up, right).setPosition(cx, (a.y + b.y) / 2, cz)
        const fade = Math.min(1, edge / Math.abs(speed), (range - distance) / 80)
        coverage.setX(mesh.count, fade * fade * (3 - 2 * fade))
        mesh.setMatrixAt(mesh.count, matrix)
        if (distance < 115) {
          const size = Math.min(fade, (115 - distance) / 35)
          scale.set(
            (size * half) / 1.36,
            size * (van ? 1.48 : mesh.name === 'Kombi' ? 1.055 : 1),
            size * (van ? 1.07 : 1),
          )
          shadow.setMatrixAt(shadow.count++, matrix.scale(scale))
        }
        mesh.setColorAt(mesh.count++, colours[van ? vanColours[colour % vanColours.length] : colour])
      }
    }
    shadow.visible = shadow.count > 0
    if (shadow.visible) {
      // Keep the shared batch visible even on a van-only stretch.
      const owner = cars[0].mesh.count ? cars[0].mesh : cars[1].mesh
      if (shadow.parent !== owner) owner.add(shadow)
      shadow.instanceMatrix.needsUpdate = true
      shadow.computeBoundingSphere()
    }
    for (const { mesh, coverage } of cars) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = coverage.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
  return {
    update,
    dispose() {
      shadow.geometry.dispose()
      shadow.dispose()
      for (const { mesh } of cars) {
        mesh.geometry.dispose()
        mesh.dispose()
      }
    },
  }
}
