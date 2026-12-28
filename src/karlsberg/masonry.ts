import type { Frame, Point } from '../am-strom/mesh'

export type Yard = {
  brick: Frame
  stone: Frame
  trim: Frame
  glass: Frame
  bulbs: Frame
  shade: Frame
}

export const quarter = Math.PI / 2
export const red = 0xfff5ea
export const fired = 0xebc2b1
export const ember = 0xbe8a7a
export const pale = 0xe7d5b9
export const iron = 0x383c3d
export const night = 0x211c22

// All profiles use the same local datum. Even on the back of the tower the
// outermost face is +Z, the horizontal axis runs left to right as seen outside.
export function face(f: Frame, side: number, depth = 0) {
  return f.shift(0, 0, 0, -side * quarter).shift(0, 0, depth)
}

export function quad(f: Frame, a: Point, b: Point, c: Point, d: Point, color: number, ao = 1) {
  f.block.quad(f.p(...a), f.p(...b), f.p(...c), f.p(...d), color, undefined, ao)
}

/** A square frustum course, optionally with a darker upper or lower edge. */
export function course(f: Frame, y: number, top: number, r: number, end: number, color: number, ao = 1) {
  for (let i = 0; i < 4; i++) {
    const s = face(f, i)
    const a: Point = [-r, y, r],
      b: Point = [r, y, r],
      c: Point = [end, top, end],
      d: Point = [-end, top, end]
    if (ao < 0) quad(s, c, d, a, b, color, -ao)
    else quad(s, a, b, c, d, color, ao)
  }
}

export function pyramid(f: Frame, y: number, radius: number, top: number, color: number) {
  for (let i = 0; i < 4; i++) {
    const s = face(f, i)
    s.block.tri(s.p(-radius, y, radius), s.p(radius, y, radius), s.p(0, top, 0), color)
  }
}

/** Two circular arcs meet at the ridge. Keep both spring points exact so the
 * jambs, the reveal and the tympanum share edges without filler polygons. */
function arch(r: number, spring: number, rise: number, z: number, steps: number) {
  const shape = 1.42,
    sweep = Math.acos(1 - 1 / shape)
  const points: Point[] = []
  for (let i = -steps; i <= steps; i++) {
    const t = (1 - Math.abs(i) / steps) * sweep
    points.push([
      Math.sign(i) * r * (1 - shape * (1 - Math.cos(t))),
      spring + (rise * Math.sin(t)) / Math.sin(sweep),
      z,
    ])
  }
  return points
}

export type Opening = {
  r: number
  spring: number
  rise: number
  bottom: number
  steps?: number
}

// Build the stone above a real opening, leaving clear air under its arch.
export function spandrel(f: Frame, o: Opening, top: number, color: number) {
  const p = arch(o.r, o.spring, o.rise, 0, o.steps ?? 5)
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i]
    quad(f, a, b, [b[0], top, 0], [a[0], top, 0], color, 0.76)
  }
}

export function pane(f: Frame, o: Opening, color: number) {
  const p = arch(o.r, o.spring, o.rise, 0, o.steps ?? 5)
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i]
    quad(f, [a[0], o.bottom, 0], [b[0], o.bottom, 0], b, a, color, 0.54)
  }
}

/** Profiles are [inset, depth, colour]. Stepped brick edges cast their own
 * shadows. The back is open, including all four windows of the belvedere. */
export function reveal(f: Frame, o: Opening, profile: [number, number, number][]) {
  let prev: Point[] | undefined
  for (const [inset, z, color] of profile) {
    const r = o.r - inset
    const next: Point[] = [
      [-r, o.bottom, z],
      ...arch(r, o.spring, o.rise - inset, z, o.steps ?? 5),
      [r, o.bottom, z],
    ]
    if (prev)
      for (let i = 1; i < next.length; i++)
        quad(f, next[i - 1], next[i], prev[i], prev[i - 1], color, 0.68)
    prev = next
  }
}

/** Recessed slit, with projecting hood and sill on the outer brick face. */
export function slit(f: Frame, x: number, bottom: number, width: number, h: number, day = night) {
  const r = width / 2
  const o = { bottom, r, spring: bottom + h - r, rise: r, steps: 3 }
  const bay = f.shift(x, 0, 0.025)
  pane(bay, o, day)
  const trim = Math.min(0.09, r * 0.42)
  reveal(bay, o, [
    [0, 0, iron],
    [0, 0.105, 0x522f2a],
    [-trim, 0.12, 0xb86442],
    [-trim, 0.002, 0x663121],
  ])
  f.box(x, bottom - 0.045, 0.065, width + 0.18, 0.09, 0.19, 0x72392d)
}

export function level(yard: Yard, l: 0 | 1 | 2) {
  for (const f of Object.values(yard)) f.block.level = l
}
