import type { Block } from './mesh'
import { print } from './print'

/** Inset walks for the furniture bays. Follow the roadbed but sample the
 * actual ground independently along both kerbs. Keep the centreline clear. */
export function walk(b: Block, from: number, to: number, edge: number, merge = false) {
  const n = Math.ceil((to - from) / 2.75)
  const s = Math.sign(edge)
  const inner = 2.455 * s
  const w = edge - inner
  const tile = Math.abs(w) < 1 ? ([520, 8, 496, 106] as const) : print.stone
  const frame = (i: number) => {
    const t = merge ? Math.max(0, (i - n + 3) / 3) : 0
    const f = b.at(from + ((to - from) * i) / n, inner + s * 0.68 * t * t)
    return (x: number, h = 0.045) => f.p(0, f.floor(0, x) + h - 0.15 * t ** 4, x)
  }
  for (let i = 0; i < n; i++) {
    const a = frame(i),
      c = frame(i + 1)
    const inset = 0.15 * s
    for (const x of [0, w - inset]) {
      b.paving(a(x), c(x), c(x + inset), a(x + inset), 0x897f74)
    }
    b.paving(a(inset), c(inset), c(w - inset), a(w - inset), i % 3 === 0 ? 0xc2c9cb : 0xbdc3c6, tile)
    for (const x of [0, w]) {
      b.quad(a(x, -0.18), c(x, -0.18), c(x), a(x), 0x7d746a)
    }
    for (const end of i === 0 ? [a] : i === n - 1 ? [c] : []) {
      b.quad(end(0), end(w), end(w, -0.18), end(0, -0.18), 0x7d746a)
    }
  }
}

// A granite sill, a transverse course of headers, then a fan of pale setts.
// The free end can turn away from the lane and sink into the existing footpath.
type Landing = [distance: number, inner: number, outer: number, height?: number]

export function landing(b: Block, station: number, edge: number, run: Landing[]) {
  const side = Math.sign(edge)
  const dir = Math.sign(run[0][0] - station)
  const inner = 2.445
  const sill: Landing[] = [
    [station, inner, Math.abs(edge), 0.052],
    [station + dir * 0.22, inner, Math.abs(edge), 0.052],
    [station + dir * 0.59, inner, Math.abs(edge), 0.052],
    [station + dir * 0.67, inner, Math.abs(edge), 0.052],
    ...run,
  ]
  function cross([s, near, far, h = 0.045]: Landing) {
    const f = b.at(s, 0)
    return (t: number, drop = 0) => {
      const z = side * (near + t * (far - near))
      return f.p(0, f.floor(0, z) + h - drop, z)
    }
  }
  let a = cross(sill[0])
  for (let i = 1; i < sill.length; i++) {
    const next = sill[i]
    const c = cross(next)
    const inset = 0.16 / (next[2] - next[1])
    // Use identical endpoints on successive sections to keep the edging closed.
    const prev = sill[i - 1]
    const start = 0.16 / (prev[2] - prev[1])
    for (const t of [0, 1]) {
      b.quad(a(t, 0.22), c(t, 0.22), c(t), a(t), 0x746e64)
      const u = t ? 1 - inset : inset
      const v = t ? 1 - start : start
      b.paving(a(t), c(t), c(u), a(v), i === 3 ? 0x514f48 : 0x938b80)
    }
    const l = a(start),
      r = a(1 - start),
      p = c(inset),
      q = c(1 - inset)
    if (i === 1) b.paving(l, r, q, p, 0xe7d7c9, [520, 272, 496, 19])
    else if (i === 2) b.paving(l, r, q, p, 0xe0e2e4, [520, 8, 496, 36])
    else if (i === 3) b.paving(l, r, q, p, 0x514f48)
    else b.paving(l, p, q, r, i % 2 ? 0xc3c7c7 : 0xbdc1c2, print.stone)
    a = c
  }
  b.quad(a(0, 0.22), a(1, 0.22), a(1), a(0), 0x746e64)
}
