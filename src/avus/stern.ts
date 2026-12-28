import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  ShapeUtils,
  Uint8BufferAttribute,
  Vector2,
  Vector3,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { car, cars, halfWidth, tyre } from '../ferry/coachwork'
import { samples } from '../landwege/surfaces'
import { Builder, type Vec } from '../riverlife/geometry'
import type { Circuit } from '../world/course'
import { clamp, mix, offset } from '../world/path'
import type { Ground } from './alignment'
import {
  banks,
  covers,
  kiosk,
  lamp,
  markings,
  parked,
  patches,
  signs,
  type Bed,
  type Parked,
  type Spot,
} from './stern-survey'

// Asphalt edges of the Krone, see havelweg/profile. The paving starts there
// and takes the place of the gutter and the leafy shoulder. The lane itself
// belongs to the road stage and stays untouched.
const edges = { [-1]: -3.15, [1]: 1.65 }
const gutter = 0.2
const joint = 0.03
const pitch = 1.5

const beds: Record<Bed | 'earth' | 'paint', [kind: number, colour: number]> = {
  concrete: [0, 0x9d998d],
  walk: [1, 0x8f8b82],
  worn: [1, 0x86827a],
  asphalt: [1, 0x6d6c69],
  ramp: [1, 0x5f6061],
  grit: [2, 0x8c806c],
  earth: [2, 0x6b5b41],
  paint: [3, 0xd9d6c9],
}

/** Follow the cross-section of the road at its edge, then the surveyed
 * terrain. The fallback relief has a wooded bank here. Stay near road level
 * and let that bank bury the paving instead of climbing it. */
export function paving(course: Circuit, ground: Ground) {
  const nodes: { x: number; y: number; z: number; s: number }[] = []
  course.points.forEach((p, i) => {
    const s = course.distances[i]
    if (s > 2630 && s < 2800) nodes.push({ x: p.x, y: p.y, z: p.z, s })
  })
  return (x: number, z: number) => {
    let best = Infinity,
      road = 0,
      side = 0
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1],
        b = nodes[i]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const d = Math.hypot(a.x + t * dx - x, a.z + t * dz - z)
      if (d >= best) continue
      best = d
      road = mix(a.y, b.y, t)
      side = dx * (z - a.z) - dz * (x - a.x) > 0 ? 1 : -1
    }
    const reach = Math.max(0, best - Math.abs(edges[side < 0 ? -1 : 1]) - gutter)
    let sum = 0,
      top = -Infinity
    for (const [u, v, r] of [
      [0, 0, 0],
      [1, 0, 1.1],
      [-1, 0, 1.1],
      [0, 1, 1.1],
      [0, -1, 1.1],
      [0.7, 0.7, 0.8],
      [-0.7, 0.7, 0.8],
      [0.7, -0.7, 0.8],
      [-0.7, -0.7, 0.8],
    ]) {
      const y = ground(x + u * r, z + v * r)
      sum += y
      top = Math.max(top, y)
    }
    const t = clamp(reach / 6, 0, 1)
    const target = mix(road + joint, sum / 9 + 0.1, t * t * (3 - 2 * t))
    // The clamp for local rises starts beyond the road, whose own bed and
    // shoulder the terrain already keeps below the paving.
    const rise = Math.max(target, mix(target, top + 0.06, clamp(reach / 1.5, 0, 1)))
    // Level with the pedals clear for 4.5 m, then room for the forest side.
    return Math.min(rise, road + 0.045 + 0.1 * Math.max(0, reach - 4.2))
  }
}

function clip(ring: Spot[], axis: 0 | 1, limit: number, keep: 1 | -1) {
  const out: Spot[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    const p = (a[axis] - limit) * keep,
      q = (b[axis] - limit) * keep
    if (p >= 0) out.push(a)
    if ((p > 0 && q < 0) || (p < 0 && q > 0)) {
      const t = p / (p - q)
      out.push([mix(a[0], b[0], t), mix(a[1], b[1], t)])
    }
  }
  return out
}

type Height = (x: number, z: number) => number

/** Cars whose bay is not covered by the bank of the fallback relief. */
export const standing = (height: Height, ground: Ground) =>
  parked.filter(({ x, z, yaw }) =>
    [1.4, -1.4].every((d) =>
      [0.8, -0.8].every((r) => {
        const u = x + Math.sin(yaw) * d + Math.cos(yaw) * r,
          v = z + Math.cos(yaw) * d - Math.sin(yaw) * r
        return ground(u, v) <= height(u, v) - 0.01
      }),
    ),
  )

// Daylight fades below a parked car. The dark core ends just inside the body
// and the rim runs out in front of it.
const shelter = { core: 0.12, rim: 0.42, dark: 0.36 }
const frame = ({ x, z, yaw, van, scale }: Parked) => {
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  return {
    half: halfWidth * scale,
    end: (van ? cars.van : cars.compact).end * scale,
    across: ([u, , v]: number[]) => (u - x) * c - (v - z) * s,
    along: ([u, , v]: number[]) => (u - x) * s + (v - z) * c,
  }
}
export function contact(car: Parked, x: number, z: number) {
  const { half, end, across, along } = frame(car)
  const p = [x, 0, z]
  const { core, rim, dark } = shelter
  const t = Math.max(
    (Math.abs(across(p)) - half + core) / (core + rim),
    (Math.abs(along(p)) - end + core) / (core + rim),
  )
  return mix(dark, 1, clamp(t, 0, 1))
}

/** Cut a face along the outlines of that shade. Every piece stays in the
 * plane of the face, so the shade can neither float nor flicker. */
function carve(face: number[][], car: Parked) {
  const { half, end, across, along } = frame(car)
  const { core, rim } = shelter
  const apart = [
    [across, half],
    [along, end],
  ] as const
  for (const [axis, size] of apart) {
    const v = face.map(axis)
    if (Math.min(...v) >= size + rim || Math.max(...v) <= -size - rim) return [face]
  }
  const cut = (ring: number[][], axis: (p: number[]) => number, at: number) => {
    const low: number[][] = [],
      high: number[][] = []
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const p = axis(a) - at,
        q = axis(b) - at
      if (p <= 0) low.push(a)
      if (p >= 0) high.push(a)
      if (p * q >= 0) return
      const edge = a.map((v, k) => mix(v, b[k], p / (p - q)))
      low.push(edge)
      high.push(edge)
    })
    return [low, high]
  }
  // Set aside what lies beyond the rim, only the rest needs the core lines.
  const pieces: number[][][] = []
  let rest = face
  for (const [axis, size] of apart)
    for (const sign of [-1, 1]) {
      const [near, beyond] = cut(rest, (p) => sign * axis(p), size + rim)
      if (beyond.length > 2) pieces.push(beyond)
      if (near.length < 3) return pieces
      rest = near
    }
  let inner = [rest]
  for (const [axis, size] of apart)
    for (const at of [core - size, size - core])
      inner = inner.flatMap((ring) => cut(ring, axis, at).filter((part) => part.length > 2))
  return [...pieces, ...inner]
}

/** One indexed draw for slabs, asphalt, soft edges and paint. */
export function surface(course: Circuit, height: Height, ground: Ground) {
  const row = standing(height, ground)
  const pos: number[] = [],
    rgb: number[] = [],
    kind: number[] = [],
    index: number[] = []
  const tint = new Color(),
    sand = new Color(beds.grit[1])
  function sheet(bed: keyof typeof beds) {
    const [code, colour] = beds[bed]
    const shared = new Map<string, number>()
    const vertex = ([x, y, z, drift = 0]: number[]) => {
      const key = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500)
      let i = shared.get(key)
      if (i === undefined) {
        shared.set(key, (i = pos.length / 3))
        pos.push(x, y, z)
        tint.set(colour).lerp(sand, drift)
        for (const car of row) tint.multiplyScalar(contact(car, x, z))
        rgb.push(tint.r * 255, tint.g * 255, tint.b * 255)
        kind.push(code)
      }
      return i
    }
    const put = (a: number[], b: number[], c: number[]) => {
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
      if (Math.abs(up) < 1e-5) return
      const [i, j, k] = [a, up > 0 ? b : c, up > 0 ? c : b].map(vertex)
      if (i !== j && j !== k && k !== i) index.push(i, j, k)
    }
    return (...face: number[][]) => {
      let pieces = [face]
      for (const car of row) pieces = pieces.flatMap((piece) => carve(piece, car))
      for (const p of pieces) for (let i = 2; i < p.length; i++) put(p[0], p[i - 1], p[i])
    }
  }
  const on = ([x, z]: Spot, lift = 0): Vec => [x, height(x, z) + lift, z]

  // Stations of the road mesh, so both edges run through the same points.
  function rim(side: 1 | -1, from: number, to: number, beyond: number, lift: number) {
    const stops = [from, ...course.distances.filter((s) => s > from + 0.05 && s < to - 0.05), to]
    return stops.map((s): Vec => {
      const p = offset(course.at(s, 3.8), edges[side] + side * beyond, lift)
      return [p.x, p.y, p.z]
    })
  }

  for (const { bed, outline, road } of patches) {
    const face = sheet(bed)
    let ring = outline
    if (road) {
      const near = rim(road.side, road.from, road.to, -0.02, 0.003)
      const far = rim(road.side, road.from, road.to, gutter, joint)
      for (let i = 1; i < near.length; i++) {
        face(near[i - 1], near[i], far[i])
        face(near[i - 1], far[i], far[i - 1])
      }
      ring = [...outline, ...far.map(([x, , z]): Spot => [x, z]).reverse()]
    }
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1])
    for (let i = Math.floor(Math.min(...xs) / pitch); i * pitch < Math.max(...xs); i++) {
      const strip = clip(clip(ring, 0, i * pitch, 1), 0, (i + 1) * pitch, -1)
      for (let j = Math.floor(Math.min(...zs) / pitch); j * pitch < Math.max(...zs); j++) {
        const cell = clip(clip(strip, 1, j * pitch, 1), 1, (j + 1) * pitch, -1)
        if (cell.length < 3) continue
        const points = cell.map(([x, z]) => new Vector2(x, z))
        for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
          face(on(cell[a]), on(cell[b]), on(cell[c]))
      }
    }
  }

  // Broken edges run out under leaves and sand, no kerbs on the forest side.
  // The verge drops no steeper than trodden soil and ends below the ground.
  const soil = sheet('earth')
  for (const { side, from, to, line } of banks) {
    const start = from ? rim(side, from, from + 1, gutter, joint)[0] : null
    const end = to ? rim(side, to - 1, to, gutter, joint).at(-1)! : null
    const ring: Spot[] = [...line]
    if (start) ring.unshift([start[0], start[2]])
    if (end) ring.push([end[0], end[2]])
    const fine: Spot[] = []
    ring.forEach((p, i) => {
      const q = ring[i + 1]
      const n = q ? Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / pitch) : 1
      for (let k = 0; k < n; k++) fine.push(q ? [mix(p[0], q[0], k / n), mix(p[1], q[1], k / n)] : p)
    })
    const far = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1])
    let away = 0
    const strips = fine.map((p, i) => {
      const a = fine[Math.max(0, i - 1)],
        b = fine[Math.min(fine.length - 1, i + 1)]
      const d = far(a, b)
      const nx = (b[1] - a[1]) / d,
        nz = (a[0] - b[0]) / d
      const outward = [1, -1].find((s) => !covers(p[0] + nx * s * 0.35, p[1] + nz * s * 0.35))
      if (outward && covers(p[0] - nx * outward * 0.35, p[1] - nz * outward * 0.35)) away = outward
      const out = (w: number): Spot => [p[0] + nx * away * w, p[1] + nz * away * w]
      const top = height(...p)
      const drop = Math.max(0, top - ground(...out(0.8)))
      // Close up where the bank meets the course.
      const taper = Math.min(1, start ? far(p, fine[0]) / 2.6 : 1, end ? far(p, fine.at(-1)!) / 2.6 : 1)
      const w = taper * clamp(0.5 + 3.4 * drop, 0.6, 1.7) * (1 + 0.2 * Math.sin(i * 2.3 + p[0]))
      const lip = out(w * 0.4),
        toe = out(w)
      const foot = Math.min(top - 0.04, ground(...toe) - 0.05)
      return [
        [p[0], top, p[1], 1],
        [lip[0], mix(top, foot, 0.3), lip[1], 0.6],
        [toe[0], foot, toe[1], 0],
      ]
    })
    for (let i = 1; i < strips.length; i++)
      for (let k = 1; k < 3; k++) {
        const [a, b] = [strips[i - 1], strips[i]]
        soil(a[k - 1], b[k - 1], b[k])
        soil(a[k - 1], b[k], a[k])
      }
  }

  const paint = sheet('paint')
  for (const [width, dash, gap, ...line] of markings) {
    const lengths = [0]
    for (let i = 1; i < line.length; i++)
      lengths.push(lengths[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
    const total = lengths.at(-1)!
    const at = (s: number, r: number): Vec => {
      const i = clamp(
        lengths.findIndex((v) => v > s),
        1,
        line.length - 1,
      )
      const j = s >= total ? line.length - 1 : i
      const a = line[j - 1],
        b = line[j],
        d = lengths[j] - lengths[j - 1],
        t = (s - lengths[j - 1]) / d
      return on(
        [mix(a[0], b[0], t) - ((b[1] - a[1]) / d) * r, mix(a[1], b[1], t) + ((b[0] - a[0]) / d) * r],
        0.014,
      )
    }
    const stride = dash ? dash + gap : 0.9
    for (let s = 0; s < total - 0.05; s += stride) {
      const e = Math.min(total, s + (dash || stride))
      const a = at(s, -width / 2),
        b = at(s, width / 2),
        c = at(e, width / 2),
        d = at(e, -width / 2)
      paint(a, b, c)
      paint(a, c, d)
    }
  }

  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Uint8BufferAttribute(rgb.map(Math.round), 3, true))
  geo.setAttribute('bed', new Uint8BufferAttribute(kind, 1))
  geo.setIndex(index)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

function finish() {
  const grain = samples()
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.93,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  material.name = 'Großer Stern · Betonplatten und Asphalt'
  material.userData.roadLight = true
  material.addEventListener('dispose', () => grain.dispose())
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sternGrain = { value: grain }
    shader.vertexShader =
      'attribute float bed; varying float vBed; varying vec2 vPlan;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        // Slab joints run with Hüttenweg.
        `#include <begin_vertex>
        vBed = bed;
        vec2 local = position.xz - vec2(-937., 2287.6);
        vPlan = vec2(dot(local, vec2(.9686,.2489)), dot(local, vec2(-.2489,.9686)));`,
      )
    shader.fragmentShader =
      'uniform sampler2D sternGrain; varying float vBed; varying vec2 vPlan;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec4 fines = texture2D(sternGrain, vPlan*.83);
          vec4 broad = texture2D(sternGrain, mat2(.31,-.104,.104,.31)*vPlan);
          vec4 stain = texture2D(sternGrain, mat2(.052,.021,-.021,.052)*vPlan);
          float grit = (fines.g-.5)+.6*(broad.g-.5);
          float wear = .55*(stain.b-.5)+.3*(broad.b-.5);
          float shade = 1.+.3*grit+wear;
          if (vBed < .5) {
            vec2 size = vec2(5.,3.6);
            vec2 cell = vPlan/size;
            vec2 rim = (.5-abs(fract(cell)-.5))*size;
            vec2 aa = max(fwidth(vPlan),vec2(.004));
            vec2 cut = (1.-smoothstep(vec2(.009),.009+aa,rim))*min(vec2(1.),.02/aa);
            float tone = fract(sin(dot(floor(cell),vec2(12.99,78.23)))*4375.85);
            shade = (shade+.17*(tone-.5))*(1.-.62*max(cut.x,cut.y));
          } else if (vBed > 1.5 && vBed < 2.5) {
            shade += .5*grit+.5*(broad.b-.5);
          } else if (vBed > 2.5) {
            shade = mix(1.,.62,smoothstep(.5,.72,broad.g+.4*(stain.b-.5)));
          }
          diffuseColor.rgb *= clamp(shade,.3,1.6);
        }`,
      )
  }
  return material
}

/** Uprights and the transformer house, for the batch of the AVUS itself. */
export function fittings(b: Builder, course: Circuit, ground: Ground) {
  const zinc = 0x9ba09d
  // Stop signs at both ends of the line across the exit ramp. Traffic comes
  // down the ramp from the north-east, that is in the riding direction.
  const [, , , start, end] = markings[0]
  const len = Math.hypot(end[0] - start[0], end[1] - start[1])
  const ax = (end[0] - start[0]) / len,
    az = (end[1] - start[1]) / len
  for (const { x, z, height } of signs) {
    const y = ground(x, z)
    const at = (r: number, h: number, d: number): Vec => [
      x + ax * r + az * d,
      y + h,
      z + az * r - ax * d,
    ]
    b.beam(at(0, -0.4, 0), at(0, height, 0), 0.034, zinc, 6)
    const centre = height - 0.47
    const plate = (radius: number, d: number, paint: number) => {
      const p = (k: number) =>
        at(
          radius * Math.cos(((k + 0.5) * Math.PI) / 4),
          centre + radius * Math.sin(((k + 0.5) * Math.PI) / 4),
          d,
        )
      for (let k = 0; k < 6; k += 2) b.quad(p(0), p(k + 1), p(k + 2), p(k + 3 > 7 ? 0 : k + 3), paint)
    }
    // Front faces look back up the ramp. Plain zinc is all that shows behind.
    plate(0.485, 0.045, zinc)
    plate(0.485, 0.052, 0xe6e4dc)
    plate(0.45, 0.06, 0xa52a25)
    const strokes: Record<string, number[][]> = {
      S: [
        [0, 0, 1, 0],
        [1, 0, 1, 1],
        [0, 1, 1, 1],
        [0, 1, 0, 2],
        [0, 2, 1, 2],
      ],
      T: [
        [0.5, 0, 0.5, 2],
        [0, 2, 1, 2],
      ],
      O: [
        [0, 0, 1, 0],
        [1, 0, 1, 2],
        [0, 2, 1, 2],
        [0, 0, 0, 2],
      ],
      P: [
        [0, 0, 0, 2],
        [0, 2, 1, 2],
        [1, 1, 1, 2],
        [0, 1, 1, 1],
      ],
    }
    ;[...'STOP'].forEach((letter, i) => {
      for (const [p, q, r, s] of strokes[letter]) {
        const pad = 0.019
        const l = (i - 2) * 0.185 + 0.03
        const [x0, x1, y0, y1] = [
          l + p * 0.122 - pad,
          l + r * 0.122 + pad,
          centre - 0.13 + q * 0.13 - pad,
          centre - 0.13 + s * 0.13 + pad,
        ]
        b.quad(at(x0, y0, 0.066), at(x1, y0, 0.066), at(x1, y1, 0.066), at(x0, y1, 0.066), 0xe6e4dc)
      }
    })
  }

  {
    const y = ground(lamp.x, lamp.z)
    // The arm leans over the carriageway, towards the middle of the junction.
    b.beam([lamp.x, y - 0.5, lamp.z], [lamp.x, y + 1.3, lamp.z], 0.085, 0x858b87, 6)
    b.beam([lamp.x, y + 1.3, lamp.z], [lamp.x, y + lamp.height - 0.12, lamp.z], 0.055, 0x858b87, 6)
    b.beam(
      [lamp.x, y + lamp.height - 0.12, lamp.z],
      [lamp.x + 0.2, y + lamp.height - 0.04, lamp.z - 0.9],
      0.04,
      0x858b87,
      6,
    )
  }

  const { distance } = course.project(kiosk)
  const f = course.at(distance, 4)
  const { width, length, height } = kiosk
  const at = (r: number, h: number, d: number): Vec => [
    kiosk.x - f.dz * r + f.dx * d,
    h,
    kiosk.z + f.dx * r + f.dz * d,
  ]
  const corners = [-1, 1].flatMap((r) => [-1, 1].map((d) => at((r * width) / 2, 0, (d * length) / 2)))
  const levels = corners.map(([x, , z]) => ground(x, z))
  const low = Math.min(...levels),
    floor = Math.max(...levels) + 0.05
  // Only the fallback relief is too steep for the small level plot.
  if (floor - low > 0.9) return
  const box = (
    r0: number,
    r1: number,
    h0: number,
    h1: number,
    d0: number,
    d1: number,
    paint: number,
  ) => {
    const p = (r: number, h: number, d: number) => at(r, floor + h, d)
    b.quad(p(r0, h0, d1), p(r1, h0, d1), p(r1, h1, d1), p(r0, h1, d1), paint, 0.72, 1)
    b.quad(p(r1, h0, d0), p(r0, h0, d0), p(r0, h1, d0), p(r1, h1, d0), paint, 0.72, 1)
    b.quad(p(r1, h0, d1), p(r1, h0, d0), p(r1, h1, d0), p(r1, h1, d1), paint, 0.72, 1)
    b.quad(p(r0, h0, d0), p(r0, h0, d1), p(r0, h1, d1), p(r0, h1, d0), paint, 0.72, 1)
    b.quad(p(r0, h1, d1), p(r1, h1, d1), p(r1, h1, d0), p(r0, h1, d0), paint)
  }
  const w = width / 2,
    l = length / 2
  box(-w + 0.12, w - 0.12, low - floor - 0.3, height - 0.17, -l + 0.12, l - 0.12, 0xa5a196)
  box(-w, w, height - 0.17, height, -l, l, 0xb9b7ae)
  // Steel double door and two louvred vents on the side facing the road.
  box(w - 0.13, w - 0.09, 0.06, 2.12, -0.86, -0.02, 0x5a665f)
  box(w - 0.13, w - 0.09, 0.06, 2.12, 0.02, 0.86, 0x5a665f)
  for (const d of [-1.42, 1.42]) {
    box(w - 0.13, w - 0.1, 0.35, 0.95, d - 0.29, d + 0.29, 0x474f4b)
    for (let i = 0; i < 4; i++)
      box(w - 0.11, w - 0.075, 0.4 + i * 0.14, 0.45 + i * 0.14, d - 0.27, d + 0.27, 0x69746e)
  }
}

/** Height of the drawn paving. Its faces are flatter than the terrain, and a
 * tyre shows a gap of a centimetre. */
export function footing(floor: BufferGeometry) {
  const p = floor.getAttribute('position'),
    index = floor.index!
  return (x: number, z: number) => {
    let top = -Infinity
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k))
      const ux = p.getX(b) - p.getX(a),
        uz = p.getZ(b) - p.getZ(a),
        vx = p.getX(c) - p.getX(a),
        vz = p.getZ(c) - p.getZ(a),
        dx = x - p.getX(a),
        dz = z - p.getZ(a)
      const area = ux * vz - uz * vx
      const s = (dx * vz - dz * vx) / area,
        t = (ux * dz - uz * dx) / area
      if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue
      const y = p.getY(a) + s * (p.getY(b) - p.getY(a)) + t * (p.getY(c) - p.getY(a))
      top = Math.max(top, y)
    }
    return top
  }
}

/** Joints, handles, a rubbing strip and side windows for the middle level of
 * detail, two triangles each. The finest level brings its own. */
function trimmings(b: Builder, van: boolean, windows: boolean) {
  const { belt, roof, skirt, eave, wedge, dash, front, rear } = van ? cars.van : cars.compact
  const dark = 0x1d262c
  for (const s of [-1, 1]) {
    // From the nose backwards, on the flank or on the leaning upper body.
    const flank = (z0: number, z1: number, y0: number, y1: number) => {
      const x = s * (halfWidth + 0.008)
      const [a, c] = s > 0 ? [z0, z1] : [z1, z0]
      b.quad([x, y0, a], [x, y0, c], [x, y1, c], [x, y1, a], dark)
    }
    const shoulder = (z: number) => belt + wedge * (dash - z) - 0.1
    if (!van) {
      flank(-0.12, -0.137, skirt + 0.03, shoulder(-0.13))
      flank(0.12, -0.06, shoulder(0) - 0.08, shoulder(0) - 0.045)
      continue
    }
    flank(front - 0.43, rear + 0.43, 0.6, 0.7)
    flank(-0.92, -0.94, skirt + 0.03, 0.6)
    flank(-0.92, -0.94, 0.7, shoulder(0))
    if (!windows) continue
    const upper = (z0: number, z1: number) => {
      const at = (z: number, t: number): Vec => [
        s * (mix(halfWidth - 0.065, eave, t) + 0.009),
        mix(belt, roof - 0.09, t),
        z,
      ]
      const [a, c] = s > 0 ? [z0, z1] : [z1, z0]
      b.pane(at(a, 0.12), at(c, 0.12), at(c, 0.84), at(a, 0.84), 0x293d48)
    }
    upper(0.1, -0.88)
    upper(-0.98, -1.92)
  }
}

/** Every face has its own corners, which leaves each panel flat. Share the
 * normals across gentle bends and keep folds, windows and tyres apart. */
function round(geo: BufferGeometry) {
  const p = geo.getAttribute('position'),
    n = geo.getAttribute('normal'),
    kind = geo.getAttribute('finish')
  const corners = new Map<string, number[]>()
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1000)).join()
    const list = corners.get(key)
    if (list) list.push(i)
    else corners.set(key, [i])
  }
  const flat = n.clone()
  const own = new Vector3(),
    other = new Vector3(),
    sum = new Vector3()
  for (const list of corners.values())
    for (const i of list) {
      own.fromBufferAttribute(flat, i)
      sum.set(0, 0, 0)
      for (const j of list)
        if (kind.getX(i) === kind.getX(j) && own.dot(other.fromBufferAttribute(flat, j)) > 0.76)
          sum.add(other)
      sum.normalize()
      n.setXYZ(i, sum.x, sum.y, sum.z)
    }
}

/** Parked cars and the lens of the lamp. The coachwork and its paint come
 * from the traffic next door. Parked cars keep their lights off. */
function vehicles(height: Height, ground: Ground, floor: BufferGeometry, paint: Material) {
  const parts: BufferGeometry[] = []
  function add(b: Builder, lens: number, matrix?: Matrix4, spring?: (...p: Vec) => number) {
    const geo = b.finish()
    const glass = geo.getAttribute('glazing'),
      color = geo.getAttribute('color')
    const kind = new Uint8Array(color.count).fill(lens)
    if (matrix) {
      // Builder emits four private corners per quad, with darker shades at
      // the bottom. Classify the whole face by its brightest corner. Mixing
      // paint (0) with rubber (5) would interpolate through the lamp tags.
      const peak = (i: number) => Math.max(color.getX(i), color.getY(i), color.getZ(i))
      for (let i = 0; i < kind.length; i += 4) {
        if (glass.getX(i)) kind.fill(4, i, i + 4)
        else if (Math.max(peak(i), peak(i + 2)) < 0.028) kind.fill(5, i, i + 4)
      }
    }
    geo.deleteAttribute('warm')
    geo.deleteAttribute('glazing')
    geo.setAttribute('finish', new Uint8BufferAttribute(kind, 1))
    if (matrix && spring) {
      round(geo)
      const p = geo.getAttribute('position')
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + spring(p.getX(i), p.getY(i), p.getZ(i)))
      geo.applyMatrix4(matrix)
    }
    parts.push(geo)
  }
  const rest = footing(floor)
  const nose = new Vector3(),
    across = new Vector3(),
    up = new Vector3(),
    size = new Vector3()
  for (const { x, z, yaw, van, paint: colour, scale, close, windows } of standing(height, ground)) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    const { front, rear, end } = van ? cars.van : cars.compact
    // Heights below the four tyres, front to back and right to left.
    const axles = [front * scale, rear * scale]
    const half = 0.79 * scale
    const [[fr, fl], [rr, rl]] = axles.map((d) =>
      [half, -half].map((r) => rest(x + s * d + c * r, z + c * d - s * r)),
    )
    const base = axles[0] - axles[1]
    nose.set(s * base, (fr + fl - rr - rl) / 2, c * base).normalize()
    across.set(c * 2 * half, (fr + rr - fl - rl) / 2, -s * 2 * half)
    up.crossVectors(nose, across).normalize()
    across.crossVectors(up, nose)
    // The axles are not quite centred. A twisted bay leaves one diagonal of
    // tyres above the mean plane, the other one below.
    const middle = (fr + fl + rr + rl) / 4 - ((axles[0] + axles[1]) / 2) * nose.y
    const twist = (fr + rl - fl - rr) / 4
    const matrix = new Matrix4()
      .makeBasis(across, up, nose)
      .scale(size.setScalar(scale))
      .setPosition(x, middle, z)
    const b = new Builder(close ? 2 : 1)
    car(b, colour, van)
    if (!close) trimmings(b, van, !!windows)
    const l = end - 0.08
    b.quad([-0.88, 0.036, -l], [-0.88, 0.036, l], [0.88, 0.036, l], [0.88, 0.036, -l], 0x383839)
    add(b, 0, matrix, (px, py, pz) => {
      // The springs take up the twist, inside the clearance of the arches.
      const axle = pz > 0 ? front : rear
      if (Math.abs(px) < 0.68 || Math.hypot(py - tyre.hub, pz - axle) > tyre.radius + 0.005) return 0
      return (px * pz > 0 ? twist : -twist) / scale
    })
  }
  const y = ground(lamp.x, lamp.z) + lamp.height
  const head = new Builder(1)
  head.beam([lamp.x + 0.2, y - 0.04, lamp.z - 0.86], [lamp.x + 0.31, y, lamp.z - 1.38], 0.105, 0x6d736f)
  add(head, 0)
  const lens = new Builder(1)
  lens.beam(
    [lamp.x + 0.215, y - 0.112, lamp.z - 0.93],
    [lamp.x + 0.295, y - 0.085, lamp.z - 1.31],
    0.05,
    0xe9e2cb,
  )
  add(lens, 2)
  const geometry = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  geometry.computeBoundingSphere()
  return new Mesh(geometry, paint)
}

export function grosserStern(course: Circuit, ground: Ground, paint: Material) {
  const height = paving(course, ground)
  const floor = new Mesh(surface(course, height, ground), finish())
  floor.name = 'Großer Stern · Platz'
  const cars = vehicles(height, ground, floor.geometry, paint)
  cars.name = 'Großer Stern · Parkende Wagen'
  const meshes = [floor, cars]
  for (const mesh of meshes) {
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
  }
  const { center, radius } = floor.geometry.boundingSphere!
  function select(x: number, z: number) {
    const d = Math.hypot(x - center.x, z - center.z) - radius
    floor.visible = d < 210
    cars.visible = d < 170
    cars.castShadow = d < 45
  }
  return { meshes, select }
}
