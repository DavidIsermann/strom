import { seeded } from '../world/path'
import type { Batch, Front } from './geometry'
import { ashlar, brick, hydrangea, iron, lattice, privet, roses, spray, stone, wood } from './material'

export type Yard = { f: Front; body: Batch; close: Batch; kind: number; seed: number; low?: boolean }

export function palette(kind: number, seed: number) {
  const estate = kind === 2,
    cottage = kind === 4
  const timber = cottage && seed % 4 !== 1
  const masonry = estate || cottage || seed % 3 === 0
  return {
    render: masonry ? brick : seed % 3 === 1 ? ashlar : stone,
    wall: masonry
      ? estate
        ? 0xa35a42
        : [0x975040, 0x855140, 0x9d6450][seed % 3]
      : [0xbab5a5, 0xb0a18d, 0xe1d6ba][seed % 3],
    cap: seed % 2 ? 0xb7ae9d : 0x928982,
    fence: timber ? wood : kind === 3 && seed % 2 ? lattice : iron,
    metal: timber
      ? [0xaa8255, 0x855f47, 0x5c806c, 0x90613e][seed % 4]
      : [0x3b514e, 0x464d4b, 0x4c6455][seed % 3],
  }
}

const foliage = [0x70913c, 0x588332, 0x729342, 0x939e49, 0x517c41, 0x849836]

// Rotate three interior sprays separately. The diagonal outer ones are
// inclined over the bed, breaking up the silhouette in a raking view.
function shrub(
  yard: Yard,
  u: number,
  v: number,
  r: number,
  h: number,
  leaf: number,
  bloom: number,
  angle: number,
) {
  const { f, body, close } = yard
  const y = f.floor(u, v) - 0.14
  for (let i = 0; i < 5; i++) {
    const a = angle + i * 2.4
    const dx = Math.cos(a) * r,
      dz = Math.sin(a) * r
    const shift = i < 3 ? 0.21 : 0.44
    const p = (s: number, t: number) =>
      f.point(u + s * dx - shift * dz * t, y + h * t, v + s * dz + shift * dx * t)
    const b = i < 3 ? body : close
    b.quad(
      p(-1, 0),
      p(1, 0),
      p(0.93, 1),
      p(-0.93, 1),
      leaf,
      i >= 3 || i === 1 ? bloom : spray,
      1,
      1,
      0.56,
      1,
    )
  }
}

function hedge(
  yard: Yard,
  l: number,
  r: number,
  v: number,
  radius: number,
  height: number,
  color: number,
  rand: () => number,
) {
  const { f, body } = yard
  const n = Math.max(1, Math.ceil((r - l) / 1.32))
  function section(i: number) {
    const u = l + ((r - l) * i) / n
    const foot = f.floor(u, v)
    const h = foot + height + rand() * 0.12
    const w = radius * (0.89 + rand() * 0.1)
    return [
      f.point(u, foot - 0.3, v - w),
      f.point(u, h - 0.16, v - w * 0.91),
      f.point(u, h, v - w * 0.55),
      f.point(u, h + 0.025, v + w * 0.54),
      f.point(u, h - 0.18, v + w * 0.93),
      f.point(u, foot - 0.3, v + w),
    ]
  }
  let a = section(0)
  const tone = [0.23, 0.74, 1, 0.94, 0.62, 0.23]
  for (let i = 1; i <= n; i++) {
    const b = section(i)
    for (let k = 0; k < 5; k++)
      body.quad(
        a[k],
        b[k],
        b[k + 1],
        a[k + 1],
        color,
        privet,
        1,
        k === 0 || k === 4 ? 1 : 0.35,
        tone[k],
        tone[k + 1],
      )
    if (i === 1) body.quad(a[0], a[5], a[3], a[2], color, privet, 1, 1, 0.18, 0.84)
    if (i === n) body.quad(b[0], b[5], b[3], b[2], color, privet, 1, 1, 0.18, 0.84)
    a = b
  }
}

function border(yard: Yard, l: number, r: number, depth: number, rand: () => number) {
  const { f, body, close, kind, seed } = yard
  const bank = kind === 0,
    park = kind === 1 || kind === 5
  const style = palette(kind, seed)
  const solid = bank || (kind === 3 && seed % 5 === 1)
  const railing = !bank && !park && !solid && (kind !== 2 || seed % 3 === 1)
  const pier = kind === 4 ? 0.105 : 0.16
  const blocks = Math.max(1, Math.round((r - l) / (bank ? 2.45 : park ? 3.9 : 3.26)))
  const height = bank ? 0.53 : solid ? 0.88 : park ? 0.2 : kind === 4 ? 0.27 : 0.395
  const thick = bank ? 0.218 : park ? 0.14 : kind === 4 ? 0.103 : 0.154
  const color = bank ? 0x9d9480 : park ? 0xada392 : style.wall
  const finish = bank ? ashlar : park ? stone : style.render
  const planted = depth > 1.3 && (bank || (!park && seed % 4 !== 0))
  const tall = yard.low ? 0.42 : kind === 2 ? 0.79 : kind === 4 ? 0.91 : 1.32

  for (let i = 0; i < blocks; i++) {
    const a = l + ((r - l) * i) / blocks,
      b = l + ((r - l) * (i + 1)) / blocks
    const base = [a, (a + b) * 0.5, b].flatMap((x) => [f.floor(x, -thick), f.floor(x, thick)])
    const low = Math.min(...base) - 0.49
    const top = Math.max(...base) + height
    // Open stretches in the greens below the apartment blocks.
    if (park && seed % 3 === 0) continue
    body.box(a, b, -thick, thick, low, top, color, finish)
    if (!park)
      body.box(a + 0.009, b - 0.009, -thick - 0.042, thick + 0.042, top - 0.036, top + 0.035, style.cap)
    if (bank) {
      // A recessed drain below the coping, with a projecting stone lip.
      const mid = (a + b) * 0.5
      if (rand() < 0.55) {
        // Ivy runs across the stone coping and hangs over its leading edge.
        const u = a + (b - a) * (0.27 + 0.46 * rand())
        const w = Math.min((b - a) * 0.22, 0.25 + rand() * 0.7)
        const drape = 0.23 + rand() * 0.38
        const leaf = foliage[(seed + i) % 6]
        for (const offset of [-0.38, 0.25]) {
          const x = u + offset * w
          close.quad(
            f.point(x - w * 0.7, top - 0.11, 0.38),
            f.point(x + w * 0.7, top - 0.11, 0.38),
            f.point(x + w * 0.78, top + 0.17, -0.41),
            f.point(x - w * 0.78, top + 0.17, -0.41),
            leaf,
            spray,
          )
          close.quad(
            f.point(x - w * 0.5, top - drape * (1 + offset), -0.25),
            f.point(x + w * 0.5, top - drape * (1 + offset), -0.25),
            f.point(x + w * 0.91, top + 0.17, -0.32 + offset * 0.05),
            f.point(x - w * 0.91, top + 0.17, -0.32 + offset * 0.05),
            leaf,
            spray,
            1,
            1,
            0.65,
            1,
          )
        }
      }
      close.box(mid - 0.083, mid + 0.083, -thick - 0.01, -thick, top - 0.39, top - 0.275, 0x363531)
      close.box(mid - 0.116, mid + 0.116, -thick - 0.074, -thick, top - 0.426, top - 0.387, 0x807b6b)
    }
    if (railing) {
      const bottom = top + 0.045,
        h = bottom + (kind === 4 ? 0.64 : 0.81)
      const repeats = Math.max(1, Math.round((b - a) / 1.16))
      body.quad(
        f.point(a, bottom, 0),
        f.point(b, bottom, 0),
        f.point(b, h, 0),
        f.point(a, h, 0),
        style.metal,
        style.fence,
        repeats,
        1,
      )
      close.box(a, b, -0.035, 0.035, h - 0.201, h - 0.164, style.metal, stone, true)
      // Each change of material or height finishes against an upright.
      if (i === 0) body.box(l - 0.044, l + 0.044, -0.059, 0.059, top - 0.12, h + 0.035, style.metal)
      if (i === blocks - 1)
        body.box(r - 0.043, r + 0.043, -0.055, 0.055, top - 0.12, h + 0.04, style.metal)
      if (i > 0) {
        if (kind === 3 && seed % 2) {
          body.box(a - pier, a + pier, -0.194, 0.194, low, h + 0.044, style.wall, style.render)
          close.box(a - pier - 0.036, a + pier + 0.036, -0.23, 0.23, h + 0.044, h + 0.114, style.cap)
        } else body.box(a - 0.043, a + 0.043, -0.055, 0.055, top - 0.13, h + 0.04, style.metal)
      }
    }
  }

  if (planted && r - l > 1.65)
    hedge(yard, l + 0.34, r - 0.34, 0.75, 0.418, bank ? 0.59 : tall, foliage[seed % 6], rand)
  if (park && depth > 1.3 && seed % 3 === 1 && r - l > 6) {
    // Hardwood seat along the precast garden edge beside the larger blocks.
    const u = l + (r - l) * 0.32
    const a = f.floor(u - 0.81),
      b = f.floor(u + 0.81)
    if (Math.abs(a - b) < 0.11) {
      const h = Math.max(a, b) + 0.44
      for (const x of [u - 0.68, u + 0.68])
        body.box(x - 0.106, x + 0.106, -0.235, 0.19, Math.min(a, b) - 0.32, h, 0xa69881)
      for (let j = 0; j < 4; j++) {
        const d = -0.28 + j * 0.129
        close.box(u - 0.95, u + 0.95, d, d + 0.109, h, h + 0.047, 0x96653e, stone, true)
      }
    }
  }
  // Low wing walls run *into* the garden to meet the raised ground.
  if (depth > 2 && r - l > 3.6 && (bank || kind === 3 || (kind === 4 && seed % 2))) {
    const u = l + 0.32
    let v = 0.22
    while (v < depth - 0.22) {
      const end = Math.min(depth - 0.16, v + 1.42)
      const a = f.floor(u, v),
        b = f.floor(u, end)
      const top = Math.max(a, b) + height * 0.77
      body.box(u - 0.095, u + 0.095, v, end, Math.min(a, b) - 0.42, top, color, finish)
      close.box(u - 0.12, u + 0.12, v, end, top - 0.02, top + 0.043, style.cap)
      v = end
    }
  }
}

export function garden(yard: Yard, l: number, r: number, depth: number) {
  const { kind, seed, low } = yard
  const rand = seeded(seed * 31 + 71)
  const park = kind === 1 || kind === 5
  const n = Math.max(1, Math.round((r - l) / (park ? 1.27 : 0.88)))
  const leaf = foliage[seed % 6],
    flower = seed % 3 === 0 ? roses : hydrangea
  border(yard, l, r, depth, rand)
  for (let i = 0; i < n; i++) {
    const u = l + ((i + 0.16 + rand() * 0.68) * (r - l)) / n
    const space = Math.min(u - l, r - u)
    if (space < 0.43 || rand() < (park ? 0.13 : 0.07)) continue
    const bloom = rand() < (kind === 0 ? 0.12 : 0.36) ? flower : spray
    const radius = Math.min(0.89, depth * 0.455, space - 0.12)
    const height = kind === 0 ? 0.75 : kind === 4 ? 0.73 : park ? 0.82 : 1
    const v = Math.min(depth - radius - 0.03, (kind === 0 ? 0.6 : 0.73) + rand() * 0.41)
    shrub(
      yard,
      u,
      v,
      radius,
      (height + rand() * 0.66) * Math.min(1, depth + 0.34) * (low ? 0.55 : 1),
      leaf,
      bloom,
      rand() * 3,
    )
    if (!low && depth > 2 && space > 1.04 && rand() < (park ? 0.83 : 0.44)) {
      const radius = Math.min(space - 0.22, 0.8 + rand() * 0.54, depth * 0.43)
      shrub(
        yard,
        u,
        depth - radius - 0.135,
        radius,
        0.98 + rand() * 1.12,
        foliage[(i + seed + 2) % 6],
        rand() < 0.35 ? flower : spray,
        rand() * 3,
      )
    }
    if (rand() < (kind === 0 ? 0.37 : 0.55) && space > 0.68) {
      // Low spillage over the front edge of the bed and at wall feet.
      const { f, close } = yard
      const leaf = foliage[(seed + 3) % 6]
      if (park && depth > 1.3 && seed % 3 === 1 && Math.abs(u - (l + (r - l) * 0.32)) < 1.38) continue
      const count = 1 + Math.floor(rand() * 4)
      for (let j = 0; j < count; j++) {
        const w = 0.17 + rand() * 0.31
        const x = u + (rand() - 0.5) * Math.min(0.62, 2 * (space - w))
        const v = -0.28 - rand() * 0.12
        const y = f.floor(x, v) - 0.095
        const h = kind === 0 ? 0.54 + rand() * 0.39 : 0.32 + rand() * 0.37
        close.quad(
          f.point(x - w, y, v),
          f.point(x + w, y, v),
          f.point(x + w * 0.87, y + h, v - 0.04),
          f.point(x - w * 0.87, y + h, v + 0.025),
          leaf,
          bloom,
          1,
          1,
          0.43,
          1,
        )
        close.quad(
          f.point(x - 0.27, y, v + 0.09),
          f.point(x + 0.23, y, v - 0.076),
          f.point(x + 0.21, y + h * 0.79, v - 0.08),
          f.point(x - 0.18, y + h * 0.79, v + 0.14),
          leaf,
          spray,
          1,
          1,
          0.35,
          1,
        )
      }
    }
  }
}

// A second planting line behind the enclosure. The survey reserved its
// whole width on the clear side of the entrance, right up to the stoop.
export function pathBed(yard: Yard, u: number, depth: number) {
  const { seed } = yard
  const rand = seeded(seed * 19 + 23)
  const count = Math.floor((depth - 5.3) / 0.97)
  for (let k = 0; k < count; k++) {
    const v = 5.76 + k * 0.97
    const h = k === count - 1 ? 1.55 : 0.64 + rand() * 0.45
    shrub(
      yard,
      u + (rand() - 0.5) * 0.24,
      v,
      0.67 + rand() * 0.14,
      h,
      foliage[(seed + k) % 6],
      k % 3 === 0 ? roses : hydrangea,
      rand() * 3,
    )
  }
}
