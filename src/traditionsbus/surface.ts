import { Vector3 } from 'three'
import { nose, tail } from './dimensions'
import { v, type Coat, type Fabric, type Node, type UV } from './fabric'

/** A body panel in metres: u runs along it and y is the height above the road. */
export type Surface = (u: number, y: number) => Vector3

/** Smooth curve through a short table of measured heights. */
function curve(table: readonly (readonly [number, number])[]) {
  const slope = (i: number) => {
    const a = table[Math.max(0, i - 1)],
      b = table[Math.min(table.length - 1, i + 1)]
    return (b[1] - a[1]) / (b[0] - a[0])
  }
  return (y: number) => {
    let i = 0
    while (i < table.length - 2 && y > table[i + 1][0]) i++
    const [y0, a] = table[i],
      [y1, b] = table[i + 1]
    const h = y1 - y0,
      t = Math.max(0, Math.min(1, (y - y0) / h))
    const s = t * t * (3 - 2 * t)
    return a + (b - a) * s + h * (slope(i) * t * (1 - t) ** 2 - slope(i + 1) * t * t * (1 - t))
  }
}

/** Half the body width. Gentle tumblehome above the belt and a tucked skirt. */
export const halfWidth = curve([
  [0.36, 1.212],
  [0.62, 1.24],
  [1.1, 1.25],
  [1.6, 1.249],
  [2.25, 1.238],
  [2.8, 1.218],
  [3.2, 1.198],
  [3.86, 1.158],
])
const rake = curve([
  [0.36, 0.05],
  [0.62, 0.04],
  [1.1, 0.045],
  [1.46, 0.062],
  [2.2, 0.13],
  [2.75, 0.19],
  [3.25, 0.255],
  [3.86, 0.335],
])
const lean = curve([
  [0.36, 0.03],
  [0.7, 0],
  [2.3, 0.02],
  [3.2, 0.07],
  [3.86, 0.13],
])
const cornerFront = curve([
  [0.36, 0.17],
  [1.4, 0.17],
  [2.3, 0.18],
  [3.86, 0.25],
])

/** Bowed end panel. u is +X towards the driver's right, up to the side joint. */
export const reach = 1.3
function plan(u: number, w: number, r: number, bow: number) {
  const knee = w - r
  const theta = Math.atan((2 * bow * knee) / w ** 2)
  const flat = w - r * (1 - Math.sin(theta))
  const straight = reach - r * 1.35
  const a = Math.abs(u)
  if (a <= straight) {
    const x = (flat * a) / straight
    return [Math.sign(u) * x, bow * (x / w) ** 2]
  }
  const angle = theta + ((Math.PI / 2 - theta) * (a - straight)) / (reach - straight)
  return [
    Math.sign(u) * (flat + r * (Math.sin(angle) - Math.sin(theta))),
    bow * (flat / w) ** 2 + r * (Math.cos(theta) - Math.cos(angle)),
  ]
}
export const front: Surface = (u, y) => {
  const [x, back] = plan(u, halfWidth(y), cornerFront(y), 0.09)
  return v(x, y, nose + 0.02 + rake(y) + back)
}
export const rear: Surface = (u, y) => {
  const [x, back] = plan(u, halfWidth(y), 0.16, 0.05)
  return v(x, y, tail - 0.022 - lean(y) - back)
}
export const right: Surface = (z, y) => v(halfWidth(y), y, z)
export const left: Surface = (z, y) => v(-halfWidth(y), y, z)

const centre = v(0, 0, 0)
/** Outward normal from central differences, also where two radii meet. */
export function outward(s: Surface, u: number, y: number) {
  const e = 0.004
  const n = s(u + e, y)
    .sub(s(u - e, y))
    .cross(s(u, y + e).sub(s(u, y - e)))
    .normalize()
  const p = s(u, y)
  centre.set(0, p.y, Math.max(-4.4, Math.min(4.6, p.z)))
  return n.dot(p.sub(centre)) < 0 ? n.negate() : n
}
export function node(s: Surface, u: number, y: number, lift = 0, t = u): Node {
  const n = outward(s, u, y)
  return { p: s(u, y).addScaledVector(n, lift), n, t }
}
export const line = (s: Surface, us: number[], y: number) => us.map((u) => node(s, u, y))
export const span = (a: number, b: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)

export type Hole = { u0: number; u1: number; y0: number; y1: number; r: number }
/** Counter-clockwise ring. Matching top and bottom samples let panes use strips. */
export function ring({ u0, u1, y0, y1, r }: Hole, along = 1, grow = 0, arc = 3) {
  const out: [number, number][] = []
  const corner = (cu: number, cy: number, from: number) => {
    for (let i = 0; i <= arc; i++) {
      const a = from + (Math.PI / 2) * (i / arc)
      out.push([cu + (r + grow) * Math.cos(a), cy + (r + grow) * Math.sin(a)])
    }
  }
  const row = (a: number, b: number, y: number) => {
    for (let i = 1; i < along; i++) out.push([a + ((b - a) * i) / along, y])
  }
  corner(u0 + r, y0 + r, Math.PI)
  row(u0 + r, u1 - r, y0 - grow)
  corner(u1 - r, y0 + r, -Math.PI / 2)
  corner(u1 - r, y1 - r, 0)
  row(u1 - r, u0 + r, y1 + grow)
  corner(u0 + r, y1 - r, Math.PI / 2)
  return out
}

/** The sheet around one rounded opening. Returns the samples on its long edges. */
export function cell(
  g: Fabric,
  s: Surface,
  [c0, c1, y0, y1]: readonly [number, number, number, number],
  hole: Hole,
  coat: Coat,
  along = 1,
) {
  const arc = 3
  const ends = ring(hole, along).map(([u, y]) => node(s, u, y))
  const half = ends.length / 2
  const us = [c0, ...span(hole.u0 + hole.r, hole.u1 - hole.r, along), c1]
  const low = us.map((u) => node(s, u, y0)),
    high = us.map((u) => node(s, u, y1))
  const fan = (corner: Node, from: number) => {
    for (let i = from; i < from + arc; i++) g.tri(corner, ends[i], ends[i + 1], coat)
  }
  fan(low[0], 0)
  fan(low.at(-1)!, arc + along)
  fan(high.at(-1)!, half)
  fan(high[0], half + arc + along)
  // Both rows run from u0 to u1, although the ring returns along the top.
  const bottom = ends.slice(arc, arc + along + 1)
  const top = ends.slice(half + arc, half + arc + along + 1).reverse()
  g.strip(low.slice(1, -1), bottom, coat)
  g.strip(top, high.slice(1, -1), coat)
  g.tri(low[0], low[1], bottom[0], coat)
  g.tri(low.at(-1)!, low.at(-2)!, bottom.at(-1)!, coat)
  g.tri(high[0], high[1], top[0], coat)
  g.tri(high.at(-1)!, high.at(-2)!, top.at(-1)!, coat)
  g.strip([low[0], high[0]], [ends[0], ends.at(-1)!], coat)
  g.strip([low.at(-1)!, high.at(-1)!], [ends[half - 1], ends[half]], coat)
  return us
}

/** Raised rubber section and the recessed reveal around an opening. */
export function gasket(
  g: Fabric,
  s: Surface,
  hole: Hole,
  coat: Coat,
  along = 1,
  width = 0.024,
  depth = 0.05,
) {
  const at = (grow: number, lift: number, turn: number) => {
    const inner = ring(hole, along)
    return ring(hole, along, grow).map(([u, y], i) => {
      const q = node(s, u, y, lift)
      const [iu, iy] = inner[i]
      const outer = ring(hole, along, 0.01)[i]
      const radial = s(outer[0], outer[1]).sub(s(iu, iy)).normalize()
      q.n
        .multiplyScalar(1 - Math.abs(turn))
        .addScaledVector(radial, turn)
        .normalize()
      return q
    })
  }
  g.strip(at(width, 0.001, 0.55), at(0, 0.011, -0.25), coat, true)
  g.strip(at(0, 0.011, -1), at(0, -depth, -1), coat, true, 1, 0.55)
}

/** Glass set inside the rubber, with a faint individual tilt like old panes. */
export function pane(g: Fabric, s: Surface, hole: Hole, coat: Coat, along = 1, tilt = 0) {
  const nodes = ring(hole, along).map(([u, y]) => {
    const q = node(s, u, y, -0.018)
    q.n.y += tilt
    q.n.normalize()
    return q
  })
  const half = nodes.length / 2
  g.strip(nodes.slice(0, half), nodes.slice(half).reverse(), coat)
}

/** A thin fitting on the skin. Optional UVs run from the viewer's left. */
export function plate(
  g: Fabric,
  s: Surface,
  hole: Hole,
  coat: Coat,
  lift: number,
  sheet?: { left: number; right: number; bottom: number; top: number; flip?: boolean },
  along = 3,
) {
  const points = ring(hole, along)
  const half = points.length / 2
  const start = points.map(([u, y]) => {
    let uv: UV | undefined
    if (sheet) {
      let a = (u - hole.u0) / (hole.u1 - hole.u0)
      if (sheet.flip) a = 1 - a
      const b = (y - hole.y0) / (hole.y1 - hole.y0)
      uv = [sheet.left + a * (sheet.right - sheet.left), sheet.bottom + b * (sheet.top - sheet.bottom)]
    }
    const q = node(s, u, y, lift)
    return { q, uv }
  })
  for (let i = 0; i < half - 1; i++) {
    const quad = [start[i], start[i + 1], start[points.length - 2 - i], start[points.length - 1 - i]]
    // A small face keeps its own corners, so signs never share a neighbour's UV.
    g.patch(
      quad.map(({ q }) => q),
      coat,
      quad.map(({ uv }) => uv),
    )
  }
}

/** Flush strip with a rounded profile, used for drip rails and bumper trim. */
export function rail(
  g: Fabric,
  s: Surface,
  us: number[],
  y: number,
  h: number,
  lift: number,
  coat: Coat,
) {
  const row = (dy: number, l: number, up: number) =>
    us.map((u) => {
      const q = node(s, u, y + dy, l)
      q.n.y += up
      q.n.normalize()
      return q
    })
  const a = row(-h / 2, -0.004, -1.2),
    b = row(-h * 0.32, lift, -0.4),
    c = row(h * 0.32, lift, 0.4),
    d = row(h / 2, -0.004, 1.2)
  g.strip(a, b, coat, false, 0.72, 0.95)
  g.strip(b, c, coat)
  g.strip(c, d, coat)
}

/** Concentric rings on a panel for lamps, lenses and reflectors. */
export function dome(
  g: Fabric,
  s: Surface,
  u: number,
  y: number,
  profile: readonly (readonly [r: number, lift: number])[],
  coat: Coat,
  sides = 14,
) {
  const n = outward(s, u, y),
    o = s(u, y)
  const x = v(0, 1, 0).cross(n).normalize(),
    up = n.clone().cross(x)
  const rows = profile.map(([r, lift], i) => {
    const [ra, la] = profile[Math.max(0, i - 1)],
      [rb, lb] = profile[Math.min(profile.length - 1, i + 1)]
    const out = lb - la === 0 && rb === ra ? 0 : (lb - la) * Math.sign(ra - rb || 1),
      axial = Math.abs(ra - rb)
    return Array.from({ length: sides }, (_, k): Node => {
      const a = (2 * Math.PI * k) / sides
      const d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      return {
        p: o.clone().addScaledVector(n, lift).addScaledVector(d, r),
        n: r === 0 ? n.clone() : n.clone().multiplyScalar(axial).addScaledVector(d, out).normalize(),
        t: k,
      }
    })
  })
  for (let i = 1; i < rows.length; i++) g.strip(rows[i - 1], rows[i], coat, true)
}
