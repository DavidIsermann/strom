import { offset, type Section, type XYZ } from '../../world/path'

/** Plan positions in metres east and south of 13.25° E, 52.49° N, read from the
 * TrueOrthophoto of summer 2025 and the LoD2 footprints. See README. */
export type Frame = Pick<Section, 'x' | 'y' | 'z' | 'dx' | 'dz'>

/** Finished level of the yard. The surveyed terrain is flat to ±8 cm here. */
export const datum = 30.72

const frame = (x: number, z: number, dx: number, dz: number): Frame => {
  const n = Math.hypot(dx, dz)
  return { x, z, y: datum, dx: dx / n, dz: dz / n }
}
/** Forward runs along the shop front to the north-west, right towards the street. */
export const shop = frame(725.64, -2019.06, -19.66, -11.3)
export const front = 22.68
/** Forward runs along the wash hall to the south, right towards the railway. */
export const wash = frame(739.85, -2028.74, 2.48, 11.08)
/** Faces of the price sign look along Heerstraße. It stands 0.8 m further from
 * the road than in the aerial photo, clear of the wider sidewalk of the app. */
export const sign = frame(680.9, -2046.1, 1, 0.005)
export const container = frame(686.1, -2036, 0.8669, 0.4983)

/** Roof edges in the frame of the shop. */
export const roof = { from: 1.05, to: 23.6, near: -0.45, far: 18.4, top: 5.5, eaves: 4.62 }
/** Three frames stand under the joints of the roof. */
export const bays = [4.6, 12, 19.2]

export const place = (f: Frame, forward: number, right: number, up = 0): XYZ =>
  offset({ ...f, distance: 0 }, right, up, forward)

/** Concrete surrounds with steel lids in the yard, centres and sizes from the
 * TrueOrthophoto. The first lies along the street, the others along the shop. */
export const covers: [
  x: number,
  z: number,
  width: number,
  depth: number,
  lids: number,
  askew: boolean,
][] = [
  [697.1, -2043.3, 2.2, 1.8, 1, false],
  [720.5, -2046.4, 1.6, 1.6, 1, true],
  [724.45, -2044.15, 3.1, 1.6, 2, true],
  [728.25, -2041.95, 3.1, 1.6, 2, true],
  [732.3, -2039.65, 1.6, 1.6, 1, true],
  [727.8, -2015.4, 1.6, 1.6, 1, true],
]
/** Small shafts and gullies, 0.6 m square. */
export const shafts: [x: number, z: number][] = [
  [684.6, -2045.8],
  [702.1, -2040.6],
  [707.6, -2046.6],
  [734.1, -2028.2],
  [731.1, -2026],
  [734.6, -2022.5],
]
/** Painted lines: entrance to the hydrogen plant, three parking bays at the
 * rear with their caps, and the guide line north-east of the roof. */
export const paint: [x: number, z: number][][] = [
  [
    [684.9, -2047],
    [692.1, -2038.3],
    [695.2, -2037],
  ],
  [
    [692.25, -2035],
    [690.25, -2031.5],
  ],
  [
    [694.75, -2033.5],
    [692.5, -2029.75],
  ],
  [
    [697.25, -2032.1],
    [695, -2028.25],
  ],
  [
    [691.8, -2035.25],
    [692.7, -2034.75],
  ],
  [
    [694.3, -2033.75],
    [695.2, -2033.25],
  ],
  [
    [696.8, -2032.35],
    [697.7, -2031.85],
  ],
  [
    [730.5, -2038.6],
    [737.2, -2035.3],
    [737.9, -2034.1],
  ],
]
/** Concrete under the roof, in the frame of the shop. It shows beside the roof
 * in the aerial photo. */
export const slab = { from: 0.4, to: 23, near: 0.4, far: 19.2 }

/** The front of the yard follows the outer kerb of the sidewalk in the app.
 * It covers the first metre of the surveyed yard, so only the strip of shrubs
 * is narrower than the real one. Station, inner edge right of the ride. */
export const kerb = 5
export const edge: [station: number, right: number][] = [
  [19336.4, 8.3],
  [19341.4, 8.2],
  [19342.1, kerb],
  [19351.2, kerb],
  [19352.2, 6.3],
  [19369, 6.3],
  [19374, 6.05],
  [19379, 6.3],
  [19398, 6.3],
  [19412, 5.95],
  [19416, 5.5],
  [19431, 5.55],
  [19433, 6.2],
  [19437.6, 6.2],
  [19438.4, kerb],
  [19448.2, kerb],
]
/** Rear edge of the asphalt, in front of the railway bank. */
export const rear: [station: number, x: number, z: number][] = [
  [19336.4, 677.4, -2045],
  [19341.4, 682.6, -2043.4],
  [19346, 685, -2032.4],
  [19352, 694, -2028.6],
  [19360, 701.2, -2022.6],
  [19385, 719.9, -2012.2],
  [19400, 728.4, -2008.1],
  [19420, 735.4, -2004.4],
  [19435, 740.6, -2001.2],
  [19448.2, 746.2, -2001.2],
]

/** Driveways cross the sidewalk here, both from the municipal road survey. */
export const drives = [
  [19342.1, 19351.2],
  [19438.4, 19448.2],
] as const

export function along(table: readonly (readonly number[])[], s: number, k: number) {
  let i = 1
  while (i < table.length - 1 && table[i][0] < s) i++
  const a = table[i - 1],
    b = table[i]
  const t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0])))
  return a[k] + (b[k] - a[k]) * t
}

/** Shrubs and young trees on the bank behind the yard, in plan. */
export const thicket: [x: number, z: number, height: number][] = [
  [679.4, -2036.2, 3.4],
  [681.8, -2032.8, 4.6],
  [685.8, -2029.4, 3.1],
  [690.2, -2026.6, 2.6],
  [694.4, -2024.2, 3.2],
  [698.6, -2020.6, 2.7],
  [702.6, -2018.4, 4.1],
  [707, -2015.6, 3.2],
  [712, -2012.8, 3.4],
  [716.4, -2010.2, 2.5],
  [720.6, -2007.6, 3.9],
  [725.4, -2005.2, 2.6],
  [730.2, -2002.8, 3.4],
  [735, -2000.4, 4.6],
  [739.4, -1997.8, 3.2],
  [744, -1996, 4.4],
]

/** Keep trunks, ferns and grasses out of the yard. */
export const clearings: { x: number; z: number; radius: number }[] = [
  [686, -2042, 7],
  [695, -2040, 9],
  [703, -2034, 9],
  [712, -2040, 11],
  [714, -2024, 13],
  [725, -2034, 12],
  [728, -2018, 11],
  [738, -2026, 9],
  [739, -2010, 9],
  [746, -2004, 5],
  [679, -2043, 5],
  [690, -2035, 6],
  [696, -2031, 7],
  [702, -2026, 6],
  [702, -2044, 7],
  [722, -2042, 6],
  [735, -2033, 6],
  [745, -2016, 6],
  [743, -2002, 5],
  [748, -2003, 6],
  [690, -2046, 5],
  [731, -2009, 5],
  [747, -2008, 5],
].map(([x, z, radius]) => ({ x, z, radius }))
