import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import { pathMaterial, samples } from '../landwege/surfaces'
import { rubber, steel } from '../riverlife/fittings'
import type { Builder, Vec } from '../riverlife/geometry'
import { clamp, mix, Path, seeded, type XYZ } from '../world/path'
import type { Ground, Landing } from './crossing'
import type { approach } from './shore'

type Road = ReturnType<typeof approach>
type XZ = readonly [x: number, z: number]
type Track = {
  line: readonly XZ[]
  half: readonly [from: number, to: number]
  /** Finishes of landwege/surfaces. Earth is 0, asphalt is 3. */
  finish: 0 | 3
  /** 0 is bare, 0.6 is a line of thin grass. Below 1 by contract. */
  wear: (t: number) => number
  start?: 'route'
  end?: 'kerb' | 'tarmac'
}

const asphaltEdge = 1.585 // just under the 1.6 m half width of the dike road
const tarmac = 3.77,
  kerbLine = 4.53 // both measured from the axis of the Fährerweg
const brink = kerbLine + 0.21, // outer face of the kerb
  reveal = 0.1, // of the kerb above a trodden path
  batter = 0.5 // slope of the fill below it, 1:2
const smooth = (n: number) => {
  const t = clamp(n, 0, 1)
  return t * t * (3 - 2 * t)
}

// OSM ways as listed in the README, in course metres. Tracks which touch the
// lap start on its centre line and are trimmed to its actual edge below.
export const tracks = {
  // Herbert-Eulenberg-Weg, from the lap to the Fährerweg.
  link: {
    line: [
      [-2778.2, -7439.3],
      [-2794.5, -7410.5],
      [-2837.9, -7340.5],
      [-2842.9, -7332.7],
    ],
    half: [1.35, 1.45],
    finish: 3,
    wear: () => 0,
    start: 'route',
    end: 'tarmac',
  },
  shore: {
    line: [
      [-2775.4, -7545],
      [-2808, -7501.4],
      [-2818.7, -7485.3],
      [-2832.3, -7467.5],
      [-2860.6, -7437.3],
      [-2878.2, -7419.2],
    ],
    half: [0.78, 0.68],
    finish: 0,
    wear: (t) => 0.13 + 0.1 * Math.sin(t * 23),
    end: 'kerb',
  },
  north: {
    line: [
      [-2749.6, -7538.6],
      [-2763, -7541.7],
      [-2775.9, -7545.3],
    ],
    half: [0.86, 0.7],
    finish: 0,
    wear: () => 0.2,
    start: 'route',
  },
  meadow: {
    line: [
      [-2785.2, -7491.3],
      [-2788.1, -7492.6],
      [-2798.5, -7497.2],
      [-2808.4, -7501.6],
    ],
    half: [0.84, 0.64],
    finish: 0,
    wear: (t) => 0.3 + 0.12 * t,
    start: 'route',
  },
  // Faint second line below the embankment.
  bank: {
    line: [
      [-2860.2, -7437.8],
      [-2863.4, -7427],
      [-2864.7, -7414.7],
      [-2868.4, -7402.2],
    ],
    half: [0.6, 0.55],
    finish: 0,
    wear: (t) => 0.36 + 0.3 * t,
    end: 'kerb',
  },
  // Sandy gap in the scrub, read from the orthophoto.
  beach: {
    line: [
      [-2869.2, -7428.6],
      [-2870.8, -7434.6],
      [-2875.7, -7442.4],
    ],
    half: [0.7, 1.9],
    finish: 0,
    wear: (t) => 0.12 + 0.4 * t,
  },
} satisfies Record<string, Track>

/** Small discs in the verge only. Every consumer adds three metres. */
export const mouths = (
  [
    [-2779.8, -7436.5],
    [-2781.4, -7433.7],
    [-2782.9, -7431],
    [-2752.9, -7539.4],
    [-2756.1, -7540.1],
    [-2759.3, -7540.8],
    [-2788.1, -7492.6],
    [-2790.9, -7493.9],
    [-2793.8, -7495.1],
  ] satisfies XZ[]
).map(([x, z]) => ({ x, z, radius: 0.1 }))

const site = { x: -2815, z: -7440 },
  reach = 225

export function toLocal(p: Landing, x: number, z: number) {
  return [(x - p.x) * p.dz - (z - p.z) * p.dx, (x - p.x) * p.dx + (z - p.z) * p.dz] as const
}

/** Continuous heights over the meadow, the dike road shoulder and the raised
 * ferry road, so tracks meet both without a step or a hidden gap. */
export function footing(route: Path, road: Road, ground: Ground) {
  const { p, at, length } = road
  function across(x: number, z: number) {
    const [u, w] = toLocal(p, x, z)
    const s = clamp(w, 1, length - 1)
    const a = at(s - 1),
      b = at(s + 1),
      c = at(s)
    // The foreland upstream of the slip has no road beside it.
    const off = w < -1 ? Infinity : (u - c[0]) / Math.hypot(1, (b[0] - a[0]) / 2)
    return { off, y: c[1], s: w }
  }
  // Kerb tops of the existing slipway in kaiserswerth/river.ts.
  const nodes = [
    [-2882, -7427, Math.max(1.11, ground(-2882, -7427)) + 0.13],
    [-2869, -7398, ground(-2869, -7398) + 0.12],
    [-2842, -7332, ground(-2842, -7332) + 0.07],
  ]
  function kerb(z: number) {
    const i = z < -7399.8 ? 1 : 2
    const a = nodes[i - 1],
      b = nodes[i]
    return mix(a[2], b[2], clamp((z + 1.8 - a[1]) / (b[1] - a[1]), 0, 1)) + 0.31 + 0.185
  }
  /** The meadow, or the stone shoulder of the ramp where that lies higher. */
  function soil(x: number, z: number) {
    const { off, y: top } = across(x, z)
    const y = ground(x, z)
    return off > tarmac && off < 9 ? Math.max(y, top - ((off - tarmac) * 1.25) / 1.54) : y
  }
  /** Fill which carries the trodden paths up to the kerb. Its slope runs out
   * into the existing bank in a hollow curve, without a break. */
  function fill(x: number, z: number) {
    const y = soil(x, z)
    const { off } = across(x, z)
    if (off > 20) return y
    const ramp = kerb(z) - reveal - Math.max(0, off - brink) * batter
    const near = Math.max(0, 1 - Math.abs(ramp - y) / 0.36)
    return Math.max(ramp, y) + near * near * 0.09
  }
  function height(x: number, z: number, lift: number, bound: boolean) {
    const near = route.project({ x, z })
    const join = smooth(1 - (near.separation - asphaltEdge) / 1.8)
    let y = mix((bound ? soil : fill)(x, z) + lift, route.position(near.distance).y - 0.003, join)
    const { off, y: top } = across(x, z)
    if (bound && off < 9) {
      // The asphalt runs over the kerb on a short wedge.
      const crest = kerb(z) + 0.012
      if (off > brink) y = Math.max(y, crest - (off - brink) * 0.35)
      else y = mix(top + 0.012, crest, clamp((off - tarmac) / (kerbLine - 0.21 - tarmac), 0, 1))
    }
    return y
  }
  return {
    across,
    soil,
    fill,
    height,
    separation: (x: number, z: number) => route.project({ x, z }).separation,
  }
}
type Footing = ReturnType<typeof footing>

/** Lanes parallel to the axis of a track, trimmed to the roads they meet. */
function trace(track: Track, base: Footing) {
  const curve = new CatmullRomCurve3(
    track.line.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  )
  curve.arcLengthDivisions = 400
  const length = curve.getLength()
  const c = new Vector3(),
    t = new Vector3()
  const lane = (s: number, u: number) => {
    const f = clamp(s / length, 0, 1)
    curve.getPointAt(f, c)
    curve.getTangentAt(f, t)
    return { x: c.x - t.z * u, z: c.z + t.x * u }
  }
  // First station on this lane which has left the other carriageway.
  function trim(u: number, from: number, dir: number, clear: (x: number, z: number) => boolean) {
    let inside = from,
      s = from
    for (let i = 0; i < 90; i++) {
      const q = lane(s, u)
      if (clear(q.x, q.z)) break
      inside = s
      s += 0.12 * dir
    }
    for (let i = 0; i < 12; i++) {
      const m = (inside + s) / 2,
        q = lane(m, u)
      if (clear(q.x, q.z)) s = m
      else inside = m
    }
    return s
  }
  const span = (from: number, to: number, stop: number) => [
    track.start ? trim(from, 0, 1, (x, z) => base.separation(x, z) >= asphaltEdge) : 0,
    track.end ? trim(to, length, -1, (x, z) => base.across(x, z).off >= stop) : length,
  ]
  return { lane, span, length, rows: Math.ceil(length / 0.8) }
}

type Buffers = { xyz: number[]; paving: number[]; loft: number[]; index: number[] }
function ribbon(track: Track, base: Footing, ground: Ground, out: Buffers) {
  const { length, lane, span, rows } = trace(track, base)
  const bound = track.finish === 3
  // Trodden soil lies between two slightly higher grassy shoulders. The rims
  // disappear into the ground, whatever its slope.
  const section = bound
    ? [
        [-1, -0.075, 0.25],
        [-1, 0.045, 0],
        [-0.5, 0.055, 0],
        [0, 0.062, 0],
        [0.5, 0.055, 0],
        [1, 0.045, 0],
        [1, -0.075, 0.25],
      ]
    : [
        [-1, -0.05, 0.42],
        [-1, 0.076, 0],
        [-0.55, 0.043, 0],
        [0, 0.034, 0],
        [0.55, 0.043, 0],
        [1, 0.076, 0],
        [1, -0.05, 0.42],
      ]
  const stop = track.end === 'tarmac' ? tarmac - 0.12 : brink + 0.02
  const lanes = section.map(([side, , rim]) => {
    const [from, to] = track.half.map((half) => side * half + Math.sign(side) * rim)
    return span(from, to, stop)
  })
  const first = out.xyz.length / 3
  for (let i = 0; i <= rows; i++) {
    const f = i / rows
    const half = mix(track.half[0], track.half[1], f)
    // Free ends dissolve into the sward or the neighbouring track.
    const loose = Math.max(
      track.start ? 0 : 1 - (f * length) / 1.4,
      track.end ? 0 : 1 - ((1 - f) * length) / 1.4,
    )
    const tail = clamp(Math.max(track.wear(f), loose * 0.9), 0, 0.95)
    for (const [j, [side, lift, rim]] of section.entries()) {
      const u = side * half + Math.sign(side) * rim
      const s = mix(lanes[j][0], lanes[j][1], f)
      const { x, z } = lane(s, u)
      const y = base.height(x, z, lift, bound)
      const floor = ground(x, z) - 0.06
      // Where the asphalt wedge stands clear of the bank its flanks reach the
      // soil. Earth feathers out on the grassy embankment below it instead.
      const raised = bound && rim > 0 && y - floor > 0.2
      out.xyz.push(x, raised ? floor : y, z)
      out.paving.push(
        u,
        s + 0.2,
        half + (raised ? rim + 0.2 : bound ? 0 : 0.12),
        tail + 2 * track.finish,
      )
      // The fill does not coarsen with distance, so little lift is needed.
      out.loft.push(bound ? 1 : 1 - 0.8 * smooth((base.fill(x, z) - ground(x, z)) / 0.4))
      if (!i || !j) continue
      const a = first + i * section.length + j
      const w = section.length
      out.index.push(a - w - 1, a - w, a, a - w - 1, a, a - 1)
    }
  }
}

function surfaces(base: Footing, ground: Ground) {
  const out: Buffers = { xyz: [], paving: [], loft: [], index: [] }
  for (const track of Object.values<Track>(tracks)) ribbon(track, base, ground, out)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(out.xyz, 3))
  geometry.setAttribute('track', new Float32BufferAttribute(out.paving, 4))
  geometry.setAttribute('loft', new Float32BufferAttribute(out.loft, 1))
  geometry.setIndex(out.index)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

/** Same earth and asphalt as the other field tracks. Seen across the open
 * meadow they need a longer range, and must stay above the terrain while its
 * triangles coarsen: 2 mm per metre is about two pixels on screen. */
export function trackPaint(map: ReturnType<typeof samples>) {
  const paint = pathMaterial(map)
  paint.name = 'Fährerweg · Trampelpfade und Asphalt'
  paint.polygonOffset = true
  paint.polygonOffsetFactor = -2
  paint.polygonOffsetUnits = -4
  const compile = paint.onBeforeCompile
  paint.onBeforeCompile = (shader, renderer) => {
    compile.call(paint, shader, renderer)
    shader.vertexShader =
      'attribute float loft;\n' +
      shader.vertexShader.replace(
        'vTrack=track;',
        `vTrack=track;
       transformed.y += .002*loft*max(0.,distance(cameraPosition.xz,position.xz)-16.);`,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      'smoothstep(76.,153.,metres)',
      'smoothstep(125.,185.,metres)',
    )
  }
  return paint
}

// Weathered stalks, about twice as bright as the surveyed turf at most.
const straw = [0x978f5c, 0x8a8654, 0x7c8049, 0x6c793f, 0x61713a]
const turf = 0x6c794c // terrain shader over the orthophoto beside the ferry road
const leaf = [0x4f6b33, 0x5f7a3b, 0x3f5a2e, 0x7a8445]

type Sod = { p: Vec; n: Vec; shade: number }
class Sward {
  readonly xyz: number[] = []
  readonly normal: number[] = []
  readonly rgb: number[] = []
  readonly rise: number[] = []
  private corner(p: Vec, n: Vec, hex: number, shade: number, rise: number, sway: number) {
    this.xyz.push(...p)
    this.normal.push(...n)
    for (const shift of [16, 8, 0]) this.rgb.push((((hex >> shift) & 255) / 255) ** 2.2 * shade)
    this.rise.push(rise, sway)
  }
  tuft(x: number, y: number, z: number, h: number, hex: number, random: () => number) {
    const start = random() * Math.PI
    for (let i = 0; i < 5; i++) {
      // Upright stalks in the middle, shorter ones bent outwards around them.
      const outer = (i + 0.6 * random()) / 5
      const a = start + i * 2.39996 + random() * 0.9
      const lean = h * (0.06 + 0.6 * outer * (0.5 + random())),
        top = h * (1 - 0.62 * outer * (0.6 + 0.4 * random()))
      const c = Math.cos(a),
        s = Math.sin(a)
      const w = 0.015 + 0.034 * h,
        r = 0.02 + 0.13 * outer
      const n: Vec = [c * 0.35, 0.94, s * 0.35]
      // Rooted in the colour of the turf, only the tips are dry.
      this.corner([x + c * r - s * w, y - 0.05, z + s * r + c * w], n, turf, 0.62, 0, 0)
      this.corner([x + c * r + s * w, y - 0.05, z + s * r - c * w], n, turf, 0.62, 0, 0)
      const shade = 0.82 + 0.2 * random()
      this.corner([x + c * (r + lean), y + top, z + s * (r + lean)], n, hex, shade, top, top)
    }
  }
  /** Rigid sod between two cross sections of the same number of points. */
  sod(a: readonly Sod[], b: readonly Sod[]) {
    for (let i = 1; i < a.length; i++)
      for (const q of [a[i - 1], b[i - 1], b[i], a[i - 1], b[i], a[i]])
        this.corner(q.p, q.n, turf, q.shade, 0, 0)
  }
  /** Knee to hip high bramble and willow scrub, a loose dome of leaves. */
  shrub(x: number, y: number, z: number, r: number, h: number, hex: number, random: () => number) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3,
        b = a + Math.PI / 3
      const rim = (q: number): Vec => [x + Math.cos(q) * r * 0.74, y - 0.12, z + Math.sin(q) * r * 0.74]
      this.corner(rim(a), [Math.cos(a), 0.3, Math.sin(a)], hex, 0.2, 0, 0)
      this.corner([x, y + h * 0.7, z], [0, 1, 0], hex, 0.42, 0, 0)
      this.corner(rim(b), [Math.cos(b), 0.3, Math.sin(b)], hex, 0.2, 0, 0)
    }
    const count = Math.round(34 + 34 * r)
    for (let i = 0; i < count; i++) {
      const v = (i + random()) / count,
        a = i * 2.39996 + random() * 0.5
      const ring = Math.sqrt(1 - v * v),
        out = 0.78 + 0.26 * random()
      const n: Vec = [Math.cos(a) * ring, v * 0.8 + 0.2, Math.sin(a) * ring]
      const q: Vec = [x + n[0] * r * out, y + v * h * out, z + n[2] * r * out]
      const l = 0.12 + 0.13 * random(),
        turn = random() * Math.PI * 2
      const shade = 0.52 + 0.5 * v + 0.16 * random()
      for (const [k, w] of [
        [0, 1.25],
        [2.3, 0.8],
        [3.98, 0.8],
      ]) {
        const u = Math.cos(turn + k) * l * w,
          t = Math.sin(turn + k) * l * w
        this.corner(
          [
            q[0] - Math.sin(a) * u + n[0] * t * 0.25,
            q[1] + t * 0.8,
            q[2] + Math.cos(a) * u + n[2] * t * 0.25,
          ],
          n,
          hex,
          shade,
          0,
          v * h * 0.35,
        )
      }
    }
  }
  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.rgb, 3))
    geometry.setAttribute('rise', new Float32BufferAttribute(this.rise, 2))
    geometry.computeBoundingSphere()
    return geometry
  }
}

function* along(line: readonly XZ[], step: number) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      [c, d] = line[i]
    const len = Math.hypot(c - a, d - b)
    for (let s = step / 2; s < len; s += step) {
      const t = s / len
      yield { x: mix(a, c, t), z: mix(b, d, t), dx: (c - a) / len, dz: (d - b) / len }
    }
  }
}

// Stone facing between beach and path, read from the orthophoto.
const revetment: readonly XZ[] = [
  [-2813.3, -7515],
  [-2823, -7501],
  [-2837, -7483],
  [-2851, -7465.5],
  [-2865.5, -7445],
]

/** Keep feet, wheels and the bench free, plus the photo camera's swing. */
function vacant(
  base: Footing,
  lines: readonly { path: Path; half: number }[],
  x: number,
  z: number,
  r: number,
) {
  if (base.separation(x, z) < 6 + r) return false
  const { off } = base.across(x, z)
  if (Math.abs(off) < 5.2 + r) return false
  if (Math.hypot(x + 2884.4, z + 7451) < 2.3 + r) return false
  return lines.every(({ path, half }) => path.project({ x, z }).separation > half + 0.12 + r)
}

function corridors() {
  return Object.values<Track>(tracks).map(({ line, half }) => ({
    path: new Path(
      new CatmullRomCurve3(
        line.map(([x, z]) => new Vector3(x, 0, z)),
        false,
        'centripetal',
      ).getSpacedPoints(24),
      false,
    ),
    half: Math.max(...half),
  }))
}

/** Nothing between bend and slip may grow into the view of the hull. The
 * offline terrain is up to three metres higher here than the survey. */
const room = (y: number, z: number) => (z < -7425 ? Math.max(0.1, 2.3 - y) : Infinity)

/** Grassy body of the fill under a path to the kerb. Its flanks fall at
 * 1:1.5 and end below the soil, so no edge hangs over the meadow. */
function embankment(sward: Sward, track: Track, base: Footing, ground: Ground) {
  const { lane, span, rows } = trace(track, base)
  const random = seeded(495043304)
  const [from, to] = track.half
  // Just inside the outer face of the kerb, which closes the joint.
  const lanes = [-1, 0, 1].map((side) => span(side * (from + 0.5), side * (to + 0.5), brink - 0.03))
  const point = (x: number, y: number, z: number, out: XZ, bend: number): Sod => {
    const d = 0.25
    const gx = (base.fill(x + d, z) - base.fill(x - d, z)) / (2 * d),
      gz = (base.fill(x, z + d) - base.fill(x, z - d)) / (2 * d)
    const n = new Vector3(out[0] * bend - gx, 1, out[1] * bend - gz).normalize()
    const shade = 0.98 + 0.09 * Math.sin(x * 2.3 + z * 1.1) + 0.12 * (random() - 0.5)
    return { p: [x, y, z], n: [n.x, n.y, n.z], shade }
  }
  let last: Sod[] | undefined
  for (let i = Math.max(0, rows - 20); i <= rows; i++) {
    const f = i / rows,
      half = mix(from, to, f) + 0.5
    const [left, axis, right] = lanes.map(([a, b], j) => lane(mix(a, b, f), (j - 1) * half))
    const crest = base.fill(axis.x, axis.z),
      depth = crest - ground(axis.x, axis.z)
    if (depth < 0.02) {
      last = undefined
      continue
    }
    // Emerges from the soil at the lower end.
    const sink = 0.1 * (1 - smooth((depth - 0.02) / 0.1))
    const flank = (q: { x: number; z: number }) => {
      const l = Math.hypot(q.x - axis.x, q.z - axis.z)
      const out: XZ = [(q.x - axis.x) / l, (q.z - axis.z) / l]
      const y = base.fill(q.x, q.z) - sink
      let x = q.x,
        z = q.z,
        d = 0
      do {
        d += 0.1
        x = q.x + out[0] * d
        z = q.z + out[1] * d
      } while (d < 3 && y - d / 1.5 > base.soil(x, z) - 0.05)
      // Longer grass on the flanks, where nobody walks or mows.
      for (let k = 0; k < 3; k++) {
        const t = random(),
          h = 0.12 + 0.2 * random(),
          tone = Math.floor(1 + random() * 4)
        const u = mix(q.x, x, t) + 0.3 * (random() - 0.5),
          v = mix(q.z, z, t) + 0.3 * (random() - 0.5)
        if (depth > 0.12 && base.across(u, v).off > 5.2)
          sward.tuft(u, Math.max(y - (d * t) / 1.5, base.soil(u, v)), v, h, straw[tone], random)
      }
      return [point(q.x, y, q.z, out, 0.3), point(x, Math.min(base.soil(x, z), y) - 0.12, z, out, 0.5)]
    }
    const [l, foot] = flank(left),
      [r, toe] = flank(right)
    const row = [foot, l, point(axis.x, crest - sink, axis.z, [0, 0], 0), r, toe]
    if (last) sward.sod(last, row)
    last = row
  }
}

function planting(base: Footing, ground: Ground) {
  const sward = new Sward()
  const random = seeded(755)
  const lines = corridors()
  for (const track of [tracks.shore, tracks.bank]) embankment(sward, track, base, ground)
  function grass(x: number, z: number, h: number, dry: number) {
    const y = ground(x, z)
    if (y < 0.3 || !vacant(base, lines, x, z, 0.12)) return
    const pick = Math.floor(clamp(random() * 3 + (1 - dry) * 2.4, 0, 4.9))
    sward.tuft(x, y, z, Math.min(h, room(y, z)), straw[pick], random)
  }
  function shrub(x: number, z: number, r: number, h: number) {
    const y = ground(x, z)
    if (y < 0.3 || h > room(y, z) || !vacant(base, lines, x, z, r)) return
    sward.shrub(x, y, z, r, h, leaf[Math.floor(random() * 4)], random)
  }
  // Uncut fringes. Low towards the lap, longer on the river side.
  for (const name of ['shore', 'north', 'meadow', 'bank'] as const) {
    const { line, half } = tracks[name] as Track
    for (const q of along(line, 0.42)) {
      for (const side of [-1, 1]) {
        const river = name === 'shore' && side < 0
        const patch = Math.sin(q.x * 0.31 + side) + Math.sin(q.z * 0.23 + q.x * 0.11)
        if (patch + random() * 1.6 < 0.35) continue
        // Scattered along the path as well, or the tufts line up in rows.
        const d = side * (half[0] + 0.26 + random() ** 1.2 * (river ? 2.9 : 1.6)),
          s = (random() - 0.5) * 1.7
        const h = (river ? 0.2 : 0.1) + (river ? 0.4 : 0.2) * random() ** 1.3
        grass(q.x + q.dz * d + q.dx * s, q.z - q.dx * d + q.dz * s, h, river ? 0.8 : 0.35)
      }
    }
  }
  // Drifts of taller grass left standing on the mown meadow.
  for (const [x, z, radius, count] of [
    [-2805, -7484, 5.2, 58],
    [-2818, -7461, 6, 66],
    [-2834, -7444, 6.4, 72],
    [-2790, -7517, 4.2, 44],
    [-2846, -7421, 5.6, 58],
    [-2822, -7432, 4.8, 48],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = random() * Math.PI * 2,
        r = radius * Math.sqrt(random()),
        w = r / radius
      grass(
        x + Math.cos(a) * r * 1.5,
        z + Math.sin(a) * r * 0.75,
        (0.31 - 0.15 * w) * (0.7 + 0.5 * random()),
        0.7,
      )
    }
  }
  let n = 0
  for (const q of along(revetment, 2.9)) {
    const d = (random() - 0.5) * 4.6
    const r = 0.42 + 0.5 * random()
    if (n++ % 5 !== 3) shrub(q.x - q.dz * d, q.z + q.dx * d, r, 0.42 + 0.4 * random())
  }
  // Embankment of the Fährerweg, thinning out towards the crossing track.
  for (const q of along(
    [
      [-2874.6, -7436],
      [-2866.4, -7413],
      [-2851.5, -7376],
      [-2842.5, -7352],
    ],
    2.3,
  )) {
    const d = random() * 2.6
    if (random() < 0.42)
      shrub(q.x + q.dz * d, q.z - q.dx * d, 0.45 + 0.5 * random(), 0.45 + 0.45 * random())
    for (let i = 0; i < 4; i++)
      grass(
        q.x + q.dz * (random() * 4 - 0.8) + random(),
        q.z - q.dx * (random() * 4 - 0.8) + random(),
        0.2 + 0.32 * random(),
        0.75,
      )
  }
  return sward.build()
}

function meadowPaint(clock: { value: number }) {
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: DoubleSide })
  paint.name = 'Fährerweg · Gräser und Gebüsch'
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = clock
    // Short grass sinks before its blades become narrower than a pixel.
    shader.vertexShader =
      'attribute vec2 rise; uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        transformed.y -= rise.x*smoothstep(72.,118.,distance(cameraPosition.xz,position.xz));
        float gust = sin(breeze*1.7+position.x*.41+position.z*.29)+.5*sin(breeze*3.1+position.z*.83);
        transformed.xz += vec2(.055,.034)*rise.y*gust;`,
      )
    // Both faces of a leaf keep the soft normal of the whole clump.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;',
    )
  }
  return paint
}

const rock = [0xa39b8b, 0x8b8477, 0x77716a, 0xb1a998, 0x69655f]
function stone(b: Builder, [x, y, z]: Vec, size: number, random: () => number) {
  const turn = random() * Math.PI,
    c = Math.cos(turn),
    s = Math.sin(turn)
  const l = size * (0.55 + 0.25 * random()),
    w = size * (0.38 + 0.2 * random()),
    h = size * (0.4 + 0.3 * random())
  const corner = (i: number, up: boolean): Vec => {
    const k = (up ? 0.55 : 1) + 0.24 * random()
    const u = (i === 0 || i === 3 ? -l : l) * k,
      v = (i < 2 ? -w : w) * k
    return [
      x + u * c - v * s,
      y + (up ? h * (0.75 + 0.4 * random()) : -0.14 - size * 0.2),
      z + u * s + v * c,
    ]
  }
  const low = [0, 1, 2, 3].map((i) => corner(i, false)),
    top = [0, 1, 2, 3].map((i) => corner(i, true))
  const paint = rock[Math.floor(random() * rock.length)]
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    b.quad(low[j], low[i], top[i], top[j], paint, 0.5, 0.95)
  }
  b.quad(top[3], top[2], top[1], top[0], paint)
}

/** Riprap, bollard and cycle signpost. Drawn into the existing slipway mesh,
 * hence in its local frame and without another draw call. */
export function furnish(b: Builder, road: Road, route: Path, ground: Ground) {
  if (!b.detail) return
  const base = footing(route, road, ground)
  const { p } = road
  const local = (x: number, y: number, z: number): Vec => {
    const [u, w] = toLocal(p, x, z)
    return [u, y, w]
  }
  const lines = corridors()
  const random = seeded(6992660)
  let n = 0
  function drop(x: number, z: number, size: number) {
    const y = ground(x, z)
    if (y < -0.45 || !vacant(base, lines, x, z, size * 0.9)) return
    if (b.detail === 2 || n++ % 2) stone(b, local(x, y, z), size, random)
  }
  for (const q of along(revetment, 0.62)) {
    const d = (random() + random() - 1) * 3.1
    drop(q.x - q.dz * d, q.z + q.dx * d, 0.3 + 0.44 * random() ** 1.6)
  }
  // Both flanks of the slip, as heaped beside the ramp in the photographs.
  for (const side of [-1, 1]) {
    for (let s = -1; s < 25; s += 0.42) {
      const [u, , w] = road.at(clamp(s, 0, road.length))
      const o = u + side * (5.75 + 2.7 * random())
      const x = p.x + o * p.dz + w * p.dx,
        z = p.z - o * p.dx + w * p.dz
      drop(x, z, 0.34 + 0.46 * random())
    }
  }
  // A few blocks at the toe of the fill, on either side of both paths.
  const loose = seeded(495043307)
  for (const [track, clear] of [
    [tracks.shore, 2.1],
    [tracks.bank, 2.8],
  ] as const) {
    const { lane, span } = trace(track, base)
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const size = 0.26 + 0.24 * loose(),
          off = 5.7 + 1.3 * loose()
        const axis = lane(span(0, 0, off)[1], 0)
        const s = base.across(axis.x, axis.z).s + side * (clear + 0.45 * i + 0.4 * loose())
        const [u, , w] = road.at(clamp(s, 0, road.length), off * 1.06)
        const x = p.x + u * p.dz + w * p.dx,
          z = p.z - u * p.dx + w * p.dz
        if (vacant(base, lines, x, z, size * 0.9)) stone(b, local(x, base.soil(x, z), z), size, loose)
      }
  }

  const post = (x: number, z: number, top: number, radius: number, paint: number) => {
    const y = ground(x, z)
    b.beam(local(x, y - 0.35, z), local(x, y + top, z), radius, paint, b.detail === 2 ? 10 : 6)
    return y
  }
  // Removable bollard on the Herbert-Eulenberg-Weg, OSM node 7726507661.
  const h = post(-2837.9, -7340.5, 0.92, 0.055, 0xb8402f)
  for (const y of [0.42, 0.7])
    b.beam(local(-2837.9, h + y, -7340.5), local(-2837.9, h + y + 0.1, -7340.5), 0.059, 0xf0eee5, 10)

  // Cycle signpost with three fingers, OSM node 34914585. Bearings from its
  // direction tags. No destinations or distances are mapped, so none appear.
  const x = -2844.3,
    z = -7322.6
  const y = post(x, z, 2.95, 0.038, steel)
  b.beam(local(x, y + 2.95, z), local(x, y + 3.2, z), 0.044, rubber, 8)
  for (const [i, bearing] of [45, 90, 315].entries()) {
    const a = (bearing * Math.PI) / 180
    const dx = Math.sin(a),
      dz = -Math.cos(a)
    const top = y + 2.86 - i * 0.27
    // Vertical face on both sides, from height l1..r1 to height l2..r2.
    const plate = (
      d1: number,
      l1: number,
      r1: number,
      d2: number,
      l2: number,
      r2: number,
      gap: number,
      paint: number,
    ) => {
      const q = (d: number, v: number, side: number) =>
        local(x + dx * d - dz * side * gap, v, z + dz * d + dx * side * gap)
      for (const side of [-1, 1]) {
        const face = [q(d1, l1, side), q(d2, l2, side), q(d2, r2, side), q(d1, r1, side)] as const
        if (side > 0) b.quad(...face, paint)
        else b.quad(face[3], face[2], face[1], face[0], paint)
      }
    }
    plate(0.05, top - 0.22, top, 0.9, top - 0.22, top, 0.012, 0xb52a2a)
    plate(0.9, top - 0.22, top, 1.02, top - 0.115, top - 0.105, 0.012, 0xb52a2a)
    plate(0.065, top - 0.205, top - 0.015, 0.86, top - 0.205, top - 0.015, 0.016, 0xf3f1ea)
    if (b.detail < 2) continue
    // Bicycle pictogram: two wheels and the frame between them.
    for (const side of [-1, 1]) {
      const q = (d: number, v: number) =>
        local(x + dx * d - dz * side * 0.019, top - 0.11 + v, z + dz * d + dx * side * 0.019)
      for (const c of [0.66, 0.79])
        for (let k = 0; k < 8; k++) {
          const rim = (m: number) =>
            q(c + 0.041 * Math.cos((m * Math.PI) / 4), -0.02 + 0.041 * Math.sin((m * Math.PI) / 4))
          b.beam(rim(k), rim(k + 1), 0.0045, 0xb52a2a, 3)
        }
      for (const [r, s, t, u] of [
        [0.66, -0.02, 0.7, 0.04],
        [0.7, 0.04, 0.76, 0.04],
        [0.76, 0.04, 0.79, -0.02],
        [0.7, 0.04, 0.725, -0.02],
        [0.725, -0.02, 0.76, 0.04],
      ])
        b.beam(q(r, s), q(t, u), 0.0045, 0xb52a2a, 3)
    }
  }
}

/** The stretch of the lap beside the ferry meadow. Empty on other routes. */
export function neighbourhood(route: readonly XYZ[]) {
  const near = route.filter((q) => q.x > -2800 && q.x < -2725 && q.z > -7600 && q.z < -7418)
  return near.length > 1 ? new Path(near, false) : undefined
}

export function createForeland(route: Path, road: Road, ground: Ground) {
  const root = new Group()
  root.name = 'Fährerweg · Vorland'
  const base = footing(route, road, ground)
  const map = samples(),
    clock = { value: 0 }
  const paths = new Mesh(surfaces(base, ground), trackPaint(map))
  paths.name = 'Trampelpfade und Herbert-Eulenberg-Weg'
  const plants = new Mesh(planting(base, ground), meadowPaint(clock))
  plants.name = 'Ufersaum'
  for (const mesh of [paths, plants]) {
    mesh.receiveShadow = true
    root.add(mesh)
  }
  return {
    root,
    update(x: number, z: number, timeSeconds: number) {
      root.visible = (x - site.x) ** 2 + (z - site.z) ** 2 < reach ** 2
      // Common period of both gusts, so the wrap is seamless.
      clock.value = timeSeconds % (20 * Math.PI)
    },
    dispose() {
      for (const mesh of [paths, plants]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
      map.dispose()
      root.clear()
    },
  }
}
