import * as T from 'three'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import type { XYZ } from '../world/path'

// OSM relation 284292 and its four circular projections. Local coordinates
// run parallel to the fronts. Heights are metres above the Paderborn datum.
const angle = (24.4 * Math.PI) / 180
const co = Math.cos(angle),
  si = Math.sin(angle)
export function site(x: number, z: number, y: number): XYZ {
  return { x: -2732.4 + co * x + si * z, z: -2464.2 + co * z - si * x, y }
}
export const turrets = [
  [-25.8, -37.4],
  [25.9, -37.1],
  [25.8, 36.4],
  [-23.0, 37.9],
]
const chalk = 0xf1e7d3,
  stone = 0xc3a77a,
  slate = 0x383c45,
  trim = 0x907451
const glass = 0x40525c,
  brass = 0xdbac54

export function neuhaus() {
  const root = new T.Group()
  root.name = 'Schloss Neuhaus · Gräfte und Innenhof'
  const walls = new StreetObjects(),
    windows = new StreetObjects()
  const roof = new Surface()
  function block(x: number, z: number, y: number, w: number, h: number, d: number, color: number) {
    walls.box(site(x, z, y), w, h, d, angle, color)
  }
  // Two long wings join the front and rear ranges, leaving the central
  // courtyard open. The west range faces the path through the Schlosspark.
  for (const sign of [-1, 1]) {
    const x = sign < 0 ? -16.6 : 18.1
    block(x, -0.5, 6.25, 13.2, 14.4, 71, chalk)
    block(sign < 0 ? -16.6 : 18.1, -0.5, 1.25, 13.6, 2.7, 71.5, 0xa59a84)
    const z = sign < 0 ? -28 : 27.5
    block(0.75, z, 6.25, 21.5, 14.4, 15, chalk)
    block(0.75, z, 1.25, 21.7, 2.7, 15.4, 0xa59a84)
    // Slopes meet over the ridge. The tall dark roof and the stepped gables
    // are legible even while the lower windows are behind the bank.
    for (const side of [-1, 1]) {
      const e = x + side * 7.1
      roof.quad(
        site(e, -36.6, 13.35),
        site(e, 35.6, 13.35),
        site(x, 28, 20.2),
        site(x, -28, 20.2),
        0,
        0,
        72,
        10,
      )
      const lip = z + side * 8.15
      roof.quad(
        site(-16.6 - side * sign * 7.1, lip, 13.35),
        site(18.1 + side * sign * 7.1, lip, 13.35),
        site(18.1, z, 20.2),
        site(-16.6, z, 20.2),
        0,
        0,
        36,
        10,
      )
    }
    block(x, -0.5, 20.22, 0.22, 0.21, 56.5, slate)
    block(0.75, z, 20.22, 35.2, 0.21, 0.2, slate)
    const face = z + sign * 7.5
    const outer = x + sign * 6.6
    for (const y of [2.4, 5.92, 9.54, 13.33]) {
      block(0.75, face, y, 48.6, 0.22, 0.35, stone)
      block(outer, -0.5, y, 0.36, 0.22, 71.4, stone)
    }
    for (const long of [false, true]) {
      const along = long ? 15 : 11
      const yaw = angle + (long ? Math.PI / 2 : 0)
      function wall(u: number, y: number, v: number) {
        return long ? site(outer + sign * v, u, y) : site(u, face + sign * v, y)
      }
      for (let j = 0; j < along; j++) {
        const u = (j - (along - 1) / 2) * (long ? 4.1 : 3.72) + (long ? 0 : 0.75)
        for (let floor = 0; floor < 3; floor++) {
          if (!long && j === 5 && floor === 0) continue
          const y = 4.25 + 3.64 * floor
          walls.box(wall(u, y, 0.09), 2.33, 2.4, 0.25, yaw, stone)
          windows.box(wall(u, y, 0.235), 1.96, 2.06, 0.08, yaw, glass)
          walls.box(wall(u, y, 0.3), 0.14, 2.1, 0.1, yaw, stone)
          walls.box(wall(u, y + 0.29, 0.3), 2.04, 0.125, 0.1, yaw, stone)
          walls.box(wall(u, y - 1.17, 0.18), 2.66, 0.16, 0.44, yaw, trim)
        }
      }
      for (let j = -2; j <= 2; j++) {
        const u = j * (long ? 12.4 : 7.44) + (long ? 0 : 0.75)
        walls.box(wall(u, 14.55, -0.5), 4.28, 3.8, 1.6, yaw, chalk)
        for (let step = 0; step < 4; step++) {
          const width = 4.76 - 0.97 * step
          walls.box(wall(u, 16.56 + 0.77 * step, -0.98), width, 0.8, 2.57, yaw, stone)
          walls.box(wall(u, 16.99 + 0.77 * step, -0.95), width + 0.26, 0.18, 2.9, yaw, trim)
        }
        windows.box(wall(u, 14.82, 0.35), 1.48, 1.93, 0.13, yaw, glass)
        walls.box(wall(u, 14.87, 0.45), 0.13, 2.13, 0.11, yaw, stone)
        walls.globe(wall(u, 19.65, -0.14), 0.27, brass)
      }
    }
    block(0.75, face + sign * 0.17, 4.2, 4.8, 4.7, 0.58, trim)
    block(0.75, face + sign * 0.52, 4.0, 3.45, 3.78, 0.28, 0x443329)
    // Stone access bridges over the moat, aligned with the two portals.
    const bridge = sign < 0 ? -47.4 : 46.8
    block(0.75, bridge, 2.08, 5.1, 0.5, 23.3, 0xb7aa95)
    for (const side of [-1, 1]) {
      block(0.75 + side * 2.35, bridge, 2.73, 0.33, 0.8, 23.3, stone)
      for (let j = -2; j <= 2; j++)
        block(0.75 + side * 2.35, bridge + 5 * j, 1.48, 0.57, 3.84, 0.57, stone)
    }
  }
  for (const [x, z] of turrets) {
    const ring = (y: number, h: number, r: number, t: number, color: number) =>
      walls.cone(site(x, z, y + h / 2), h, r, t, angle, color, 20)
    ring(-1, 15.8, 5.12, 5.04, chalk)
    ring(-0.45, 2.9, 5.35, 5.24, 0xa59a84)
    for (const y of [2.37, 5.91, 9.54, 13.34, 14.57]) ring(y, 0.25, 5.25, 5.25, stone)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      for (const y of [4.23, 7.87, 11.51]) {
        const point = site(x + Math.sin(a) * 5.07, z + Math.cos(a) * 5.07, y)
        walls.box(point, 1.56, 2.23, 0.29, angle + a, stone)
        windows.box(
          site(x + Math.sin(a) * 5.23, z + Math.cos(a) * 5.23, y),
          1.22,
          1.86,
          0.1,
          angle + a,
          glass,
        )
      }
    }
    ring(14.75, 0.55, 5.52, 5.63, slate)
    ring(15.3, 2.55, 5.63, 5.09, slate)
    ring(17.85, 2.55, 5.09, 3.43, slate)
    ring(20.4, 1.97, 3.43, 1.96, slate)
    ring(22.37, 0.37, 2.1, 2.1, stone)
    ring(22.74, 2.66, 1.83, 1.83, 0x343b40)
    for (let i = 0; i < 8; i++)
      walls.beam(
        site(x + Math.sin((i * Math.PI) / 4) * 1.84, z + Math.cos((i * Math.PI) / 4) * 1.84, 22.7),
        site(x + Math.sin((i * Math.PI) / 4) * 1.84, z + Math.cos((i * Math.PI) / 4) * 1.84, 25.4),
        0.098,
        stone,
      )
    ring(25.4, 0.51, 2.03, 2.26, slate)
    ring(25.91, 1.63, 2.26, 1.54, slate)
    ring(27.54, 1.73, 1.54, 0.12, slate)
    walls.beam(site(x, z, 29.18), site(x, z, 31.2), 0.055, brass)
    walls.globe(site(x, z, 29.78), 0.24, brass)
  }
  roof.build(
    root,
    new T.MeshStandardMaterial({ color: slate, side: T.DoubleSide, roughness: 0.85 }),
    'Schieferdächer',
    true,
  )
  walls.build(root, new T.MeshStandardMaterial({ roughness: 0.8 }))
  const panes = new T.MeshStandardMaterial({ roughness: 0.32, emissive: 0xffbc64, emissiveIntensity: 0 })
  windows.build(root, panes, false)
  return {
    root,
    update() {},
    setDusk(enabled: boolean) {
      panes.emissiveIntensity = enabled ? 0.34 : 0
    },
    dispose() {
      disposeGroup(root)
    },
  }
}
