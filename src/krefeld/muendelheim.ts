import { type Yard, white } from './geometry'
import { Tile } from './paint'

export const church = { x: -6019, z: -13904, radius: 14 }

// St. Dionysius. The western tower is visible head-on above the fields on
// the descent from the B288. Its spire is missing from the generalised roof.
export function muendelheim(yard: Yard) {
  const f = yard.at(church.x, church.z, -0.218)
  const stone = 0xcbb797,
    roof = 0x42484a,
    trim = 0xad9377
  f.box(-12.4, 10.6, 0, 7.4, 24.6, 7.6, stone, Tile.Concrete)
  for (const y of [6.8, 11.5, 15, 18.3, 22.95]) f.box(-12.4, y, 0, 7.8, 0.29, 8, trim)
  for (const s of [-1, 1]) {
    f.quad([-12.4 - 4 * s, 23, 4 * s], [-12.4 + 4 * s, 23, 4 * s], [-12.4, 29.3, 0], null, roof)
    f.quad([-12.4 + 4 * s, 23, 4 * s], [-12.4 + 4 * s, 23, -4 * s], [-12.4, 29.3, 0], null, roof)
  }
  f.box(2.4, 5.1, 0, 22.5, 14.4, 7.55, stone, Tile.Concrete)
  f.box(-1.5, 2.2, 0, 15, 9.3, 15.8, stone, Tile.Concrete)
  for (const s of [-1, 1]) {
    f.quad(
      [2 - 11.8 * s, 12.32, 4 * s],
      [2 + 11.8 * s, 12.32, 4 * s],
      [2 + 11.8 * s, 16.76, 0],
      [2 - 11.8 * s, 16.76, 0],
      roof,
    )
    f.quad(
      [-1.5 - 7.9 * s, 6.9, 8.2 * s],
      [-1.5 + 7.9 * s, 6.9, 8.2 * s],
      [-1.5 + 7.9 * s, 9.6, 3.6 * s],
      [-1.5 - 7.9 * s, 9.6, 3.6 * s],
      roof,
    )
  }
  f.quad([13.6, 12.22, 3.8], [13.6, 12.22, -3.8], [13.6, 16.7, 0], null, stone)
  f.drum(13, -1, 0, 3.56, 10.5, stone, 3.56, 12, Tile.Concrete)
  f.drum(13, 9.5, 0, 3.74, 2.94, roof, 0.12, 12)
  f.lod(1)
  f.beam([-12.4, 29, 0], [-12.4, 31.2, 0], 0.09, roof)
  f.beam([-12.4, 30.5, -0.51], [-12.4, 30.5, 0.51], 0.09, roof)
  f.wall([-16.13, -1.22], [-16.13, 1.22], 15.45, 17.89, white, Tile.Clock)
  for (const s of [-1, 1]) {
    f.wall([-12.4 - 1.22 * s, 3.84 * s], [-12.4 + 1.22 * s, 3.84 * s], 15.45, 17.89, white, Tile.Clock)
    for (const x of [-14.04, -10.76]) f.box(x, 20.56, 3.85 * s, 1.72, 2.48, 0.15, 0x494848, Tile.Grille)
    f.box(-16.15, 20.56, 1.7 * s, 0.15, 2.48, 1.72, 0x605450, Tile.Grille)
    f.box(-16.1, 11, 3.55 * s, 0.36, 23, 0.39, trim)
    for (let i = 0; i < 5; i++) {
      const x = -7.55 + 3 * i
      f.box(x, 10.78, 3.81 * s, 0.87, 1.91, 0.12, roof)
      f.box(x, 4.7, 7.92 * s, 1.01, 2.51, 0.13, roof)
      f.box(x + 1.5, 2.9, 7.92 * s, 0.24, 7.81, 0.32, trim)
    }
  }
}
