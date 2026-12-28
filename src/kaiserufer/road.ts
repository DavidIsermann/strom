import { type Batch, type Ground } from './batch'
import { avenue, approach, junction, dyke, bend, type Street } from './streets'
import { bicycle, lantern, parked, tricycle } from './furniture'
import { trees, shrub, hedge } from './planting'
import type { XYZ } from '../world/path'

const paint = 0xd4d3bf,
  gutter = 0x5b5e5b
const cars = [0x495d68, 0x927c6a, 0xacb4b1, 0x702d2e, 0x3e4655, 0xcacbc6]

export function road(
  g: Batch,
  street: Street,
  ground: Ground,
  start: number,
  end: number,
  lamps: XYZ[],
  gates: number[],
) {
  const east = street === avenue,
    west = street === dyke || street === bend
  const w = street.half
  const width = street.walk
  const frame = (s: number, d: number, up = 0) => street.frame(s, d, ground, up)
  const point = (s: number, d: number, up: number) => frame(s, d, up).origin
  const asphalt = east ? 0x616468 : 0x626568
  const stride = east ? 3 : 3.6
  const count = Math.ceil((end - start) / stride)
  const step = (end - start) / count
  const paving = west ? 0xaca89c : 0xa09d91
  g.level = 0
  for (let i = 0; i < count; i++) {
    const a = start + i * step,
      b = start + (i + 1) * step
    const cross = east && Math.abs((a + b) / 2 - junction) < 3.05
    const turn = east && Math.abs((a + b) / 2 - approach - 53.5) < 3.4
    function strip(l: number, r: number, h: number, color: number, kind = 0, far = h) {
      g.quad(
        point(a, r, far),
        point(b, r, far),
        point(b, l, h),
        point(a, l, h),
        color,
        kind,
        Math.round(step * 2),
      )
    }
    const crown = east ? 0.112 : 0.083
    strip(cross ? -w : -w + 0.25, 0, crown, asphalt, 7)
    strip(0, turn ? w : w - 0.25, crown, asphalt, 7)
    for (const k of [-1, 1]) {
      if ((k < 0 && cross) || (k > 0 && turn)) continue
      strip((w - 0.25) * k, w * k, crown, gutter, 7)
      const kerb = west && k > 0 ? 0.169 : 0.257
      strip(w * k, w * k, crown, 0x79786f, 0, kerb)
      strip(w * k, (w + 0.19) * k, kerb, 0xb7b4a9)
    }
    if (!cross) {
      strip(-width, -w - 0.19, 0.255, paving, 8)
      strip(-width, -width, -0.33, 0x847d6e, 0, 0.255)
    }
    if (east) {
      strip(-0.072, 0.072, 0.16, paint)
      if (i % 3 === 0) for (const d of [-3.02, 3.02]) strip(d - 0.073, d + 0.073, 0.174, paint)
      if (!turn) {
        strip(w + 0.19, street.kerb, 0.23, 0x777977, 8)
        strip(street.kerb, street.kerb, 0.23, 0x777973, 0, -0.25)
      }
      if (a > approach + 63) {
        strip(13, 16.3, 0.141, 0xc4b698, 8)
        strip(13, 13, 0.141, 0x948975, 0, -0.22)
        strip(16.3, 16.3, 0.141, 0x948975, 0, -0.22)
      }
    } else {
      const outer = west ? 3.05 : 5.54
      strip(w + 0.19, outer, west ? 0.169 : 0.256, west ? 0x88867b : paving, 8)
      strip(outer, outer, west ? 0.169 : 0.256, 0x787263, 0, -0.26)
    }
    if (cross || turn) {
      const sign = cross ? -1 : 1
      const length = cross ? 52 : 11
      for (let d = w; d < length; d += 3) strip(sign * d, sign * (d + 3), 0.132, asphalt, 7)
    }
    if (i % 7 === 2 && !cross) {
      g.level = 2
      const f = frame(a, -w + 0.285, 0.169)
      g.flat(f, 0, 0.6, 0, -0.23, 0.23, 0x343b3c)
      for (let j = 0; j < 6; j++) g.flat(f, j * 0.1, j * 0.1 + 0.034, 0.01, -0.19, 0.19, metal)
      g.level = 0
    }
  }
  for (let s = 12; s < street.length; s += east ? 34 : 29) {
    if (s < start || s >= end) continue
    if (east && (s < approach + 21 || Math.abs(s - junction) < 8)) continue
    const position = gates.some((gate) => Math.abs(gate - s) < 1.42) ? s + 2.9 : s
    lantern(g, frame(position, -w - 0.64, 0.25), lamps, east)
  }
  if (east) {
    // Gaps in the two rows of street trees retain the views across
    // Am Binnenwasser. Omit trunks conflicting with the widened ramp.
    for (const [s, d] of trees) {
      if (s + approach < start || s + approach >= end || d > 12) continue
      const f = frame(s + approach, d, 0.256)
      g.level = 1
      g.flat(f, -1.06, 1.06, 0, -1.04, 1.04, 0x544d37)
    }
    for (const [i, s] of [
      27, 31, 67, 70, 88, 91, 105, 115, 132, 149, 181, 189, 208, 211, 237, 259, 297, 315, 351,
    ].entries()) {
      if (s + approach < start || s + approach >= end) continue
      const f = frame(s + approach, 9.04, 0.255).move(0, 0, 0, (i % 3 === 0 ? 1 : -1) * Math.PI * 0.5)
      parked(g, f, cars[(i * 5) % cars.length], i % 3 === 1)
    }
    for (const s of [82, 185, 305]) {
      if (s + approach < start || s + approach >= end) continue
      bicycle(g, frame(s + approach, -8.6, 0.264), s === 82 ? 0x9b432f : 0x56756a)
    }
  } else if (street === dyke) {
    // Small driveways in the gaps. Keep the pavement clear.
    for (const [i, s] of [188, 368, 407, 510, 721].entries()) {
      if (s < start || s >= end) continue
      const cart = s === 721
      const f = frame(s, cart ? -7 : -8.05, 0.23)
      g.level = 1
      const w = cart ? 1.92 : 1.55
      g.ledge(f, -w, w, -0.56, 0.56, cart ? -1.5 : -2.7, cart ? 1.57 : 2.62, 0x928c81, true)
      if (cart) tricycle(g, f)
      else parked(g, f.move(0, 0, 0, (i % 2 ? 1 : -1) * Math.PI * 0.5), cars[i], i === 2)
    }
    for (const s of [84, 180, 244, 382, 518, 674]) {
      if (s < start || s >= end) continue
      const f = frame(s, -5.24, 0.23)
      bicycle(g, f, 0x8e5142)
      bicycle(g, f.move(0.24, 0, 0.48, 0.12), 0x496166)
    }
    // Behind the last villa the bank falls away by more than two metres.
    // Keep the low garden boundary on the crest, clear of the service path.
    for (const [s, length] of [
      [731, 6],
      [737, 5.8],
      [770, 7],
      [777, 6.8],
      [792, 7],
    ]) {
      if (s < start || s >= end) continue
      g.level = 1
      hedge(g, frame(s, -6.19), length, 1.17, 2)
    }
    for (const s of [
      34, 129, 161, 256, 316, 379, 424, 461, 522, 599, 647, 697, 715, 727, 740, 748, 769, 776, 791,
    ]) {
      if (s < start || s >= end) continue
      shrub(g, frame(s, -6.82), 1.1, s)
    }
  }
}
const metal = 0x797973
