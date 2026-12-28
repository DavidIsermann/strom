import { Batch, line, type Frame, type Ground, type Pair } from './batch'
import type { Front } from './fronts'
import { seeded } from '../world/path'

const zinc = 0x5b6063,
  iron = 0x323d40,
  stone = 0xd3cbbd,
  slate = 0x42484f

function balcony(
  g: Batch,
  f: Frame,
  l: number,
  r: number,
  y: number,
  solid: boolean,
  plant: boolean,
  offset: number,
) {
  const nose = offset || (solid ? 1.67 : 1.32)
  const sill = y + 0.06
  g.ledge(f, l - 0.06, r + 0.06, y - 0.16, 0.22, 0.22, nose + 0.04, stone, true)
  g.face(f, l, r, y - 0.25, y - 0.16, 0.34, 0x645f52)
  const h = solid ? 0.73 : 0.09
  g.face(f, l, r, sill, sill + h, nose, solid ? 0xb7b4a9 : iron)
  g.face(f, l, r, sill + h, sill + 1, nose, iron, 5, Math.round((r - l) * 5.8))
  g.ledge(f, l - 0.04, r + 0.04, sill + 1, 0.063, nose - 0.06, nose + 0.042, iron)
  for (const x of [l, r]) {
    g.quad(
      f.at(x, sill, 0.26),
      f.at(x, sill, nose),
      f.at(x, sill + h, nose),
      f.at(x, sill + h, 0.26),
      solid ? 0x9c9b91 : iron,
    )
    g.quad(
      f.at(x, sill + h, 0.26),
      f.at(x, sill + h, nose),
      f.at(x, sill + 1, nose),
      f.at(x, sill + 1, 0.26),
      iron,
      5,
      Math.ceil(nose * 5),
    )
  }
  g.level = 2
  if (plant) {
    const c = l + (r - l) * 0.32
    g.ledge(f, c - 0.46, c + 0.46, sill + 0.65, 0.21, nose - 0.05, nose + 0.19, 0x894d35, true)
    g.ledge(f, c - 0.49, c + 0.49, sill + 0.84, 0.22, nose - 0.09, nose + 0.22, 0x4c6032, true)
    for (let j = 0; j < 5; j++) {
      const x = c + 0.19 * (j - 2),
        t = sill + 1.02 + Math.sin(j * 4) * 0.068
      g.face(f, x - 0.114, x + 0.118, t - 0.07, t + 0.07, nose + 0.24, j % 2 ? 0xb23b33 : 0xd77969, 6)
    }
  }
  g.level = 1
}

function dormer(
  g: Batch,
  f: Frame,
  center: number,
  y: number,
  width: number,
  peaked: boolean,
  seed: number,
) {
  const l = center - width / 2,
    r = center + width / 2
  const top = y + 2.42,
    d = -0.71
  g.face(f, l, r, y + 0.25, top, d, slate)
  g.face(f, l + 0.14, r - 0.14, y + 0.86, top - 0.14, d + 0.042, 0xe3ded3, 1, seed)
  for (const x of [l, r]) {
    g.quad(f.at(x, y + 0.24, d), f.at(x, top, d), f.at(x, top, -3.9), f.at(x, y + 0.3, -3.9), slate)
    g.quad(
      f.at(x, top, d + 0.12),
      f.at(center, top + (peaked ? 0.6 : 0.075), d + 0.12),
      f.at(center, top + (peaked ? 0.6 : 0.075), -4.1),
      f.at(x, top, -4.1),
      zinc,
    )
    if (peaked)
      g.quad(
        f.at(x, top, d),
        f.at(center, top + 0.6, d),
        f.at(center, top - 0.08, d),
        f.at(x, top - 0.08, d),
        slate,
      )
  }
  g.face(f, l - 0.07, r + 0.07, top - 0.03, top + 0.05, d + 0.16, 0xacaca6)
  g.ledge(f, l, r, y + 0.76, 0.1, d, d + 0.2, stone)
}

function entrance(
  g: Batch,
  f: Frame,
  x: number,
  head: number,
  step: number,
  style: Front['style'],
  seed: number,
) {
  const dark = style === 'stone' || style === 'villa'
  const wood = dark ? 0x56372b : 0x36464b
  const l = x - 0.84,
    r = x + 0.84
  g.face(f, l, r, step, head, 0.135, wood)
  g.face(f, l + 0.13, r - 0.13, step + 0.38, head - 0.16, 0.148, wood, 3, seed)
  g.face(f, l, r, head - 0.57, head - 0.5, 0.164, wood)
  g.face(f, x - 0.08, x + 0.08, step, head - 0.53, 0.18, wood)
  g.ledge(f, l - 0.31, r + 0.31, head, 0.14, 0.12, dark ? 0.61 : 1.36, dark ? stone : zinc, true)
  for (const u of [l - 0.095, r + 0.095])
    g.ledge(f, u - 0.09, u + 0.09, step, head - step, 0.11, 0.44, dark ? 0xb7a58e : 0x87887f, true)
  g.level = 1
  const n = Math.max(2, Math.round(step / 0.155))
  for (let i = 0; i < n; i++) {
    const t = 0.76 + i * 0.33
    g.ledge(
      f,
      l - 0.27,
      r + 0.27,
      -0.28,
      step * (1 - i / n) + 0.28,
      t - (i ? 0.33 : 0.72),
      t,
      0x9d978c,
      true,
    )
  }
  g.ledge(f, r + 0.24, r + 0.57, step + 1, 0.52, 0.24, 0.4, iron, true)
  for (let j = 0; j < 4; j++)
    g.face(f, r + 0.29, r + 0.52, step + 1.09 + j * 0.09, step + 1.13 + j * 0.09, 0.415, 0xc0ad8e)
  g.face(f, x + 0.15, x + 0.19, step + 0.75, step + 1.42, 0.206, 0xd4b782)
  g.face(f, l - 0.14, l + 0.04, head - 0.6, head - 0.32, 0.45, 0xf5dfb8, 4)
}

// A curved three-storey oriel and the garden return on the actual
// LoD2 arc. These short arcs would otherwise be blind City wall segments.
function roundBay(g: Batch, site: Front, ground: Ground) {
  function arc(points: Pair[], floors: number, eave: number) {
    for (let i = 1; i < points.length; i++) {
      const { frame: f, length: w } = line(points[i - 1], points[i], ground)
      const h = eave - f.origin.y
      const rise = (h - 0.7) / floors
      g.level = 0
      g.ledge(f, 0, w, -1, 1.7, 0.01, 0.26, 0x897b6d, true)
      for (let j = 0; j < floors; j++) {
        const y = 0.7 + j * rise,
          top = y + rise
        g.face(f, -0.03, w + 0.03, y, top, 0.16, site.wall)
        g.face(f, 0.079, w - 0.079, y + 0.54, top - 0.64, 0.181, iron, 1, j * 53 + i * 29)
        g.ledge(f, -0.035, w + 0.035, top - 0.32, 0.18, 0.07, 0.29, stone, true)
        g.level = 1
        g.ledge(f, 0.05, w - 0.05, y + 0.42, 0.12, 0.08, 0.32, zinc)
        g.ledge(f, -0.03, 0.074, y, rise - 0.32, 0.11, 0.26, stone, true)
      }
      g.ledge(f, -0.04, w + 0.04, h - 0.09, 0.13, 0.02, 0.36, zinc, true)
    }
  }
  arc([site.a, [-1149.2, -1261.4], [-1149.9, -1262.5], site.b], site.floors, site.eave)
  // The rest of the arc is concealed by the lower adjoining building.
  arc(
    [
      [-1152.3, -1251.1],
      [-1151.2, -1252.2],
      [-1150.5, -1253.3],
    ],
    2,
    15.78,
  )
}

export function house(g: Batch, site: Front, ground: Ground) {
  if (site.style === 'round') return roundBay(g, site, ground)
  const { style, wall, axes, floors, attic } = site
  const { frame: f, length: w } = line(site.a, site.b, ground)
  const rng = seeded(Math.round(-site.a[0] * 1100))
  const height = site.eave - f.origin.y
  const pitch = w / axes
  const step = Math.min(0.65, Math.max(0.32, height - floors * 3.1))
  const rise = (height - step - 0.2) / floors
  const modern = style === 'ribbon' || style === 'loggia' || style === 'atelier'
  const dark = style === 'atelier' || style === 'loggia' || style === 'gable'
  const base = modern ? 0x747673 : 0x8e8070
  g.level = 0
  g.ledge(f, 0, w, -1.55, step + 1.55, 0.01, 0.31, base, true)
  g.ledge(f, 0, w, height - 0.2, 0.22, -0.1, 0.51, modern ? zinc : stone, true)
  if (style === 'ribbon' || style === 'loggia') {
    g.ledge(f, 0, w, height + 0.02, 0.25, -0.1, 0.32, wall, true)
    g.ledge(f, 0, w, height + 0.27, 0.075, -0.12, 0.42, zinc)
  }
  // A deep aperture in a continuous spandrel. Sides and sills are real
  // returns, so a moving camera sees the jamb occlude the room.
  for (let j = 0; j < floors; j++) {
    const y = step + rise * j
    const top = y + rise
    const seed = Math.floor(rng() * 251)
    for (let i = 0; i < axes; i++) {
      const x = pitch * (i + 0.5),
        lo = i * pitch,
        hi = lo + pitch
      const isDoor = j === 0 && i === site.entrance
      const bay = j > 0 && i === site.balcony && style === 'bay'
      const deck = j > 0 && i === site.balcony && (!bay || j === floors - 1)
      const width = isDoor
        ? 1.68
        : Math.min(
            pitch * (modern ? 0.855 : bay ? 0.76 : style === 'stone' ? 0.51 : 0.63),
            modern ? 4.05 : 2.47,
          )
      const l = x - width / 2,
        r = x + width / 2
      const d = bay ? 1.22 : 0.315
      const glass = d - 0.172
      const bottom = y + (isDoor ? 0 : deck ? 0.1 : modern ? rise * 0.255 : rise * 0.218)
      const head = top - (modern ? 0.59 : 0.56)
      const trim = style === 'ribbon' && j > 0 ? 0x9caaa8 : wall
      g.level = 0
      if (bay) {
        const bevel = Math.min(0.46, (pitch - width) * 0.48)
        for (const [edge, sign] of [
          [lo, 1],
          [hi, -1],
        ]) {
          const a = edge + sign * bevel
          g.quad(f.at(edge, y, 0.31), f.at(a, y, d), f.at(a, top, d), f.at(edge, top, 0.31), wall)
          g.quad(
            f.at(edge + sign * 0.055, bottom, 0.45),
            f.at(a - sign * 0.05, bottom, d - 0.09),
            f.at(a - sign * 0.05, head, d - 0.09),
            f.at(edge + sign * 0.055, head, 0.45),
            0xc0baaf,
            1,
            seed,
          )
        }
        g.ledge(f, lo, hi, y - 0.12, 0.15, 0.22, d + 0.05, stone, true)
        g.ledge(f, lo, hi, top - 0.13, 0.15, 0.2, d + 0.08, j === floors - 1 ? zinc : stone, true)
        g.face(f, lo + bevel, l, y, top, d, wall)
        g.face(f, r, hi - bevel, y, top, d, wall)
      } else {
        g.face(f, lo, l, y, top, d, trim)
        g.face(f, r, hi, y, top, d, trim)
      }
      if (!isDoor) g.face(f, l, r, y, bottom, d, wall)
      g.face(f, l, r, head, top, d, wall)
      for (const u of [l, r])
        g.quad(
          f.at(u, bottom, glass - 0.02),
          f.at(u, bottom, d),
          f.at(u, head, d),
          f.at(u, head, glass - 0.02),
          0x897f71,
        )
      g.flat(f, l, r, head, d, glass - 0.02, base)
      g.flat(f, l, r, bottom, glass - 0.02, d + 0.09, stone)
      if (isDoor) {
        entrance(g, f, x, head, step, style, seed)
        continue
      }
      g.face(
        f,
        l,
        r,
        bottom,
        head,
        glass,
        dark ? iron : 0xdedbd2,
        modern || width > 2.16 ? 2 : 1,
        seed + Math.floor(i / 2) * 45,
      )
      g.level = 1
      if (!deck && !modern)
        g.ledge(f, l - 0.12, r + 0.12, bottom - 0.115, 0.112, d - 0.026, d + 0.13, stone)
      if (deck)
        balcony(
          g,
          f,
          lo + 0.14,
          hi - 0.14,
          y,
          style === 'loggia',
          rng() > 0.44,
          bay ? 1.56 : style === 'stone' ? 0.61 : 0,
        )
      if (style === 'stone' && !deck)
        g.ledge(f, l - 0.15, r + 0.15, head + 0.02, 0.165, d - 0.01, d + 0.115, 0xe4d7bf)
      if (style === 'loggia' && j > 0 && rng() > 0.66) {
        const fabric = rng() > 0.5 ? 0x927951 : 0x456456
        g.quad(
          f.at(l, head, 0.32),
          f.at(r, head, 0.32),
          f.at(r, head - 0.48, 1.04),
          f.at(l, head - 0.48, 1.04),
          fabric,
        )
        g.face(f, l, r, head - 0.59, head - 0.48, 1.04, fabric)
      }
    }
    g.level = 1
    if (style === 'ribbon' || style === 'stone' || j === 0)
      g.ledge(f, 0, w, top - 0.125, 0.12, 0.3, modern ? 0.47 : 0.52, stone)
    if (style === 'ribbon') g.face(f, 0, w, top - 0.25, top - 0.13, 0.33, 0x929996)
  }
  g.level = 1
  for (const x of [0.085, w - 0.085]) {
    g.beam(f.at(x, 0, 0.4), f.at(x, height, 0.4), 0.065, zinc)
    if (style === 'stone' || style === 'villa')
      g.ledge(f, x - 0.075, x + 0.075, step, height - step - 0.2, 0.28, 0.435, stone)
    g.quad(f.at(x, step, 0), f.at(x, step, 0.315), f.at(x, height, 0.315), f.at(x, height, 0), wall)
  }
  if (style === 'gable') {
    const mid = w * 0.5,
      peak = height + site.peak
    g.quad(
      f.at(0.08, height - 0.16, 0.36),
      f.at(w - 0.08, height - 0.16, 0.36),
      f.at(mid + 0.04, peak, 0.36),
      f.at(mid - 0.04, peak, 0.36),
      wall,
    )
    for (const dir of [-1, 1]) {
      g.beam(f.at(mid + dir * mid, height, 0.48), f.at(mid, peak + 0.09, 0.48), 0.126, zinc)
      const c = mid + dir * 0.87
      g.face(f, c - 0.65, c + 0.65, height + 0.5, height + 2.32, 0.419, iron, 1, Math.floor(rng() * 255))
    }
    g.ledge(f, mid - 1.8, mid + 1.8, height + 0.32, 0.17, 0.34, 0.72, stone, true)
  }
  for (let n = 0; n < attic; n++) {
    const u = (w * (n + 1)) / (attic + 1)
    dormer(
      g,
      f,
      u,
      height,
      Math.min((w / (attic + 1)) * 0.7, style === 'loggia' ? 2.9 : 2.2),
      style === 'villa',
      Math.floor(rng() * 255),
    )
  }
  if (attic && rng() > 0.3) {
    const c = w * 0.7
    g.ledge(f, c - 0.32, c + 0.32, height, 5.08, -3.68, -3.12, 0x7d6856, true)
    g.face(f, c - 0.32, c + 0.32, height, height + 5.08, -3.68, 0x726355)
    g.ledge(f, c - 0.4, c + 0.4, height + 5.08, 0.14, -3.76, -3.04, zinc, true)
  }
}
