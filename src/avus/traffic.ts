import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Uint8BufferAttribute,
  Vector3,
} from 'three'
import { car } from '../ferry/coachwork'
import { scarlet } from '../ferry/ship'
import { Builder } from '../riverlife/geometry'
import { mix, seeded, wrap } from '../world/path'
import { fall, lane, length, spacing, type Row } from './alignment'
import { dx, dz, x0, z0 } from './survey'

const palette = [
  0xd4d8d6, 0x676f78, 0xbeb9ac, 0x3e5365, 0x9b443a, 0xe2e1d8, 0x454a52, 0x739192, 0xa0acb1,
].map((hex) => new Color(hex))

// Tag the existing ferry models once. Instance paint only affects the
// bodywork, leaving the glass, tyres, reflectors and lamps untinted.
function coachwork(van: boolean) {
  const b = new Builder(1)
  car(b, 0xffffff, van)
  const l = van ? 2.36 : 2.08
  b.quad([-0.88, 0.036, -l], [-0.88, 0.036, l], [0.88, 0.036, l], [0.88, 0.036, -l], 0x383839)
  const geometry = b.finish()
  const color = geometry.getAttribute('color')
  const kind = new Uint8Array(color.count)
  const head = new Color(0xfff3cf),
    tail = new Color(scarlet),
    c = new Color()
  for (let i = 0; i < kind.length; i++) {
    c.fromBufferAttribute(color, i)
    if (c.r === c.g && c.g === c.b) kind[i] = 1
    else if (c.r > 0.1 && Math.abs(c.g / c.r - head.g / head.r) < 0.0001) kind[i] = 2
    else if (c.r > 0.1 && Math.abs(c.g / c.r - tail.g / tail.r) < 0.0001) kind[i] = 3
  }
  geometry.setAttribute('finish', new Uint8BufferAttribute(kind, 1))
  geometry.deleteAttribute('warm')
  geometry.deleteAttribute('glazing')
  return geometry
}

function paint(dusk: { value: boolean }) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.43, metalness: 0.1 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.avusDusk = dusk
    shader.vertexShader =
      'attribute float finish; varying float lens;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
        #include <color_vertex>
        if (finish != 1.) vColor.rgb = color;
        lens = finish;
      `,
      )
    // Tags 4 and 5 are the glass and the dull rubber of the parked cars.
    shader.fragmentShader =
      'varying float lens; uniform bool avusDusk;\n' +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        if(lens > 3.5) roughnessFactor = lens < 4.5 ? .14 : .88;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(avusDusk && lens > 1.5 && lens < 3.5)
          outgoingLight += lens < 2.5 ? vec3(3.75,3.46,2.77) : vec3(2.55,.055,.012);
        #include <opaque_fragment>
      `,
        )
  }
  return material
}

const travel = 255
export function traffic(root: Group, rows: Row[]) {
  const dusk = { value: false }
  const material = paint(dusk)
  const fleets = [false, true].map((van) => {
    const mesh = new InstancedMesh(coachwork(van), material, 24)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0, palette[0])
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.name = van ? 'AVUS · Transporter' : 'AVUS · Pkw'
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.count = 0
    root.add(mesh)
    return mesh
  })
  const random = seeded(115)
  const streams = [1, -1].flatMap((sign) =>
    [0, 1].map((slow) => {
      const size = slow ? 159 : 328
      const speed = (slow ? 23.6 : 27.5) + random()
      const cars = Array.from({ length: 12 }, () => ({
        phase: (random() - 0.5) * size * 0.58,
        mesh: fleets[slow && random() < 0.23 ? 1 : 0],
        color: palette[Math.floor(random() * palette.length)],
      }))
      return { sign, speed, size, cars, r: 0.35 + lane * (slow + 0.5) }
    }),
  )
  const matrix = new Matrix4()
  const nose = new Vector3(),
    across = new Vector3(),
    up = new Vector3()
  function update(u: number, time: number) {
    for (let i = 0; i < fleets.length; i++) fleets[i].count = 0
    for (let i = 0; i < streams.length; i++) {
      const { sign, speed, size, cars, r } = streams[i]
      const shift = sign * (time + 1.22) * speed
      const first = Math.floor((u - travel - shift) / size),
        last = Math.ceil((u + travel - shift) / size)
      for (let j = first; j <= last; j++) {
        const car = cars[wrap(j, cars.length)]
        const at = j * size + shift + car.phase
        if (at < 3 || at > length - 3 || Math.abs(at - u) > travel) continue
        const n = Math.floor(at / spacing)
        const a = rows[n],
          b = rows[n + 1],
          t = (at - a.u) / spacing
        const d = mix(a.inside, b.inside, t) + r
        const v = mix(a.mid, b.mid, t) + sign * d
        const y = mix(a.y, b.y, t) - d * fall
        const lateral = b.mid - a.mid + sign * (b.inside - a.inside)
        const rise = b.y - a.y - (b.inside - a.inside) * fall
        nose
          .set(dx * spacing - dz * lateral, rise, dz * spacing + dx * lateral)
          .normalize()
          .multiplyScalar(sign)
        across.set(nose.z, fall, -nose.x).normalize()
        up.crossVectors(nose, across).normalize()
        across.crossVectors(up, nose)
        matrix.makeBasis(across, up, nose).setPosition(x0 + at * dx - v * dz, y, z0 + at * dz + v * dx)
        const mesh = car.mesh
        mesh.setColorAt(mesh.count, car.color)
        mesh.setMatrixAt(mesh.count++, matrix)
      }
    }
    for (let i = 0; i < fleets.length; i++) {
      const mesh = fleets[i]
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }
  return {
    material,
    update,
    setDusk(enabled: boolean) {
      dusk.value = enabled
    },
  }
}
