import { BufferGeometry, DoubleSide, Float32BufferAttribute, MeshBasicMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Builder, marinePaint, type Vec } from '../riverlife/geometry'
import { site, type Boat, type Moorings } from './layout'

export const steel = 0x9eafb5,
  white = 0xedece4,
  rubber = 0x18202b,
  teak = 0xb58257,
  glass = 0x274157
export const sides = [-1, 1]

/** Open, tapered section for rigging and thin rails. No end caps at joints. */
export function spar(b: Builder, a: Vec, c: Vec, r: number, colour: number, end = r, n = 3) {
  const d = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
  const p = (Math.abs(d.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).cross(d).normalize()
  const q = new Vector3().crossVectors(d, p)
  function rim(origin: Vec, radius: number, i: number): Vec {
    const t = (i * Math.PI * 2) / n
    const u = radius * Math.cos(t),
      v = radius * Math.sin(t)
    return [origin[0] + u * p.x + v * q.x, origin[1] + u * p.y + v * q.y, origin[2] + u * p.z + v * q.z]
  }
  for (let i = 0; i < n; i++)
    b.quad(rim(a, r, i), rim(a, r, i + 1), rim(c, end, i + 1), rim(c, end, i), colour)
}

export function paint(clock: { value: number }, dusk: { value: boolean }) {
  const material = marinePaint(dusk)
  material.name = 'Marina · Lack, Glas und Schwell'
  material.side = DoubleSide
  const windows = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    windows.call(material, shader, renderer)
    shader.uniforms.marinaTime = clock
    shader.vertexShader =
      /*glsl*/ `
      uniform float marinaTime;
      attribute vec3 moored;
      varying vec3 berth;
      varying float pane;
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          /*glsl*/ `
      #include <beginnormal_vertex>
      // Roll in the local cross-section about the longitudinal waterline.
      float cycle = marinaTime * (1.12 + .04 * moored.y) + moored.y;
      float lean = .008 * sin(cycle * .81 + moored.y) * moored.z;
      objectNormal.yz += lean * vec2(-objectNormal.z, objectNormal.y);
    `,
        )
        .replace(
          '#include <begin_vertex>',
          /*glsl*/ `
      #include <begin_vertex>
      transformed.yz += lean * vec2(moored.x - position.z, position.y);
      transformed.y += moored.z * (.026 * sin(cycle) + .008 * sin(cycle * 1.91));
      pane = glazing;
      // Negative y identifies stationary horizontal dock boards.
      berth = transformed;
      if (moored.y == 0. && normal.y > .99 && position.y >= .51 && position.y <= .605)
        berth.y = -10.0;
    `,
        )
    shader.fragmentShader =
      /*glsl*/ `
      uniform float marinaTime;
      varying vec3 berth;
      varying float pane;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          /*glsl*/ `
      #include <color_fragment>
      if (berth.y < -5.) {
        // Fade sub-pixel seams before the moving eye turns them into moiré.
        float plank = berth.x * 5.4;
        float seam = abs(fract(plank) - .5);
        float px = max(.001, fwidth(plank));
        float rnd = fract(sin(floor(plank+.5)*5.637)*152.3);
        float joint = 1. - smoothstep(.024, .026+px, seam);
        diffuseColor.rgb *= .84 + (.16*rnd - .56*joint) * (1.-smoothstep(.15,.83,px));
      } else {
        // A narrow wet stripe, with soft reflected wavelets on the topsides.
        float line = smoothstep(.0,.48,berth.y);
        float bounce = sin(berth.x*3.1+berth.z*2.7+marinaTime*1.72);
        diffuseColor.rgb *= .65 + .35*line;
        diffuseColor.rgb += vec3(.016,.038,.041) * (.66+.34*bounce) * (1.-smoothstep(.2,1.18,berth.y));
      }
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /*glsl*/ `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .235, pane);
    `,
        )
  }
  return material
}

/** One VBO set per sector. Keep fittings last in the index so removing
 * subpixel details at a distance requires no buffer upload or extra draw. */
export class Sector {
  readonly lights: { x: number; z: number; y: number; boat?: Boat }[] = []
  private core: BufferGeometry[] = []
  private fittings: BufferGeometry[] = []
  add(model: (b: Builder, fine: Builder) => void, boat?: Boat) {
    const b = new Builder(0),
      fine = new Builder(2)
    model(b, fine)
    for (const [x, y, z] of b.lenses) {
      // Same quarter-turn as the mesh below, before the mirrored root.
      const u = boat ? boat.u + boat.heading * z : x
      const v = boat ? boat.v - boat.heading * x : z
      this.lights.push({ ...site(u, v), y, boat })
    }
    for (const part of [b, fine]) {
      const g = part.finish()
      const pos = g.attributes.position
      const motion = new Float32Array(pos.count * 3)
      if (boat) {
        for (let i = 0; i < pos.count; i++) {
          motion[3 * i] = boat.v
          motion[3 * i + 1] = boat.phase
          // The dock end of each warp stays fixed to its cleat.
          motion[3 * i + 2] =
            Math.min(1, Math.abs(pos.getZ(i) - boat.mooring)) * (boat.kind === 'tjalk' ? 0.45 : 1)
        }
        g.rotateY((boat.heading * Math.PI) / 2)
        g.translate(boat.u, 0, boat.v)
      }
      g.setAttribute('moored', new Float32BufferAttribute(motion, 3))
      const target = part === b ? this.core : this.fittings
      target.push(g)
    }
  }
  finish() {
    const coarse = this.core.reduce((sum, g) => sum + g.index!.count, 0)
    const parts = [...this.core, ...this.fittings]
    const geometry = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    geometry.computeBoundingSphere()
    geometry.boundingSphere!.radius += 0.4
    return { geometry, coarse }
  }
}

export function shadeMaterial() {
  const m = new MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  m.forceSinglePass = true
  m.name = 'Kontaktschatten · Handelshafen'
  return m
}

/** Soft penumbra on the existing water surface. The actual hull and cabin
 * reflections come from Flusslicht via the indexed glazing attribute. */
export function shade(group: Moorings) {
  const vertices: number[] = [],
    colours: number[] = [],
    indices: number[] = []
  function patch(u: number, v: number, w: number, d: number, boat?: Boat) {
    const first = vertices.length / 3
    function add(x: number, z: number, alpha: number) {
      vertices.push(u + x, 0.012, v + z)
      colours.push(0.008, 0.023, 0.027, alpha)
    }
    const n = boat ? 16 : 4
    for (const edge of [false, true]) {
      for (let j = 0; j < n; j++) {
        const t = (j * 2 * Math.PI) / n
        const x = boat ? Math.cos(t) : j === 0 || j === 3 ? -1 : 1
        const z = boat ? Math.sin(t) * (1 - 0.18 * x * boat.heading) : j < 2 ? -1 : 1
        const blur = edge ? (boat ? 1.48 : 0.74) : 0
        add(x * (w / 2 + blur) + blur * 0.26, z * (d / 2 + blur), edge ? 0 : 0.62)
      }
    }
    for (let i = 0; i < n; i++) {
      const a = first + i,
        b = first + ((i + 1) % n)
      indices.push(a, b, a + n, b, b + n, a + n)
      if (i > 0 && i < n - 1) indices.push(first, a, b)
    }
  }
  for (const f of group.floats) patch(f.u, f.v, f.width, f.depth)
  for (const b of group.boats) patch(b.u, b.v, b.length, b.beam, b)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 4))
  geometry.setIndex(indices)
  return geometry
}
