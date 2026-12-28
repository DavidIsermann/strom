import { amber, red as beaconRed, white as neutral } from '../riverlife/beacons'
import { type Frame, type Yard, type Vec, white } from './geometry'
import { Tile } from './paint'

const ivory = 0xe6e5dc,
  blue = 0x245993,
  red = 0xc44422,
  steel = 0x536069,
  dark = 0x263039,
  yellow = 0xe49d2e
const paints = [0x336a8f, 0x964133, 0xac4c2b, 0x3c7265, 0xd7d3c7, 0xa84b3e, 0x34537a, 0xe38735, 0x7d8c91]

export function stack(f: Frame, x: number, z: number, tiers: number, seed: number) {
  f.lod(1)
  for (let i = 0; i < tiers; i++) {
    const c = paints[(seed + 5 * i) % paints.length]
    f.box(x, i * 2.6 + 1.26, z, 12.12, 2.58, 2.44, c, Tile.Container, Tile.Doors)
  }
}

function gantry(f: Frame, river: boolean) {
  // The waterfront crane has a long blue triangular lattice boom.
  // The shorter stacking crane over the lorry lanes has two plate girders.
  const lo = river ? -26 : -18,
    hi = river ? 33 : 18
  const head = river ? 21 : 18,
    from = river ? -71 : -31,
    to = river ? 53 : 37
  const track = river ? 3 : 6
  for (const z of [lo, hi]) {
    f.box(0, 1.3, z, 17, 1.6, 2.2, blue)
    f.box(0, head + 0.3, z, track * 2 + 2, 1.8, 2.4, ivory)
    for (const s of [-1, 1]) {
      f.beam([s * 6.8, 1.6, z], [s * track, head, z], 1.51, ivory)
      f.box(s * 6, 0.2, z, 5.3, 1.4, 1.86, dark)
    }
    f.beam([-6, 6, z], [6, 6, z], 0.41, ivory)
  }
  for (const s of [-1, 1]) {
    const x = track * s
    f.box(x, head, 0.5 * (from + to), 1.25, river ? 1.05 : 2.25, to - from, blue)
    if (river) {
      const high = head + 6
      f.box(x, high, 0.5 * (from + to), 0.68, 0.64, to - from, blue)
      for (let j = 0; j < 20; j++) {
        const a = from + (j * (to - from)) / 20,
          b = a + (to - from) / 20
        f.beam([x, j % 2 ? high : head, a], [x, j % 2 ? head : high, b], 0.31, blue)
      }
    }
  }
  // Red extremities above the river. Shielded white work lamps under the
  // beams at the rails, with a warmer pool below the moving trolley.
  f.lens(track, head + (river ? 6.47 : 1.25), from, beaconRed, 914, 1.35)
  f.lens(-track, head + (river ? 6.47 : 1.25), to, beaconRed, 914, 1.35)
  const position = river ? -51 : 10
  f.lod(1)
  for (const z of [from, 0, to]) f.box(0, head, z, track * 2 + 1, 1.1, 1.2, blue)
  f.box(0, head - 1, position, track * 2 + 2, 1.8, 5, ivory, Tile.Metal)
  f.box(-track - 1, head - 2.7, position, 2.5, 2.5, 3.8, ivory)
  f.box(-track - 1, head - 2.5, position, 2.6, 1.55, 3.9, white, Tile.Glass)
  f.box(0, head + 2, position, 6.4, 2.8, 4.6, 0xb6bcbc, Tile.Metal)
  for (const s of [-1, 1]) {
    for (const z of [lo, hi]) {
      const x = s * (track + 1.85)
      f.box(x, head + 0.02, z, 1.84, 0.17, 0.48, steel)
      f.box(x + s * 0.56, head - 0.22, z, 0.79, 0.38, 0.77, dark)
      f.lens(x + s * 0.56, head - 0.49, z, neutral, 660, 1.45, 22)
    }
    f.lens(s * (track + 0.81), head - 1.99, position + 2.42, amber, 580, 1.12, 16)
  }
  const lift = river ? 8 : 9.6
  f.box(0, lift, position, 12.2, 0.7, 2.36, red)
  for (const s of [-1, 1]) {
    f.box(s * 5.9, lift, position, 0.45, 1.3, 2.65, yellow)
    for (const k of [-1, 1])
      f.beam([s * 3.1, head - 1.6, position + k * 1.6], [s * 4.4, lift, position + k], 0.082, dark)
    const signX = s * (track + 0.81)
    f.box(s * (track + 0.69), head + 0.3, 0, 0.2, 3.35, 16.3, ivory)
    f.wall([signX, s * 7.9], [signX, -s * 7.9], head - 1.17, head + 1.81, white, Tile.Port)
    f.lod(2)
    for (const z of [lo, hi]) {
      f.box(s * 7, 1.1, z, 3.8, 0.85, 2.42, white, Tile.Stripes)
      for (const i of [4, 6, 8]) f.beam([s * i, 0.47, z - 1], [s * i, 0.47, z + 1], 0.58, dark, 8)
    }
    f.box(s * (track + 0.99), head + 1.1, (to + from) / 2, 1.2, 0.18, to - from, 0x919ba1)
    const outside = s * (track + 1.49)
    for (let i = 0; i < 9; i++) {
      const a = from + (i * (to - from)) / 9,
        b = a + (to - from) / 9
      f.wall(
        [outside, s > 0 ? b : a],
        [outside, s > 0 ? a : b],
        head + 1.18,
        head + 2.25,
        white,
        Tile.Guard,
      )
    }
    f.lod(1)
  }
  f.lod(2)
  for (let i = 0; i < 5; i++) {
    const x = i % 2 ? 4 : -4,
      y = 1.5 + ((head - 1.5) * i) / 5,
      z = hi + 1.71
    f.beam([x, y, z], [-x, y + (head - 1.5) / 5, z], 0.52, steel)
    f.beam([x, y + 0.86, z + 0.5], [-x, y + (head - 1.5) / 5 + 0.86, z + 0.5], 0.083, yellow)
    f.box(x, y, z, 1.8, 0.38, 1.8, steel)
  }
}

// Slewing crane with a counterweight, twin luffing stays and a suspended grab.
function dockCrane(f: Frame, body: number, reach: number, rise: number) {
  f.box(0, -1.32, 0, 10.7, 2.76, 12.2, 0xa69f94, Tile.Concrete)
  for (const x of [-4, 4]) {
    f.box(x, 0.65, 0, 1.7, 2, 11, steel)
    for (const z of [-4, 4]) f.beam([x, 1.35, z], [x * 0.52, 8.4, z * 0.48], 0.97, body)
  }
  f.box(0, 8.3, 0, 8.5, 1.3, 8.4, body)
  f.drum(0, 8.9, 0, 3.7, 1.65, dark)
  f.box(0, 12.4, 1.9, 6.6, 4.2, 11, body, Tile.Metal)
  f.box(0, 12.8, 6.3, 7.2, 4.55, 3.5, 0x76766d, Tile.Concrete)
  f.box(3.83, 13, -2, 2.4, 3.1, 3.2, ivory)
  f.box(3.83, 13.55, -2, 2.55, 1.55, 3.32, white, Tile.Glass)
  f.lens(0, rise + 12.48, -reach, beaconRed, 792, 0.82)
  f.lens(4.23, 11.38, -3.47, amber, 590, 0.94, 14)
  f.lens(-3.33, 10.48, 2, neutral, 590, 0.58, 15)
  const boom = (s: number, i: number): Vec => [
    s * (1.9 - i * 0.08),
    12 + (i * rise) / 12,
    -3 - (i * (reach - 3)) / 12,
  ]
  for (const s of [-1, 1]) {
    f.beam(boom(s, 0), boom(s, 12), 0.41, body)
    f.beam([s * 2.4, 13, 5], [s * 1.4, 25, 1], 0.36, body)
    f.beam([s * 2.4, 13, -2], [s * 1.4, 25, 1], 0.35, body)
    f.beam([s * 1.4, 25, 1], boom(s, 11), 0.116, dark)
    f.lod(1)
    f.beam([s * 0.7, rise + 12, -reach], [s * 0.54, 9, -reach], 0.094, dark)
    f.beam([s * 2.5, 14, 7], [s * 1.4, 25, 1], 0.105, dark)
    f.lod(0)
  }
  f.lod(1)
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1
    f.beam(boom(side, i), boom(-side, i + 1), 0.213, body)
  }
  f.beam(boom(-1, 12), boom(1, 12), 0.49, steel)
  f.box(0, 9, -reach, 2.2, 1.4, 1.1, yellow)
  for (const s of [-1, 1]) f.beam([s * 0.36, 8.5, -reach], [s * 1.5, 7, -reach], 0.45, dark)
  f.box(0, 6.75, -reach, 3.44, 1.18, 2, steel, Tile.Hopper)
}

function reachStacker(f: Frame) {
  f.lod(2).box(0, 1.34, 0, 7.6, 1.7, 3.25, yellow)
  f.box(-3, 2, 0, 2.45, 2, 3.44, 0xd78521, Tile.Grille)
  f.box(-0.5, 3.12, 0.8, 2.2, 2.3, 1.85, dark, Tile.Glass)
  f.box(-0.5, 4.38, 0.8, 2.48, 0.24, 2.09, ivory)
  f.beam([-2.9, 3, -0.55], [5.3, 6.9, -0.55], 0.65, steel)
  f.beam([1, 1.5, -0.55], [2.5, 5.5, -0.55], 0.29, yellow)
  f.box(5.3, 6.28, -0.55, 1.48, 1.5, 1.34, dark)
  f.box(5.3, 5.3, -0.55, 2.27, 0.65, 7, red)
  for (const x of [-2.5, 2.4]) f.beam([x, 0.92, -1.95], [x, 0.92, 1.95], 0.99, 0x22262a, 10)
}

export function terminal(yard: Yard) {
  gantry(yard.at(-7464, -12930, 0.5), true)
  gantry(yard.at(-7379, -12827, 0.485), false)
  const apron = yard.at(-7464, -12930, 0.5)
  for (const first of [-66, -37, 16, 45]) {
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 9; j++) {
        if ((j + first + i * 3) % 11 === 0) continue
        stack(
          apron,
          first + 12.44 * i,
          -18 + j * 3,
          1 + (Math.abs(first + i + j * 5) % 4),
          90 + first + 2 * i + 4 * j,
        )
      }
  }
  const landside = yard.at(-7379, -12827, 0.485)
  for (let i = 0; i < 5; i++) {
    stack(landside, -23, 10 + i * 2.74, 2 + (i % 2), 5 * i + 2)
    stack(landside, 18, -6 + i * 2.74, 1 + (i % 3), 3 * i + 4)
  }
  reachStacker(yard.at(-7421, -12831, -0.9))
  reachStacker(yard.at(-7507, -12925, 0.3))
  dockCrane(yard.at(-7637, -13043, 0.51, yard.ground(-7464, -12930)), 0x445882, 26, 20)
  dockCrane(yard.at(-7678, -12818, 0.89), 0x8b9b9d, 29, 12)
  dockCrane(yard.at(-7825, -13012, 0.925), 0x607a83, 25, 19)
  dockCrane(yard.at(-7115, -12280, 0.575), 0x677d76, 32, 14)
  dockCrane(yard.at(-6442, -12047, -2.61), 0x478084, 26, 12)
}
