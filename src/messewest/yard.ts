import { ShapeUtils, Vector2 } from 'three'
import { azimuth, type Batch, type P, type Plan } from '../messe/geometry'
import { mix } from '../world/path'
import survey from './jaffe.json'
import { light, paving } from './material'

// The rail yard and its fence beside Jafféstraße, km 19.57 to 20.11.
// jaffe.json holds plan coordinates in metres, see tools/messewest/yard.py.
type Ground = (x: number, z: number) => number
type Load = [kind: string, x: number, z: number, length: number, bearing: number, paint: string]
const fence = survey.fence as Plan[]
const loads = survey.loads as Load[]
export const apron = survey.apron as Plan[]
export const tracks = survey.tracks as Plan[][]

/** One draw for fence, tracks and yard. The straight sees all of it anyway. */
export const middle = { x: 1010, z: -1720 }
const zinc = 0x8f9896,
  steel = 0x59615f,
  dark = 0x24282a

/** Even steps along a polyline, keeping its corners. */
export function pace(line: readonly Plan[], step: number) {
  const out: Plan[] = [line[0]]
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 1; k <= n; k++) out.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)])
  }
  return out
}

function builder(b: Batch, ground: Ground) {
  const origin = middle
  const at = ([x, z]: Plan, h: number): P => [x - origin.x, ground(x, z) + h, z - origin.z]

  // Two crossed plates read like a square post at twenty metres and more.
  function stake(p: Plan, low: number, high: number, w: number, tint: number) {
    const [x, y, z] = at(p, 0)
    for (const [u, v] of [
      [w, 0],
      [0, w],
    ])
      b.face(
        [x - u, y + low, z - v],
        [x + u, y + low, z + v],
        [x + u, y + high, z + v],
        [x - u, y + high, z - v],
        tint,
      )
  }

  // Slats and rails stay in the lowest detail level. They would otherwise
  // change the tone of the whole fence at once on the straight.
  function rails(
    line: readonly Plan[],
    heights: readonly number[],
    width: number,
    top: number,
    tint: number,
  ) {
    const posts = pace(line, 5)
    for (let i = 1; i < posts.length; i++) {
      const p = posts[i - 1],
        q = posts[i]
      for (const h of heights) b.face(at(p, h), at(q, h), at(q, h + width), at(p, h + width), tint)
      stake(p, -0.3, top, 0.04, steel)
      b.level = 1
      const m: Plan = [mix(p[0], q[0], 0.5), mix(p[1], q[1], 0.5)]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1])
      const [u, v] = [((q[0] - p[0]) / l) * 0.03, ((q[1] - p[1]) / l) * 0.03]
      const [c, d]: Plan[] = [
        [m[0] - u, m[1] - v],
        [m[0] + u, m[1] + v],
      ]
      b.face(at(c, -0.3), at(d, -0.3), at(d, top), at(c, top), steel)
      b.level = 0
    }
    stake(posts[posts.length - 1], -0.3, top, 0.04, steel)
  }
  const slatted = (line: readonly Plan[]) =>
    rails(line, [0.12, 0.48, 0.84, 1.2, 1.56, 1.9], 0.09, 2.02, zinc)

  /** Concrete coping and handrail on top of the sheet piles of the cutting. */
  function coping(line: readonly Plan[]) {
    rails(line, [0.34, 0.62, 0.9], 0.05, 1.16, zinc)
    const posts = pace(line, 5)
    for (let i = 1; i < posts.length; i++) {
      const p = posts[i - 1],
        q = posts[i]
      b.face(at(p, -0.35), at(q, -0.35), at(q, 0.2), at(p, 0.2), 0xa9a69c)
      b.face(at(p, 1.13), at(q, 1.13), at(q, 1.22), at(p, 1.22), zinc)
    }
  }

  function track(line: readonly Plan[]) {
    // West of this line the sidings lie too deep to be seen over the wall.
    const path = pace(line, 5).filter(([, z]) => z > -1788)
    const side = path.map((p, i): Plan => {
      const a = path[Math.max(0, i - 1)],
        c = path[Math.min(path.length - 1, i + 1)]
      const l = Math.hypot(c[0] - a[0], c[1] - a[1])
      return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l]
    })
    const out = (i: number, r: number, h: number): P => {
      const q: Plan = [path[i][0] + side[i][0] * r, path[i][1] + side[i][1] * r]
      return at(q, h)
    }
    for (let i = 1; i < path.length; i++) {
      b.level = 0
      b.face(
        out(i - 1, -1.45, 0.12),
        out(i, -1.45, 0.12),
        out(i, 1.45, 0.12),
        out(i - 1, 1.45, 0.12),
        0x82766a,
      )
      b.level = 1
      // Head and one flank per rail, seen from the road at a shallow angle.
      for (const r of [-0.75, 0.75]) {
        b.face(
          out(i - 1, r - 0.04, 0.29),
          out(i, r - 0.04, 0.29),
          out(i, r + 0.04, 0.29),
          out(i - 1, r + 0.04, 0.29),
          0x8b7a6e,
        )
        b.face(out(i - 1, r, 0.12), out(i, r, 0.12), out(i, r, 0.29), out(i - 1, r, 0.29), 0x6b4636)
      }
    }
    b.level = 0
  }

  function mast([x, z]: Plan, turn: number) {
    b.beam(at([x, z], -0.4), at([x, z], 14.2), 0.21, zinc)
    for (let k = 0; k < 3; k++) {
      const p = azimuth(turn + (k * Math.PI * 2) / 3, x - origin.x, z - origin.z)
      const y = ground(x, z)
      const h = (r: number, up: number, s: number): P => p(r, y + up, s)
      b.face(h(0, 13.8, 0), h(1.2, 14, 0), h(1.2, 14.12, 0), h(0, 13.96, 0), zinc)
      // The lens looks outwards and down. A housing plate closes the back.
      const plate = (d: number, tint: number, kind = 0) =>
        b.face(
          h(1.1 - d, 13.75 + d, -0.5),
          h(1.5 - d, 14.2 + d, -0.5),
          h(1.5 - d, 14.2 + d, 0.5),
          h(1.1 - d, 13.75 + d, 0.5),
          tint,
          kind,
        )
      plate(0, 0xe9e6db, light)
      plate(0.09, steel)
    }
  }

  function post([x, z]: Plan) {
    b.beam(at([x, z], -0.4), at([x, z], 7.9), 0.13, zinc)
    const y = ground(x, z)
    b.box(x - origin.x, z - origin.z, 1.5, 0.3, y + 7.9, y + 7.98, steel, 0, 0.75)
    b.box(x - origin.x, z - origin.z, 1.4, 0.24, y + 7.84, y + 7.9, 0xe9e6db, light, 0.75)
  }

  return { at, slatted, coping, track, mast, post, load: (l: Load) => load(b, ground, l) }
}

const paints: Record<string, number> = {
  white: 0xd9dad3,
  grey: 0x9b9f9d,
  red: 0xa33a2c,
  blue: 0x3f6c94,
  rust: 0x84503e,
  yellow: 0xcf9f3a,
  slate: 0x555c62,
}

/** Unbranded work vehicles and containers, at the scale of the aerial view. */
function load(b: Batch, ground: Ground, l: Load) {
  const [kind, x, z, length, bearing, paint] = l
  const yaw = -bearing,
    tint = paints[paint]
  const u = x - middle.x,
    v = z - middle.z
  const pose = azimuth(yaw, u, v)
  // Settle on the highest corner. The dark base below closes any gap.
  const local = azimuth(yaw, x, z)
  const y =
    Math.max(
      ...[-1, 1].flatMap((i) =>
        [-1, 1].map((j) => {
          const [a, , c] = local((i * length) / 2, 0, j)
          return ground(a, c)
        }),
      ),
    ) + 0.1
  const box = (along: number, w: number, d: number, low: number, high: number, c: number) => {
    const [a, , e] = pose(along, 0, 0)
    b.box(a, e, w, d, y + low, y + high, c, 0, yaw)
  }
  const wheels = (at: number[], half: number) => {
    b.level = 1
    for (const w of at)
      for (const s of [-1, 1]) {
        const [a, , e] = pose(w, 0, s * half)
        b.box(a, e, 0.78, 0.26, y - 0.08, y + 0.76, dark, 0, yaw)
      }
    b.level = 0
  }
  const p = (along: number, up: number, side: number): P => pose(along, y + up, side)
  const half = length / 2
  box(0, length - 0.5, 1.9, -0.45, kind === 'truck' ? 0.9 : 0.36, dark)
  if (kind === 'box') {
    box(0, length, 2.44, 0.3, 2.86, tint)
    b.level = 1
    for (const s of [-1, 1]) {
      for (const k of [0.08 - half, half - 0.08])
        b.face(
          p(k - 0.08, 0.3, s * 1.235),
          p(k + 0.08, 0.3, s * 1.235),
          p(k + 0.08, 2.8, s * 1.235),
          p(k - 0.08, 2.8, s * 1.235),
          0x777b79,
        )
      b.face(
        p(-half, 2.78, s * 1.235),
        p(half, 2.78, s * 1.235),
        p(half, 2.89, s * 1.235),
        p(-half, 2.89, s * 1.235),
        0x777b79,
      )
    }
    b.level = 0
  } else if (kind === 'skip') {
    // Open roll-off container with a visible floor and sloping ends.
    const h = length > 5 ? 2.3 : 1.45
    const inner = 0x3a3733
    b.face(
      p(-half + 0.1, 0.55, -1.1),
      p(half - 0.1, 0.55, -1.1),
      p(half - 0.1, 0.55, 1.1),
      p(-half + 0.1, 0.55, 1.1),
      inner,
    )
    for (const s of [-1, 1]) {
      b.face(
        p(-half, 0.3, s * 1.2),
        p(half, 0.3, s * 1.2),
        p(half, h, s * 1.2),
        p(-half, h, s * 1.2),
        tint,
      )
      b.face(
        p(s * half, 0.3, -1.2),
        p(s * half, 0.3, 1.2),
        p(s * half, h, 1.2),
        p(s * half, h, -1.2),
        tint,
      )
      b.level = 1
      for (let k = 1; k < length - 0.5; k += 1.3) {
        const [c, w] = [k - half, s * 1.23]
        b.face(p(c, 0.3, w), p(c + 0.13, 0.3, w), p(c + 0.13, h, w), p(c, h, w), dark)
      }
      b.level = 0
    }
  } else if (kind === 'truck') {
    box(-0.95, length - 1.9, 2.42, 0.9, 3.3, tint)
    box(half - 0.88, 1.75, 2.2, 0.5, 2.55, tint)
    b.face(
      p(half + 0.01, 1.45, -0.98),
      p(half + 0.01, 1.45, 0.98),
      p(half + 0.01, 2.35, 0.98),
      p(half + 0.01, 2.35, -0.98),
      0x2c383e,
    )
    b.level = 1
    for (const s of [-1, 1])
      b.face(
        p(half - 1.4, 1.5, s * 1.11),
        p(half - 0.3, 1.5, s * 1.11),
        p(half - 0.3, 2.3, s * 1.11),
        p(half - 1.4, 2.3, s * 1.11),
        0x2c383e,
      )
    b.level = 0
    wheels([half - 1.1, 1.3 - half], 1.02)
  } else if (kind === 'van') {
    // Profile of a panel van, nose at the positive end.
    const roof: [number, number][] = [
      [-half, 0.35],
      [-half, 2.35],
      [half - 1.75, 2.35],
      [half - 0.95, 1.32],
      [half, 1.05],
      [half, 0.35],
    ]
    for (let i = 1; i < roof.length; i++) {
      const [a, h] = roof[i - 1],
        [c, g] = roof[i]
      b.face(p(a, h, -0.96), p(c, g, -0.96), p(c, g, 0.96), p(a, h, 0.96), i === 3 ? 0x2c383e : tint)
    }
    for (const s of [-0.96, 0.96]) {
      b.face(
        p(-half, 0.35, s),
        p(half - 1.75, 0.35, s),
        p(half - 1.75, 2.35, s),
        p(-half, 2.35, s),
        tint,
      )
      b.face(
        p(half - 1.75, 0.35, s),
        p(half - 0.95, 0.35, s),
        p(half - 0.95, 1.32, s),
        p(half - 1.75, 2.35, s),
        tint,
      )
      b.face(p(half - 0.95, 0.35, s), p(half, 0.35, s), p(half, 1.05, s), p(half - 0.95, 1.32, s), tint)
      b.level = 1
      const w = s * 1.012
      b.face(
        p(half - 2.7, 1.36, w),
        p(half - 1.15, 1.36, w),
        p(half - 1.85, 2.18, w),
        p(half - 2.7, 2.18, w),
        0x2c383e,
      )
      b.level = 0
    }
    wheels([half - 0.95, 1.05 - half], 0.88)
  } else {
    // Lowered scissor lift. The cage rails keep its outline open.
    box(0, length, 1.3, 0.3, 1.2, tint)
    for (const s of [-0.62, 0.62]) {
      b.beam(p(-half, 2.25, s), p(half, 2.25, s), 0.07, 0xb8bab5)
      for (const k of [-half + 0.05, 0, half - 0.05]) b.beam(p(k, 1.2, s), p(k, 2.25, s), 0.06, 0xb8bab5)
    }
  }
}

/** Fence, throat tracks and the paved yard with everything parked there. */
export function yard(b: Batch, ground: Ground) {
  const draw = builder(b, ground)
  draw.slatted(fence.slice(0, 7))
  draw.coping(fence.slice(6, 11))
  draw.slatted(fence.slice(10))
  for (const line of tracks) draw.track(line)
  const corners = apron.map(([x, z]) => new Vector2(x, z))
  // Bisect long edges, and shorter ones that leave the terrain. The decision
  // depends on the edge alone, so both neighbours share every midpoint.
  const weight = (p: Plan, q: Plan) => {
    const l = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (l > 17) return l
    const off = [0.25, 0.5, 0.75].some((t) => {
      const [x, z] = [mix(p[0], q[0], t), mix(p[1], q[1], t)]
      return Math.abs(ground(x, z) - mix(ground(...p), ground(...q), t)) > 0.05
    })
    return l > 2.6 && off ? l : 0
  }
  const surface = (p: Plan, q: Plan, r: Plan): void => {
    const [pq, qr, rp] = [weight(p, q), weight(q, r), weight(r, p)]
    const longest = Math.max(pq, qr, rp)
    if (longest > 0) {
      if (longest === qr) [p, q, r] = [q, r, p]
      else if (longest === rp) [p, q, r] = [r, p, q]
      const m: Plan = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      surface(p, m, r)
      surface(m, q, r)
    } else b.face(draw.at(p, 0.13), draw.at(q, 0.13), draw.at(r, 0.13), null, 0xb4aea1, paving)
  }
  for (const [i, j, k] of ShapeUtils.triangulateShape(corners, [])) surface(apron[i], apron[j], apron[k])
  for (const [i, p] of (survey.masts as Plan[]).entries()) draw.mast(p, 0.4 + i * 0.9)
  for (const p of survey.posts as Plan[]) draw.post(p)
  for (const l of loads) draw.load(l)
}
