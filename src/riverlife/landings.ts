import { Builder, type Detail, type Vec } from './geometry'
import { bollard, buoy, enamel, ivory, rail, rubber, steel, teak } from './fittings'
import { distance, type River } from './navigation'

const blue = 0x265366,
  iron = 0x3e5055,
  tread = 0x7d8786,
  safety = 0xe9a136

// Shared chainages with the quay railings. Keep a 4.4 m gap centred at
// each abutment, measured along the east bank, even if the ride start moves.
const berths = [
  { z: 209.37, span: 17, length: 26, shelter: true },
  { z: 346.06, span: 20, length: 35, shelter: false },
  { z: 507.89, span: 23, length: 29, shelter: true },
]

export function landings({ eastBank, route }: River) {
  if (!route.length || eastBank.length < 2) return []
  const s = [0]
  for (let i = 1; i < eastBank.length; i++) s.push(s[i - 1] + distance(eastBank[i - 1], eastBank[i]))
  const sample = (at: number) => {
    const j = s.findIndex((v) => v >= at)
    const a = eastBank[j - 1],
      b = eastBank[j],
      t = (at - s[j - 1]) / (s[j] - s[j - 1])
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
  }
  return berths.flatMap((site) => {
    const i = eastBank.findIndex((p) => p.z >= site.z)
    if (i < 1) return []
    const t = (site.z - eastBank[i - 1].z) / (eastBank[i].z - eastBank[i - 1].z)
    const at = s[i - 1] + t * (s[i] - s[i - 1])
    if (at <= 20 || at >= s.at(-1)! - 20) return []
    const p = sample(at)
    const north = sample(at - 10),
      south = sample(at + 10)
    const yaw = Math.atan2(south.x - north.x, south.z - north.z)
    const quay = route.reduce((a, b) => (distance(p, a) < distance(p, b) ? a : b))
    if (distance(p, quay) < 5 || distance(p, quay) > 30) return []
    return [{ ...site, ...p, yaw, height: quay.y }]
  })
}

type Landing = ReturnType<typeof landings>[number]

/** Enamel boarding sign and the rescue station, within the quay opening. */
function boarding(b: Builder, height: number) {
  const x = 0.18,
    h = height + 2.32,
    z = 1.52
  b.box(x, height + 1.23, z, 0.12, 2.37, 0.12, iron)
  b.box(x, h, z, 0.12, 0.99, 0.96, ivory)
  b.box(x + 0.07, h, z, 0.05, 0.91, 0.88, 0x174872)
  if (b.detail < 2) return
  // Bow, wheelhouse, radar and two wavelets, drawn as solid fittings.
  const face = (dx: number, dy: number): Vec => [x + 0.105, h + dy, z - dx]
  for (const sign of [-1, 1]) {
    const a = face(0, -0.23),
      c = face(0.23 * sign, -0.17),
      d = face(0.31 * sign, -0.01),
      e = face(0, 0.07)
    if (sign > 0) b.quad(a, c, d, e, ivory)
    else b.quad(e, d, c, a, ivory)
    b.box(x + 0.105, h + 0.079, z + sign * 0.19, 0.02, 0.17, 0.052, ivory)
    b.beam(face(0, -0.26), face(sign * 0.16, -0.31), 0.032, ivory)
    b.beam(face(sign * 0.16, -0.31), face(sign * 0.33, -0.26), 0.032, ivory)
  }
  b.box(x + 0.105, h + 0.18, z, 0.02, 0.055, 0.47, ivory)
  b.box(x + 0.105, h + 0.26, z, 0.02, 0.11, 0.12, ivory)
  b.box(x, height + 0.32, z, 0.27, 0.39, 0.28, blue)
  b.box(0.44, height + 0.31, -z, 0.24, 0.37, 0.27, blue)
  b.box(0.44, height + 0.93, -z, 0.105, 1.14, 0.105, iron)
  b.box(0.44, height + 1.35, -z, 0.11, 0.08, 0.45, iron)
  buoy(b, 0.61, height + 1, -z)
}

function gangway(b: Builder, { height, span }: Landing) {
  // Articulated truss, bolted to a small plinth at the quay. The high end
  // extends 0.75 m inland. The boarding signs stand on the plinth.
  const at = (t: number, y: number, z: number): Vec => [
    0.42 - t * (span + 0.42),
    height + 0.13 + (1.46 - height - 0.13) * t + y,
    z,
  ]
  b.box(-0.02, height - 0.21, 0, 1.54, 0.66, 3.54, iron)
  boarding(b, height)
  if (b.detail) {
    b.box(0.54, height + 0.135, 0, 0.34, 0.055, 2.77, tread)
    b.box(0.61, height + 0.17, 0, 0.12, 0.026, 2.77, safety)
  }
  b.quad(at(0, 0, -1.34), at(1, 0, -1.34), at(1, 0, 1.34), at(0, 0, 1.34), tread)
  b.quad(at(0, -0.23, 1.34), at(1, -0.23, 1.34), at(1, -0.23, -1.34), at(0, -0.23, -1.34), iron)
  for (const sign of [-1, 1]) {
    const z = sign * 1.35
    b.beam(at(0, -0.1, z), at(1, -0.1, z), 0.24, blue)
    b.beam(at(0, 1.15, z), at(1, 1.15, z), 0.115, enamel)
    if (b.detail) {
      b.beam(at(0, 0.55, z - sign * 0.08), at(1, 0.55, z - sign * 0.08), 0.044, steel)
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        if (i % 2 === 0) b.beam(at(t, 0, z), at(t, 1.15, z), 0.078, enamel)
        if (i < 12)
          b.beam(at(t, (i % 2) * 1.15, z), at((i + 1) / 12, (1 - (i % 2)) * 1.15, z), 0.072, steel)
      }
    }
  }
  if (b.detail === 2) {
    for (let i = 1; i < 30; i++) b.beam(at(i / 30, 0, -1.26), at(i / 30, 0, 1.26), 0.031, steel)
    for (let i = 0; i < 6; i++) b.beam(at(i / 6, -0.18, -1.33), at(i / 6, -0.18, 1.33), 0.11, iron)
  }
}

function pile(b: Builder, x: number, z: number, height: number) {
  b.lenses.push([x, height + 0.13, z])
  const segments = b.detail ? 12 : 6
  b.beam([x, -0.52, z], [x, height - 0.55, z], 0.46, iron, segments)
  b.beam([x, height - 0.55, z], [x, height, z], 0.46, ivory, segments)
  if (b.detail) {
    b.beam([x, height - 0.66, z], [x, height - 0.55, z], 0.48, safety, segments)
    b.beam([x, 0.76, z], [x, 1.18, z], 0.61, blue, segments)
    b.beam([x, height, z], [x, height + 0.08, z], 0.49, rubber, segments)
  }
}

export function pier(landing: Landing, detail: Detail, lenses?: Vec[]) {
  const b = new Builder(detail, lenses)
  gangway(b, landing)
  const { span, length, shelter } = landing
  const x = -span - 2.27,
    end = length / 2
  b.box(x, 0.39, 0, 5.67, 1.62, length, blue)
  b.box(x, 1.21, 0, 5.76, 0.15, length + 0.14, enamel)
  b.box(x, 1.33, 0, 5.58, 0.11, length, teak)
  b.box(x - 2.92, 0.93, 0, 0.22, 0.28, length, rubber)
  if (detail === 2) {
    // Caulked seams between the deck boards and a waterside safety margin.
    for (let j = -8; j <= 8; j++) b.box(x + j * 0.319, 1.386, 0, 0.022, 0.019, length - 0.09, 0x73513a)
    b.box(x - 1.96, 1.401, 0, 0.13, 0.027, length - 0.13, 0xf5c761)
  }
  for (const sign of [-1, 1]) {
    const z = sign * (end - 2.62)
    pile(b, x + 3.46, z, 4.55)
    b.box(x + 3.23, 0.95, z, 0.91, 0.43, 1.36, blue)
    // Keep boarding bays and the head of the gangway open.
    rail(
      b,
      [
        [x + 2.67, 1.4, sign * 1.56],
        [x + 2.67, 1.4, sign * (end - 0.23)],
        [x - 2.66, 1.4, sign * (end - 0.23)],
        [x - 2.66, 1.4, sign * (end - 3.4)],
      ],
      1.04,
      enamel,
    )
    if (!detail) continue
    for (let i = 0; i < 5; i++) {
      const station = sign * (((end - 1) * (i + 0.45)) / 4.5)
      b.box(x - 3.07, 0.75, station, 0.39, 1.33, 0.46, rubber)
      if (i % 2 === 0) bollard(b, x - 2.25, 1.38, station, safety)
    }
    b.box(x + 2, 1.98, sign * 3.59, 0.68, 1.19, 1.22, enamel)
    b.box(x + 2, 2.61, sign * 3.59, 0.75, 0.11, 1.29, blue)
    buoy(b, x + 2.42, 2.06, sign * 3.59)
    if (detail === 2) {
      for (const dx of [-0.32, 0.32]) {
        b.beam([x + dx, -0.1, sign * (end + 0.19)], [x + dx, 2.12, sign * (end + 0.19)], 0.056, safety)
      }
      for (let i = 0; i < 7; i++) {
        b.box(x, 0.16 + i * 0.31, sign * (end + 0.19), 0.65, 0.056, 0.09, steel)
      }
    }
  }
  if (shelter) {
    for (const c of [-1, 1]) {
      for (const side of [-1, 1]) {
        b.box(x + 0.53 + c * 1.44, 2.57, -7.2 + side * 2.7, 0.12, 2.38, 0.12, steel)
      }
    }
    b.box(x + 0.53, 3.81, -7.2, 3.65, 0.21, 6.43, ivory)
    b.box(x + 0.53, 3.66, -7.2, 3.51, 0.12, 6.34, blue)
    b.box(x + 0.53, 3.57, -7.2, 0.21, 0.07, 3.72, ivory, 0.64)
    b.box(x + 1.53, 1.68, -7.2, 0.65, 0.54, 4.8, teak)
  }
  return b.finish()
}
