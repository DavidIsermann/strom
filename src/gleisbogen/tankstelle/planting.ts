import { offset, seeded, type Path } from '../../world/path'
import { band } from '../finish'
import { shift, type Cells, type Ground } from '../mesh'
import { lines } from '../railway'
import { foliage } from '../verge'
import { yardLevel } from '.'
import { along, edge, kerb, thicket } from './survey'

const leaves = [0x84973e, 0x71893e, 0x657934, 0x96a549, 0x5d7336]

/** Shrubs in the strip along the sidewalk and the overgrown bank towards the
 * railway. They join the existing batches of the cutting, without a draw. */
export function planting(cells: Cells, course: Path, ground: Ground) {
  const random = seeded(3537)
  const pick = () => leaves[Math.floor(random() * leaves.length)]
  const level = yardLevel(course, ground)
  for (let s = 19353.4; s < 19437; s += 0.95 + random() * 0.5) {
    const right = along(edge, s, 1)
    const width = right - 0.14 - kerb
    const p = shift(course.at(s), 0, kerb + 0.24 + width * 0.52)
    p.y = level(p.x, p.z) + 0.02
    const g = cells.at(p)
    const angle = Math.atan2(p.dz, p.dx)
    g.fine = true
    foliage(g, p, 0.7 + random() * 0.5, 0.3 + random() * 0.24, 0x97934a, angle + random() * 0.5, true)
    g.fine = false
    // Leave windows onto the yard, and nothing next to the wash hall.
    if (width < 0.85 || Math.sin(s * 0.46) > 0.35) continue
    const h = 0.55 + random() * 0.42
    for (let j = 0; j < 3; j++)
      foliage(g, p, 0.8 + random() * 0.22, h * (0.8 + random() * 0.3), pick(), angle + (j - 1) * 0.62)
  }
  for (const [x, z, height] of thicket) {
    const p = { ...course.at(19400), x, z, y: ground(x, z) - 0.35 }
    const room = Math.min(...[lines.yard, lines.loop].map((l) => l.project(p).separation))
    const g = cells.at(p)
    const reach = Math.min(height * 0.62, room - 2.6)
    if (reach < 0.8) continue
    if (height > 3.7) {
      g.bar(p, offset(p, 0.15, height * 0.8, 0.2), 0.19, 0x5d5345)
      g.bar(offset(p, 0.05, height * 0.3), offset(p, 0.9, height * 0.72, 0.7), 0.1, 0x5d5345)
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + random(),
        r = random() * reach * 0.42
      const y = i < 3 ? 0 : height * (0.16 + random() * 0.26)
      foliage(
        g,
        shift(p, Math.cos(a) * r, Math.sin(a) * r, y),
        reach * (1.05 + random() * 0.4),
        height * (0.5 + random() * 0.16),
        pick(),
        a,
      )
    }
  }
}
