import { amber, red, white as neutral } from '../riverlife/beacons'
import { type Frame, type Plan, type Yard, white } from './geometry'
import { Tile } from './paint'

// Small overlapping reservations also work when the LoD2 data splits a mill
// into separate buildings for the stairwell, elevator and individual wings.
const sites: [number, number, number][] = [
  [-7566, -12556, 24],
  [-7575, -12536, 10],
  [-7526, -12548, 23],
  [-7511, -12586, 21],
  [-7521, -12617, 11],
  [-7493, -12569, 13],
  [-7482, -12606, 15],
  [-7471, -12590, 10],
  [-7474, -12502, 23],
  [-7480, -12525, 10],
  [-7470, -12462, 16],
  [-7708, -13086, 7],
  [-7666, -13048, 15],
  [-7574, -12993, 23],
  [-7601, -13008, 14],
  [-7548, -12979, 14],
]
export const millSites = sites.map(([x, z, radius]) => ({ x, z, radius }))

const roof = 0x57524c,
  stone = 0xb9a894,
  brick = 0x784c38,
  slate = 0x484745
function hip(f: Frame, x: number, y: number, z: number, w: number, d: number, h: number, inset: number) {
  const u = w / 2,
    v = d / 2,
    s = u - inset,
    t = v - inset
  f.quad([x - u, y, z + v], [x + u, y, z + v], [x + s, y + h, z + t], [x - s, y + h, z + t], roof)
  f.quad([x + u, y, z - v], [x - u, y, z - v], [x - s, y + h, z - t], [x + s, y + h, z - t], roof)
  f.quad([x - u, y, z - v], [x - u, y, z + v], [x - s, y + h, z + t], [x - s, y + h, z - t], slate)
  f.quad([x + u, y, z + v], [x + u, y, z - v], [x + s, y + h, z - t], [x + s, y + h, z + t], slate)
  f.quad(
    [x - s, y + h, z + t],
    [x + s, y + h, z + t],
    [x + s, y + h, z - t],
    [x - s, y + h, z - t],
    roof,
  )
}

// Add recessed window bays and projecting pilasters to all four elevations.
function bays(
  f: Frame,
  w: number,
  d: number,
  n: number,
  m: number,
  y: number,
  h: number,
  tile: Tile,
  trim: number,
) {
  function side([x, z]: Plan, [u, v]: Plan, count: number) {
    const dx = (u - x) / count,
      dz = (v - z) / count
    for (let i = 0; i < count; i++) {
      const a = x + dx * i,
        b = z + dz * i
      f.wall([a, b], [a + dx, b + dz], y, y + h, white, tile, 0.73)
      f.box(a, y + h / 2, b, 0.43, h + 0.22, 0.43, trim)
    }
  }
  const a = w / 2 + 0.065,
    b = d / 2 + 0.065
  side([-a, b], [a, b], n)
  side([a, -b], [-a, -b], n)
  side([a, b], [a, -b], m)
  side([-a, -b], [-a, b], m)
}

function steeple(f: Frame, x: number, y: number, z: number) {
  f.box(x, y + 3.1, z, 15.2, 6.6, 8.6, white, Tile.Brick)
  f.drum(x, y, z, 5.55, 9.2, 0x76513f, 5.55, 8)
  f.drum(x, y + 9.02, z, 5.8, 1.98, 0x52615b, 4.8, 8)
  f.lod(1)
  for (const s of [-1, 1]) {
    f.wall(
      [x - s * 1.07, z + 5.59 * s],
      [x + s * 1.07, z + 5.59 * s],
      y + 3.8,
      y + 5.95,
      white,
      Tile.Clock,
    )
    for (const a of [-6.15, 6.15])
      f.wall(
        [a - s * 1.1, z + 4.32 * s],
        [a + s * 1.1, z + 4.32 * s],
        y + 3.3,
        y + 5.4,
        white,
        Tile.Glass,
      )
  }
  f.beam([x, y + 11, z], [x, y + 15, z], 0.085, slate)
}

function roters(yard: Yard) {
  // The blind arches, octagonal clock turret and red lettering distinguish
  // the 1916 brick silo from the white, pneumatic unloading silo at the water.
  const tower = yard.at(-7566, -12556, 0.873)
  tower.box(0, 15, 0, 38, 34, 25.5, white, Tile.Brick)
  tower.box(0, 32.1, 0, 38.5, 0.4, 26, stone)
  tower.box(0, 33.85, 0, 38, 3.2, 25.5, white, Tile.Brick)
  tower.box(0, 35.6, 0, 38.8, 0.4, 26.3, stone)
  hip(tower, 0, 35.8, 0, 38.7, 26.3, 8.1, 9.1)
  steeple(tower, 0, 42.5, 0)
  bays(tower, 38, 25.5, 9, 6, 3.6, 26.8, Tile.Blind, brick)
  tower.wall([-19.09, -12.6], [-19.09, 12.6], 32.4, 35.2, white, Tile.MillSign)
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const x = i * 4.22
      tower.wall(
        [x - 0.85 * side, side * 12.82],
        [x + 0.85 * side, side * 12.82],
        32.75,
        34.65,
        white,
        Tile.Glass,
      )
    }
  }
  tower.lod(2)
  tower.box(-21.8, 3.45, 0, 6, 0.24, 27, slate)
  for (const z of [-12, -6, 0, 6, 12]) {
    tower.beam([-19, 2, z], [-24.6, 3.4, z], 0.11, stone)
    tower.box(-24.6, 1.6, z, 0.13, 3.5, 0.13, slate)
  }
  for (const z of [-9, 0, 9]) tower.lens(-24.47, 3.28, z, amber, 292, 0.82, 13)
  tower.box(0, 3.7, 0, 38.7, 0.3, 26.2, stone)
  tower.lod(0).box(0, 20, 16.3, 19, 43, 7.8, 0xaba9a4, Tile.Fluting)

  // Two wings around the mill yard, with the old window grid on the street side.
  for (const [x, z, angle, w, d, h] of [
    [-7526, -12548, -0.332, 41, 20, 31],
    [-7510, -12585, 1.085, 48, 13, 22],
    [-7492, -12566, -0.41, 23, 14, 22],
  ]) {
    const f = yard.at(x, z, angle)
    f.box(0, h / 2 - 1, 0, w, h + 2, d, white, Tile.Brick)
    f.box(0, h + 0.25, 0, w + 0.8, 0.55, d + 0.8, roof)
    f.lod(1)
    bays(f, w, d, Math.round(w / 8), Math.round(d / 8), 1, h * 0.61, Tile.Mill, brick)
    f.box(0, h * 0.61 + 1.25, 0, w + 0.7, 0.4, d + 0.7, stone)
    bays(
      f,
      w + 0.07,
      d + 0.07,
      Math.round(w / 9),
      Math.round(d / 8),
      h * 0.61 + 1.5,
      h * 0.39 - 1.6,
      Tile.Mill,
      stone,
    )
  }
  const annex = yard.at(-7521, -12617, 0.88)
  annex.box(0, 2.4, 0, 16, 7.7, 16, white, Tile.Brick)
  annex.box(0, 6.4, 0, 16.6, 0.32, 16.6, slate)
  annex.lod(2).box(0, 2.3, 0, 16.18, 2.5, 16.18, white, Tile.Glass)
  const silo = yard.at(-7480, -12605, 1.08)
  silo.box(0, 20, 0, 38, 46.6, 16.3, 0xe6e1d3, Tile.Concrete)
  silo.box(0, 40, 0, 38.2, 4, 16.5, white, Tile.Brick)
  silo.box(14.1, 22.9, 0, 9.9, 51, 16.6, 0xf2eee3, Tile.Brick)
  silo.box(-4, 43.7, 0, 28, 2.1, 9, 0xb7b9b6, Tile.Metal)
  silo.lod(1)
  for (const s of [-1, 1]) {
    for (let i = -5; i < 3; i++)
      silo.wall(
        [i * 3.4 - 0.81 * s, s * 8.34],
        [i * 3.4 + 0.81 * s, s * 8.34],
        39.15,
        40.8,
        white,
        Tile.Glass,
      )
    for (let j = 1; j < 12; j++) {
      silo.box(14.1, j * 4, 8.35 * s, 10, 0.25, 0.16, 0xe1dbcd)
      silo.wall(
        [14 - 2 * s, s * 8.48],
        [14 + 2 * s, s * 8.48],
        j * 4 + 0.9,
        j * 4 + 2.6,
        white,
        Tile.Glass,
      )
    }
    for (const x of [9.3, 14, 18.9]) silo.box(x, 23, 8.46 * s, 0.35, 49, 0.24, 0xe2dfd1)
  }
  silo.lens(15, 23.9, -14.13, neutral, 552, 0.82, 18)
  silo.box(15, 22, -11, 6.5, 4, 6, 0xb5b6b0, Tile.Metal)
  silo.beam([15, 23, -12], [15, 17, -24], 0.75, 0x8c9491, 8)
  silo.beam([15, 17, -24], [15, 6, -24], 0.67, 0x89857b, 8)
}

function schou(yard: Yard) {
  const f = yard.at(-7474, -12502, 1.403)
  f.box(0, 13, 0, 60, 32, 20, white, Tile.Schou)
  f.box(0, 30, 0, 60.8, 2, 20.6, 0xddd8c9, Tile.Concrete)
  f.box(0, 31.8, 0, 59, 1.6, 12, 0xb45840)
  f.box(-25, 17.2, 0, 10.5, 38, 20.6, 0xa69883, Tile.Concrete)
  f.box(-26, 38, 0, 9, 4, 8, 0xab9e8e, Tile.Concrete)
  f.drum(-26, 40, 0, 5, 3.4, 0x536064, 2.2, 12)
  f.lod(1)
  bays(f, 60, 20, 4, 2, 1.5, 27.5, Tile.Schou, 0xa69581)
  for (const s of [-1, 1]) {
    f.wall([-25 - 5 * s, 10.36 * s], [-25 + 5 * s, 10.36 * s], 1.6, 34.8, 0xd3c5b2, Tile.Mill)
    f.wall([-30.32, 8 * s], [-30.32, 8 * s + 1.6], 2, 32, white, Tile.Glass)
    f.box(-30.35, 17, 6.4 * s, 0.5, 34, 0.5, 0x9b8e7c)
  }
  f.wall([-30.37, -6], [-30.37, 6], 1.6, 34, 0xd8d2c7, Tile.Mill)
  const elevator = yard.at(-7470, -12462, 1.4)
  elevator.box(0, 39.7, 0, 20, 84, 25, white, Tile.Tower)
  elevator.box(0, 47, 0, 20.4, 0.62, 25.4, 0x675f56)
  elevator.box(0, 82.8, 0, 17, 3.6, 22, 0xc0c1ba, Tile.Metal)
  elevator.box(0, 85, 0, 11, 2, 15, 0x998e81)
  elevator.lens(-5, 87.65, 3, red, 1230, 1.08)
  elevator.lod(1).box(0, 80, 0, 20.2, 1.6, 25.2, white, Tile.Glass)
  for (const x of [-4, 0, 5]) elevator.box(x, 86.5, 3, 2, 2, 4, 0x777e81, Tile.Grille)
}

function harbourOffice(yard: Yard) {
  const office = yard.at(-7708, -13086, 0.81)
  office.drum(0, -2, 0, 4.35, 5.8, 0x584b41, 4.35, 12, Tile.Quay)
  office.drum(0, 3.8, 0, 4.6, 0.6, 0xe5dfcf, 5.2, 12)
  office.drum(0, 4.4, 0, 4.75, 2.55, white, 5.29, 12, Tile.Side)
  office.drum(0, 6.95, 0, 5.55, 0.61, 0xafaba5, 5.35, 12)
  office.box(6, 2.47, 0, 6, 5.2, 7, 0xb7b2a1, Tile.Concrete)
  office.lod(1).beam([0, 7.4, 0], [0, 13, 0], 0.1, slate)
  office.lens(0, 13.07, 0, neutral, 611, 0.73)
  office.beam([0, 11, -1.7], [0, 11, 1.7], 0.13, stone)
  const shed = yard.at(-7666, -13048, 0.716)
  shed.box(0, 3.5, 0, 40, 10, 13, white, Tile.Loading)
  shed.box(0, 8.7, 0, 40.5, 0.4, 13.6, stone)
  for (const s of [-1, 1]) {
    shed.box(s * 17.6, 5, 0, 5.5, 12.5, 13.6, white, Tile.Brick)
    hip(shed, 17.6 * s, 11.25, 0, 6, 14, 3.6, 2.8)
  }
  shed.lod(1)
  bays(shed, 40, 13, 6, 2, 0.8, 4.36, Tile.Loading, brick)
  bays(shed, 40, 13, 6, 2, 5.45, 3.1, Tile.Warehouse, brick)
  shed.box(0, 5.3, 0, 40.4, 0.22, 13.56, stone)
}

function warehouse(yard: Yard) {
  const f = yard.at(-7574, -12993, 0.503)
  f.box(0, 1.5, 0, 83, 7, 21, 0xc2ab91, Tile.Loading)
  f.box(0, 9.8, 0, 42, 10, 20, 0xc49971, Tile.Warehouse)
  hip(f, 0, 14.8, 0, 42.6, 20.6, 4.8, 7)
  for (const s of [-1, 1]) {
    f.box(11 * s, 10.8, 0, 5, 13, 22, 0x856041)
    hip(f, 11 * s, 17.3, 0, 5.6, 22.4, 3.8, 2.2)
    f.box(39 * s, 4.3, 0, 6, 10, 21.5, 0x805b41)
    hip(f, 39 * s, 9.3, 0, 6.4, 22, 2.7, 2.8)
    f.box(30 * s, 5.4, 0, 17, 0.75, 22, slate)
  }
  f.lod(1)
  bays(f, 42, 20, 6, 3, 5, 9.8, Tile.Warehouse, 0x6a4831)
  bays(f, 83, 21, 12, 4, 0.7, 4.3, Tile.Loading, 0x67452e)
  for (const s of [-1, 1]) {
    for (const x of [-32, -8, 16, 36]) f.lens(x, 4.94, 13.47 * s, amber, 560, 0.83, 10)
    f.box(0, 5.15, 12 * s, 84, 0.2, 4, 0x545353)
    f.box(0, 0.35, 12 * s, 84, 0.72, 4, 0xa69985)
    for (const x of [-11, 11])
      f.wall([x - 2 * s, 11.06 * s], [x + 2 * s, 11.06 * s], 5.5, 16.8, white, Tile.Warehouse)
  }
}

export function mills(yard: Yard) {
  roters(yard)
  schou(yard)
  warehouse(yard)
  harbourOffice(yard)
}
