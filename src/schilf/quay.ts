import { Mesh, MeshLambertMaterial } from 'three'
import { Builder } from '../riverlife/geometry'
import { clamp, seeded } from '../world/path'
import type { Ground } from './growth'
import { angle, corner, place } from './site'

// SW corner of the Fischereiamt and its long facade, LoD2 DEBE04YY500005ou.
// The aerial view shows a narrow recess directly south of the building.
// Return the retaining wall into the slope on its far side, leaving it open.
export function quay(ground: Ground) {
  const sample = (u: number, v: number) => {
    const p = place(u, v)
    return ground(p.x, p.z)
  }
  const height = sample(7, 10)
  if (!(height > 0.68 && height < 2.1 && sample(-3, 6) < 0)) return
  const crest = clamp(height - 0.09, 1.15, 1.42)
  const low = Math.min(-0.84, sample(1, 5), sample(1, 10), sample(1, 16)) - 0.34
  const m = new Builder(0)
  const random = seeded(1987)
  const face = 0x875844,
    stone = 0xb3aa94
  // Continuous buried core with damp courses, a dark joint and coping.
  m.box(6.52, (crest + low) / 2, 7.56, 11.44, crest - low, 4.32, face)
  m.box(3.21, (crest + low) / 2 - 0.02, 12.88, 4.82, crest - low, 6.32, face)
  m.box(0.83, 0.13, 10.72, 0.23, 0.55, 10.7, 0x514b3d)
  m.box(6.44, 0.13, 5.43, 11.25, 0.55, 0.23, 0x5b5146)
  m.box(1.05, crest - 0.03, 10.72, 0.67, 0.13, 10.71, 0x584739)
  m.box(6.8, crest - 0.03, 5.65, 10.86, 0.13, 0.67, 0x584739)
  for (let i = 0; i < 10; i++) {
    const tint = i % 3 === 0 ? 0x9f9583 : stone
    m.box(1.05, crest + 0.11, 5.88 + 1.07 * i, 0.75, 0.178, 1.05, tint)
    m.box(1.98 + 1.09 * i, crest + 0.11, 5.65, 1.07, 0.178, 0.75, tint)
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.42 + ((crest - 0.46) * (i + 0.5)) / 4
    for (let k = 0; k < 12; k++) {
      const colour = [0x865443, 0x794635, 0x93604c][Math.floor(random() * 3)]
      const left = 0.85 + 0.93 * k,
        start = 5.43 + 0.87 * k
      const half = (crest - 0.46) / 8 - 0.009
      m.quad(
        [0.77, y - half, start],
        [0.77, y - half, start + 0.85],
        [0.77, y + half, start + 0.85],
        [0.77, y + half, start],
        colour,
        0.72,
        0.95,
      )
      m.quad(
        [left + 0.91, y - half, 5.37],
        [left, y - half, 5.37],
        [left, y + half, 5.37],
        [left + 0.91, y + half, 5.37],
        colour,
        0.72,
        0.95,
      )
    }
  }
  const geo = m.finish()
  geo.deleteAttribute('glazing')
  geo.deleteAttribute('warm')
  geo.rotateY(-angle)
  geo.translate(corner.x, 0, corner.z)
  const wall = new Mesh(geo, new MeshLambertMaterial({ vertexColors: true }))
  wall.name = 'Fischereiamt · Ufermauer'
  wall.receiveShadow = true
  return wall
}
