import type { Batch, Frame, Ground } from './batch'
import type { Plant } from '../trees'
import { approach, avenue, bend, dyke, occupiesStreet, type Street } from './streets'
import { seeded } from '../world/path'

function leaves(g: Batch, f: Frame, width: number, height: number, color: number, seed = 0) {
  g.face(f, -width / 2, width / 2, -height / 2, height / 2, 0, color, 6, seed)
}

// Use the very same models, wind and LOD pool as the riverbanks. Never
// build a second canvas atlas for this neighbourhood.
export const trees: [number, number, number][] = [
  [19, 7.8, 6.65],
  [46, 7.45, 5.7],
  [59, 8.8, 8.4],
  [76, 9.2, 10.6],
  [127, 9.3, 11.3],
  [144, 9, 10.7],
  [158, 7.8, 9.4],
  [135, 18.3, 12.3],
  [153, 18, 11],
  [204, 8.9, 12],
  [221, 9.2, 11],
  [245, 9.2, 12.5],
  [270, 9.1, 10.9],
  [287, 8.8, 13],
  [303, 9.2, 12.9],
  [319, 9.6, 11.4],
  [335, 10.1, 12],
  [359, 10.7, 13.3],
  [375, 11.1, 11.5],
  [400, 11.5, 12.5],
  [424, 11, 13.1],
]

export function streetTrees(ground: Ground) {
  const plants: Plant[] = []
  function add(street: Street, s: number, d: number, height: number) {
    const { x, y, z } = street.frame(s, d, ground).origin
    plants.push({ x, y: y - 0.18, z, height, kind: 'plane' })
  }
  for (const [s, d, h] of trees) add(avenue, s + approach, d, h)
  for (const s of [15, 42, 71, 107, 124, 159, 187, 209, 234, 273, 310, 337, 358]) {
    add(bend, s, -7.42, 8.7 + Math.sin(s) * 1.46)
  }
  for (const s of [
    49, 92, 161, 219, 247, 274, 303, 361, 397, 445, 469, 504, 535, 568, 606, 627, 650, 681, 710, 733,
    751, 775,
  ]) {
    add(dyke, s, -7.2, s < 145 ? 6.6 : 8.2 + Math.sin(s) * 1.91)
  }
  return plants
}

export function plantKaiserufer(plants: Plant[], ground: Ground) {
  return plants.filter((p) => !occupiesStreet(p.x, p.z)).concat(streetTrees(ground))
}

export function shrub(g: Batch, f: Frame, r: number, seed: number) {
  const rand = seeded(seed)
  for (let j = 0; j < 9; j++) {
    const a = 2.4 * j
    const radius = (j % 3) * 0.25 * r
    const t = f.move(
      Math.sin(a) * radius,
      r * (0.62 + rand() * 0.34) - radius * 0.36,
      Math.cos(a) * radius,
      rand() * 3.14,
    )
    leaves(g, t, r * 1.64, r * (1.1 + rand() * 0.6), [0x5c7028, 0x798036, 0x415924, 0x657835][j % 4])
  }
}

export function hedge(g: Batch, f: Frame, w: number, height: number, shade: number) {
  const edge = w * 0.5,
    h = height
  const c = [0x495c2c, 0x69732e, 0x355439, 0x617436][shade % 4]
  g.face(f, -edge, edge, -0.45, h - 0.09, 0.28, c, 9)
  g.face(f, -edge, edge, -0.45, h - 0.09, -0.28, c, 9)
  g.flat(f, -edge, edge, h, -0.2, 0.2, c, 9)
  for (const s of [-1, 1]) {
    g.quad(
      f.at(-edge, h - 0.09, s * 0.28),
      f.at(edge, h - 0.09, s * 0.28),
      f.at(edge, h, s * 0.2),
      f.at(-edge, h, s * 0.2),
      c,
      9,
    )
    g.quad(
      f.at(s * edge, -0.46, -0.28),
      f.at(s * edge, -0.46, 0.28),
      f.at(s * edge, h, 0.28),
      f.at(s * edge, h, -0.28),
      c,
      9,
    )
  }
  g.level = 2
  for (let i = 0; i < w; i += 0.51) {
    leaves(
      g,
      f.move(i - edge + 0.22, h - 0.14 + Math.sin(i * 12) * 0.043, 0.18, i * 1.2),
      0.87,
      0.5,
      c,
      1,
    )
  }
  g.level = 1
}
