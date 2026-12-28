import { ivory, orange, rubber, steel } from '../riverlife/fittings'
import type { Builder, Vec } from '../riverlife/geometry'
import { ferryCycle } from '../riverlife/navigation'
import { clamp, mix } from '../world/path'
import { deck, half, hinge, reach, sill, travel } from './crossing'
import type { approach } from './shore'
import { navy, scarlet, yellow } from './ship'

const tire = 0x202426

/** One cohort travels from its queue to the opposite bank. The same
 * longitudinal coordinate is used on the slip and across its hinge. */
export function transit(t: number, i: number, from: number, to: number) {
  const spot = 10.4 - 6.64 * i
  const stop = 24.6 + i * 6.4
  if (t < 57) return { where: 'from', s: mix(stop, -reach - spot, travel(t - 28 - i * 2.35, 20, 4)) }
  if (t < half + 7) return { where: 'deck', s: spot }
  const out = t - half - 7 - i * 2.1
  const run = -reach + spot
  // Accelerate for four seconds, then continue inland at 4.2 m/s.
  const a = clamp(out, 0, 4)
  const s = run + 4.2 * ((a * a) / 8 + Math.max(0, out - 4))
  if (s < to - 2.7) return { where: 'to', s }
  const approach = stop + (from - 20) * (1 - travel(t - (ferryCycle - 51), 33, 5))
  if (approach <= from - 2.7) return { where: 'from', s: approach }
}

/** Sample both axles so the car tilts progressively over the apron joint. */
export function vehiclePose(road: ReturnType<typeof approach>, s: number, lane: number, dir: number) {
  function height(z: number) {
    return z < 0 ? mix(sill, deck, clamp(-z / (reach - hinge), 0, 1)) : road.at(z)[1]
  }
  const span = 1.28
  const h0 = height(s - span),
    h1 = height(s + span)
  const [x] = road.at(Math.max(0, s))
  const slope = (road.at(Math.max(0, s + span))[0] - road.at(Math.max(0, s - span))[0]) / (2 * span)
  return {
    x: x - dir * lane,
    y: Math.max((h0 + h1) * 0.5, height(s) - 0.035),
    z: s,
    yaw: Math.atan(slope) + (dir < 0 ? Math.PI : 0),
    pitch: -dir * Math.atan((h1 - h0) / (2 * span)),
  }
}

function bike(b: Builder, z: number, color: number, shirt: number) {
  const p = (x: number, y: number, d: number): Vec => [x, y, z + d]
  const front = p(0, 0.346, 0.529),
    rear = p(0, 0.346, -0.529)
  for (const hub of [front, rear]) {
    const n = b.detail === 2 ? 16 : 9
    const rim = (i: number): Vec => [
      0,
      0.346 + 0.326 * Math.sin((i * Math.PI * 2) / n),
      hub[2] + 0.326 * Math.cos((i * Math.PI * 2) / n),
    ]
    for (let i = 0; i < n; i++) {
      b.beam(rim(i), rim(i + 1), 0.033, tire)
      if (b.detail === 2 && i % 2 === 0) b.beam(hub, rim(i), 0.01, steel, 3)
    }
  }
  const crank = p(0, 0.32, -0.085),
    seat = p(0, 0.91, -0.216),
    fork = p(0, 0.83, 0.373)
  for (const [a, c] of [
    [rear, crank],
    [crank, seat],
    [rear, seat],
    [crank, fork],
    [fork, front],
    [seat, fork],
  ])
    b.beam(a, c, 0.033, color)
  b.box(0, 0.928, z - 0.22, 0.157, 0.068, 0.25, rubber)
  b.beam(fork, p(0, 1.076, 0.344), 0.033, steel)
  b.beam(p(-0.27, 1.076, 0.344), p(0.27, 1.076, 0.344), 0.027, rubber)
  if (b.detail === 2) {
    b.box(0.126, 0.622, z - 0.55, 0.16, 0.29, 0.34, color)
    b.box(0.126, 0.781, z - 0.55, 0.17, 0.047, 0.35, rubber)
  }
  // Relaxed upright posture, hands on the bars, a foot near the ground.
  b.beam(p(0, 0.949, -0.164), p(0, 1.385, 0.057), 0.194, shirt, 6)
  b.beam(p(0, 1.43, 0.107), p(0, 1.626, 0.166), 0.122, 0xb77958, 6)
  b.beam(p(0, 1.59, 0.138), p(0, 1.715, 0.114), 0.156, color, 8)
  for (const s of [-1, 1]) {
    const knee = p(s * 0.16, s < 0 ? 0.524 : 0.689, 0.068)
    const shoe = p(s * 0.159, s < 0 ? 0.08 : 0.409, -0.06)
    const elbow = p(s * 0.242, 1.124, 0.122)
    b.beam(p(s * 0.107, 0.938, -0.164), knee, 0.112, navy)
    b.beam(knee, shoe, 0.077, rubber)
    b.box(shoe[0], shoe[1], shoe[2], 0.109, 0.091, 0.205, ivory)
    b.beam(p(s * 0.155, 1.345, 0.052), elbow, 0.086, shirt)
    b.beam(elbow, p(s * 0.207, 1.081, 0.344), 0.061, 0xba7a57)
  }
}

export function cyclists(b: Builder, west: boolean) {
  if (!b.detail) return
  bike(b, 1.51, west ? orange : steel, west ? navy : yellow)
  bike(b, -1.51, ivory, west ? yellow : scarlet)
}
