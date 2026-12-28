import type { Alignment, Frame } from './alignment'
import { pinWash, wash, type Fixtures } from './dusk'
import type { Batch, Spans } from './geometry'
import { concrete, stone } from './surface'

const steel = 0x515963
const web = 0x3e474f
const edge = 0x78818a
const shoe = 0x353b3e

function pier(g: Batch, masonry: Batch, line: Alignment, station: number, broad: boolean) {
  const s = line.clearStation(station, broad ? 3.8 : 1.65)
  const f = line.at(s)
  const cap = -line.profile.depth - 0.18
  const bottom = -f.center.y - 2
  const spacing = line.kind === 'central' ? 7.6 : line.kind === 'north' ? 8.3 : 9.25
  const width = 2 * spacing + 3.4
  if (broad) {
    // Rounded upstream and downstream cutwaters with a stone facing and projecting coping.
    const block = (y: number, h: number, w: number, l: number, color: number) => {
      const ring = (height: number) => {
        const points = []
        for (const sign of [-1, 1]) {
          for (let j = 0; j <= 8; j++) {
            const angle = (Math.PI * j) / 8
            points.push(
              f.at(
                sign * (w / 2 - 1.84 + Math.sin(angle) * 1.84),
                height,
                (sign * Math.cos(angle) * l) / 2,
              ),
            )
          }
        }
        return points
      }
      const batch = color === stone ? masonry : g
      batch.sweep(ring(y + h), ring(y), color, color !== stone)
    }
    block(bottom, 3.4, width + 1.2, 7.6, 0x5c5b53)
    block(bottom + 3.4, cap - bottom - 4.4, width, 6, stone)
    block(cap - 1, 0.5, width + 0.3, 6.3, concrete)
  }
  for (const sign of [-1, 1]) {
    const d = spacing * sign
    if (!broad) {
      const circular = line.kind === 'knee' && s > line.towers[0].s - 240 && s < line.towers[0].s
      if (circular) {
        g.rod(f.at(d, bottom), f.at(d, cap - 0.5), 1.25, 0x62676a, 12, 1.25, true)
        g.rod(f.at(d, bottom), f.at(d, bottom + 7), 1.31, concrete, 12)
      } else {
        g.block(f, d, (cap - 0.5 + bottom) / 2, 2.45, 2.6, cap - 0.5 - bottom, concrete)
      }
      g.block(f, d, cap - 0.8, 2.8, 3.05, 0.6, 0x8c8a83)
    }
    g.block(f, d, cap - 0.25, 1.15, 1.4, 0.52, shoe)
  }
  g.block(f, 0, cap + 0.35, 1.35, width, 0.7, web)
}

export function supports(g: Batch, masonry: Batch, line: Alignment) {
  if (!line.towers.length) return
  const first = line.towers[0].s,
    last = line.towers[line.towers.length - 1].s
  const central = line.kind === 'central'
  const north = line.kind === 'north'
  const from = first - (north ? 108 : central ? 257.75 : 242.15)
  const to = last + (north ? 108 : central ? 257.75 : 319)
  const approach = (s: number, end: number, span: number) => {
    const n = Math.round((end - s) / span)
    for (let i = 1; i < n; i++) pier(g, masonry, line, s + ((end - s) * i) / n, false)
  }
  if (from > 6) pier(g, masonry, line, from, north)
  if (to < line.length - 6) pier(g, masonry, line, to, true)
  if (north || central) pier(g, masonry, line, first, true)
  if (north) pier(g, masonry, line, last, true)
  else {
    for (let i = 1; i <= 4; i++) {
      const s = first - i * (central ? 51.55 : 48.75)
      if (s > 6) pier(g, masonry, line, s, false)
    }
  }
  approach(0, from, north ? 72 : 54)
  approach(to, line.length, 55)
  for (const s of [0, line.length]) {
    const f = line.at(s)
    g.block(f, 0, -f.center.y / 2 - 0.5, 3.2, line.profile.width * 2 - 0.5, f.center.y, 0x77766f)
  }
}

function tower(g: Batch, f: Frame, d: number, height: number, line: Alignment, fixtures: Fixtures) {
  const knee = line.kind === 'knee',
    north = line.kind === 'north'
  const width = north ? 1.55 : knee ? 2.25 : 3.15
  const length = north ? 1.9 : knee ? 4.1 : 5.85
  const foot = knee ? -f.center.y + 1.4 : -0.2
  const spacing = knee ? 8 : 5
  const pins = pinWash(f, spacing)
  // Upright steel plates. Recess at the centre, with a projecting web on the Knie.
  function shaft(offset: number, w: number, l: number, color: number) {
    const ring = (h: number, taper: number) => {
      const a = d + (offset - w / 2) * taper,
        b = d + (offset + w / 2) * taper
      const x = (l / 2) * taper
      return [f.at(a, h, -x), f.at(a, h, x), f.at(b, h, x), f.at(b, h, -x)]
    }
    const warm = wash(f.center.y + foot, height - foot)
    const cool = wash(f.center.y + foot, height - foot, true)
    const a = ring(height, north ? 0.69 : 0.81),
      b = ring(foot, 1)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      const outer = i === (d < 0 ? 0 : 2)
      const hasPins = !knee || (outer && offset * d > 0)
      const light = i % 2 !== 0 || north ? cool : hasPins ? pins : warm
      g.light.use(light, () => g.quad(a[i], a[j], b[j], b[i], color))
    }
    g.face([...a].reverse(), color)
    g.face(b, color)
  }
  if (knee) {
    shaft(Math.sign(d) * 0.45, width * 0.52, length, steel)
    shaft(-Math.sign(d) * 0.56, width * 0.48, length * 0.48, 0x464e57)
    for (let h = 0; h < height - 2; h += 8) {
      g.block(f, d - Math.sign(d) * 0.45, h, length * (1 - (0.19 * h) / height), 0.74, 0.13, web)
    }
    g.block(f, d, foot - 1.5, 5.3, 3.7, 3.05, stone)
    g.block(f, d, foot + 0.25, 4.6, 2.55, 0.5, concrete)
    g.block(f, d / 2, -2.95, 2.1, Math.abs(d), 1.2, web)
  } else {
    shaft(0, width, length, steel)
    if (!north) {
      for (const sign of [-1, 1]) {
        const panel = (h: number, t: number) => {
          const z = (sign * width * t) / 2
          return [
            f.at(z - 0.04, h, -0.23),
            f.at(z - 0.04, h, 0.23),
            f.at(z + 0.04, h, 0.23),
            f.at(z + 0.04, h, -0.23),
          ]
        }
        g.light.use(pins, () => g.sweep(panel(height, 0.81), panel(foot, 1), 0x29323c))
      }
    }
  }
  if (!north) {
    // The amber fixtures sit on the outside flange of each T, or both
    // faces of the single Oberkassel stem. Follow the steel's taper.
    for (let h = spacing; h < height - 1; h += spacing) {
      const taper = 1 - (0.19 * (h - foot)) / (height - foot)
      for (const sign of [-1, 1]) {
        if (knee && sign !== Math.sign(d)) continue
        const reach = knee ? 0.45 + width * 0.26 : width / 2
        fixtures.points.push({
          p: f.at(d + sign * (reach * taper + 0.09), h),
          kind: 'pin',
          nx: -sign * f.dz,
          nz: sign * f.dx,
        })
      }
    }
  }
  g.block(f, d, height + 0.07, length * 0.74, width * 0.72, 0.16, edge)
  for (const x of [-0.5, 0.5]) {
    fixtures.points.push({ p: f.at(d, height + 0.68, x), kind: 'twin' })
    g.rod(f.at(d, height, x), f.at(d, height + 0.58, x), 0.085, edge, 5)
    g.light.use('signal', () =>
      g.rod(f.at(d, height + 0.56, x), f.at(d, height + 0.8, x), 0.14, 0xb64c35, 6),
    )
  }
}

export function suspension(g: Batch, spans: Spans, line: Alignment, fixtures: Fixtures) {
  const knee = line.kind === 'knee',
    north = line.kind === 'north'
  const count = north ? 3 : 4
  for (const { s, d } of line.towers) {
    const f = line.at(s)
    // Move the ride-side faces just clear of the widened simulation path.
    const z = knee && d < 0 ? -16.35 : north && d > 0 ? 8.14 : d
    const height = knee ? 115.5 - f.center.y : north ? 40.2 : 100
    tower(g, f, z, height, line, fixtures)
    for (const direction of [-1, 1]) {
      const pitch = knee ? (direction < 0 ? 48.75 : 64) : north ? 36 : 51.55
      for (let k = 1; k <= count; k++) {
        const station = s + direction * pitch * k
        if (station < 0 || station > line.length) continue
        const fittings = spans.at(station)
        const base = line.at(station)
        const h = ((height - (north ? 1.65 : 4.2)) * k) / count
        const anchor = knee ? z : north && d > 0 ? 7.79 : z
        const y = knee ? -1.05 : 0.16
        if (knee) {
          g.block(base, anchor * 0.76, -1.85, 1.95, Math.abs(anchor) * 0.63, 1.7, steel)
        } else {
          g.block(base, anchor, 0.12, 3.5, north ? 0.52 : 1.5, 0.6, web)
        }
        for (const delta of line.kind === 'central' ? [-0.37, 0.37] : [0]) {
          const top = f.at(z + delta, h),
            end = base.at(anchor + delta, y)
          const r = north ? 0.15 : knee ? 0.185 : 0.165
          const v = top.clone().sub(end).normalize()
          const point = (t: number) => end.clone().addScaledVector(v, t)
          const neck = knee ? 8.3 : 3.2
          g.rod(point(neck), top, r, web, 6)
          if (knee) {
            // Keep the bundled core at silhouette resolution, including the last metres
            // below the collar. The separate outer strands only need to resolve nearby.
            const shift = base.at(1, 0).sub(base.center)
            for (let j = -2; j <= 2; j++) {
              const bundle = j === 0 ? g : fittings
              bundle.rod(
                point(0).addScaledVector(shift, j * 0.165),
                point(neck).addScaledVector(shift, j * 0.069),
                j === 0 ? r : 0.065,
                j === 0 ? web : steel,
                5,
              )
            }
          } else g.rod(end, point(neck), r * 1.35, steel)
          fittings.rod(point(neck - 0.3), point(neck + 0.07), r * 1.58, edge, 8, r * 1.52, true)
          fittings.rod(point(0), point(0.7), r * 1.65, shoe, 8)
        }
      }
    }
  }
}
