import { brick, iron, type Builder } from '../kaiserswerth/fabric'
import { plank, post } from '../landwege/surfaces'
import { lanes } from '../landwege/sites'
import type { Tracks } from '../landwege/tracks'
import type { Ground } from '../deichweg/profile'
import { offset, type Path } from '../world/path'

// All points are behind Landwege's fences. Sample each post independently,
// particularly on the steep first access from the dike.
export function entrances(path: Path, ground: Ground, m: Builder, tracks: Tracks) {
  function foot(s: number, d: number) {
    const p = offset(path.at(s), -d)
    p.y = ground(p.x, p.z)
    return p
  }
  function place(s: number, d: number, yaw: number, draw: () => void, w: number, l: number) {
    const p = foot(s, d),
      at = path.at(s),
      a = Math.atan2(at.dz, at.dx) + yaw
    m.at(p.x, p.y, p.z, a, draw)
    tracks.contact(ground, p, a, w, l)
  }
  // Hinges stay clear of both the existing fence ends and the wheel tracks.
  function gate(s: number, d: number, paint: number, opening: number, rail = false) {
    // Use the actual axis of the straight side track, including its skew.
    const [, reach, advance, laneWidth] = lanes.find((l) => l[0] === s && l[1] < 0)!
    const at = path.at(s),
      slope = advance / -reach
    const centre = offset(at, -d, 0, (d - 1.6) * slope)
    const angle = Math.atan2(at.dz, at.dx) + Math.atan(slope)
    const width = laneWidth + 1.8
    for (const side of [-1, 1]) {
      const x = centre.x + ((side * width) / 2) * Math.cos(angle),
        z = centre.z + ((side * width) / 2) * Math.sin(angle)
      const y = ground(x, z)
      tracks.contact(ground, { x, y, z }, angle, 1.3, 1.29)
      m.at(x, y, z, angle, () => {
        if (rail) {
          m.box(0, -0.48, 0, 0.249, 1.92, 0.249, post(paint))
          m.box(0, 1.29, 0, 0.262, 0.064, 0.262, iron)
        } else {
          m.box(0, -0.52, 0, 0.39, 1.94, 0.39, brick(0x935440))
          m.box(0, 1.42, 0, 0.49, 0.108, 0.49, 0xc0ad90)
          m.box(0, 1.528, 0, 0.385, 0.056, 0.385, 0x897d68)
        }
        m.at(-side * (rail ? 0.146 : 0.215), 0, -0.03, side * opening, () => {
          const l = width * 0.43
          for (const y of [0.44, 1.06]) m.box((-side * l) / 2, y, 0, l, 0.131, 0.086, plank(paint))
          m.beam([0, 0.44, 0], [-side * l, 1.12, 0], 0.081, plank(paint), 0.11)
          for (const x of [0, -side * l]) m.box(x, 0.237, 0, 0.113, 1.07, 0.116, post(paint))
          m.detail(1, () => {
            if (!rail)
              for (let i = 1; i < 8; i++) {
                const rise = 0.086 * Math.cos((i / 8) * Math.PI)
                m.box((-side * l * i) / 8, 0.31, 0.078, 0.115, 0.96 + rise, 0.053, post(paint))
              }
            for (const y of [0.442, 1.055]) m.box(-side * 0.157, y, 0.116, 0.44, 0.066, 0.032, iron)
          })
        })
      })
    }
  }
  function boundary(s: number, t: number, d: number, e: number, paint: number, continuation = false) {
    const n = Math.ceil(Math.hypot(s - t, d - e) / 2.54)
    let a = foot(s, d)
    for (let i = 0; i <= n; i++) {
      const b = foot(s + ((t - s) * i) / n, d + ((e - d) * i) / n)
      if (i || !continuation) {
        m.box(b.x, b.y - 0.36, b.z, 0.143, 1.63, 0.143, post(paint))
        tracks.contact(ground, b, 0, 0.84, 0.83)
      }
      if (i) {
        for (const y of [0.46, 0.99])
          m.beam([a.x, a.y + y, a.z], [b.x, b.y + y, b.z], 0.067, plank(paint), 0.126)
        if (i === 1 || i === n)
          m.beam([a.x, a.y + 0.15, a.z], [b.x, b.y + 1, b.z], 0.085, plank(paint), 0.086)
      }
      a = b
    }
  }
  function trellis(s: number, d: number, width: number, yaw: number) {
    // A small freestanding fan for climbing roses.
    place(
      s,
      d,
      yaw,
      () => {
        const oak = 0x775331
        for (const sign of [-1, 1]) {
          m.box((sign * width) / 2, -0.33, 0, 0.118, 2.52, 0.118, post(oak))
          m.beam([(sign * width) / 2, 1.54, 0], [sign * (width / 2 - 0.49), 2.08, 0], 0.084, plank(oak))
        }
        m.box(0, 2.06, 0, width + 0.44, 0.119, 0.162, plank(oak))
        m.detail(1, () => {
          for (let j = 0; j <= 7; j++) {
            const x = (j / 7 - 0.5) * width
            m.box(x, 2.18, 0, 0.075, 0.089, 0.67, plank(oak))
            m.beam([x * 0.41, 0.07, 0], [x, 2.16, 0], 0.038, post(oak))
          }
          for (const h of [0.73, 1.22, 1.84]) m.box(0, h, 0.024, width, 0.045, 0.054, plank(oak))
        })
      },
      width + 0.85,
      1.45,
    )
  }
  return { gate, boundary, trellis }
}
