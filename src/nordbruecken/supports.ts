import type { Section } from '../world/path'
import { Batch, pos } from './geometry'
import type { Crossing } from './model'

const basalt = 0x817968

/** Rounded cutwaters, flared footing, coping and individual bearing pads. */
export function pier(
  g: Batch,
  bridge: Crossing,
  f: Section,
  depth: number,
  thickness: number,
  halfWidth: number,
  bearings: number[],
  stone: boolean,
  joints: Batch,
) {
  if (!bridge.clear(f, thickness / 2, halfWidth)) return
  const bottom = Math.min(bridge.ground(f.x, f.z) - f.y - 1, -depth - 1.6, -f.y - 1)
  const top = -depth - 0.55
  const ring = (y: number, extra: number) => {
    const a = thickness * 0.5 + extra,
      r = Math.min(a, halfWidth * 0.75)
    return Array.from({ length: 16 }, (_, i) => {
      const theta = ((i + 0.5) * Math.PI) / 8
      const d = Math.cos(theta)
      return pos(f, d * r + Math.sign(d) * (halfWidth - r + extra), y, Math.sin(theta) * a)
    })
  }
  g.sweep(ring(bottom, 0.38), ring(top, 0), stone ? basalt : 0xb8b4a8)
  if (stone) {
    for (let y = top - 0.6; y > bottom + 0.4; y -= 0.62) {
      const offset = (0.38 * (top - y)) / (top - bottom) + 0.012
      joints.sweep(ring(y - 0.024, offset), ring(y, offset), 0x554f47, false)
    }
  }
  if (bottom < -f.y + 0.4 && top > -f.y + 0.4) {
    g.sweep(ring(bottom, 0.48), ring(-f.y + 0.4, 0.38), 0x605e51, false)
  }
  g.sweep(ring(top - 0.34, 0.17), ring(top, 0.17), stone ? 0xa89880 : 0xcac7be)
  for (const d of bearings) {
    g.block(f, d, top + 0.085, 1.96, 1.7, 0.17, 0x535756)
    g.tube(pos(f, d, top + 0.16), pos(f, d, -depth - 0.08), 0.53, 0x464d51, 12)
    g.block(f, d, -depth - 0.05, 1.84, 1.55, 0.18, 0x69716e)
  }
}

/** Move a whole line of columns together to preserve the crossbeam over the path. */
export function clearBent(bridge: Crossing, s: number, halfLength: number, halfWidth: number) {
  for (let n = 0; n < 16; n++) {
    for (const sign of [-1, 1]) {
      const f = bridge.axis.at(s + n * sign)
      if (bridge.clear(f, halfLength, halfWidth)) return f
    }
  }
}

export function abutments(bridge: Crossing, start: Batch, end: Batch, depth: number) {
  for (const [f, g] of [
    [bridge.axis.at(0), start],
    [bridge.axis.at(bridge.axis.length), end],
  ] as const) {
    const floor = bridge.ground(f.x, f.z) - f.y
    if (!bridge.clear(f, 1.8, bridge.width)) continue
    const base = Math.min(-depth - 1, floor - 1)
    g.block(f, 0, (base - depth) / 2, 3.55, 2 * bridge.width + 0.14, -depth - base, 0xaba699)
    g.block(f, 0, (-depth - 0.75) * 0.5, 2.4, 2 * bridge.width - 0.12, depth - 0.5, 0x989588)
    g.block(f, 0, -0.655, 2.68, 2 * bridge.width, 0.32, 0xcac8c0)
  }
}
