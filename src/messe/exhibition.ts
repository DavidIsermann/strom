import {
  azimuth,
  foyer,
  glass,
  lightStrip,
  membrane,
  panel,
  type Batch,
  type P,
  type Plan,
} from './geometry'
import { text } from './details'

const metal = 0xb5babe
const concrete = 0xbab4a7
const dark = 0x495058
const white = 0xe9e9e3
const bronze = 0x816e61

function canopy(b: Batch) {
  // The pointed end projects 148 m beyond the foyer. The underside is inset
  // from the folded edge. Two sets of beams make a triangular field of lozenges.
  const outline: Plan[] = [
    [109.2, 793.4],
    [201.8, 793.4],
    [201.8, 814],
    [115.9, 962.9],
    [109.2, 951.4],
  ]
  const vertex = (i: number, y: number): P => [outline[i][0], y, outline[i][1]]
  b.level = 0
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5
    b.wall(outline[i], outline[j], 18.4, 20.8, 0xcacdd0)
    if (i > 0 && j !== 0) {
      b.face(vertex(0, 20.8), vertex(i, 20.8), vertex(j, 20.8), null, 0xd4d7da)
      b.face(vertex(0, 18.48), vertex(i, 18.48), vertex(j, 18.48), null, 0x8992a1)
    }
  }
  const lattice = (i: number, j: number, y: number): P => [115.9 + 8.66 * i, y, 951 - 15 * (i + j)]
  for (let i = 0; i <= 8; i += 2)
    for (let j = 0; j <= 8 - i; j += 2) {
      b.beam(lattice(i, j, -1.7), lattice(i, j, 18.5), 0.69, metal)
    }
  b.level = 1
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 9 - i; j++) {
      const a = lattice(i, j, 18.06),
        d = lattice(i + 1, j, 18.06)
      const e = lattice(i, j + 1, 18.06)
      const m = lattice(i + 0.5, j + 0.5, 18.47)
      b.beam(a, d, 0.25, white, lightStrip)
      b.beam(a, e, 0.25, white, lightStrip)
      if (i + j === 8) continue
      const f = lattice(i + 1, j + 1, 18.06)
      b.face(a, d, m, null, 0xc6cbd2, membrane)
      b.face(d, f, m, null, 0xe3e7ed, membrane)
      b.face(f, e, m, null, 0xc0c6d1, membrane)
      b.face(e, a, m, null, 0xd6dce1, membrane)
    }
  }
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5
    b.beam(vertex(i, 18.49), vertex(j, 18.49), 0.31, white)
    b.beam(vertex(i, 20.78), vertex(j, 20.78), 0.18, metal)
  }
}

function congress(b: Batch) {
  // Bronze-clad hexagonal conference rooms along the Rhine.
  function hexagon(x: number, z: number, r: number, base: number, top: number) {
    const point = (i: number, radius: number, y: number): P => [
      x + radius * Math.cos((i * Math.PI) / 3),
      y,
      z + radius * Math.sin((i * Math.PI) / 3),
    ]
    const part = (i: number, lo: number, hi: number, s: number, color: number, kind = 0) => {
      b.face(point(i, s, lo), point(i + 1, s, lo), point(i + 1, s, hi), point(i, s, hi), color, kind)
    }
    for (let i = 0; i < 6; i++) {
      b.level = 0
      part(i, -2, base, r - 0.8, 0x3c474c, glass)
      part(i, base, base + 1.5, r, bronze)
      part(i, base + 1.5, top - 2, r - 0.07, 0x64534a, glass)
      part(i, top - 2, top, r, bronze)
      b.face(point(i, r, top), point(i + 1, r, top), [x, top, z], null, 0xaba8a1)
      b.level = 1
      b.beam(point(i, r + 0.12, -1), point(i, r + 0.12, top + 0.22), 0.55, 0x66544c)
      part(i, top - 0.23, top + 0.07, r + 0.12, metal)
      b.level = 2
      const first = point(i, r + 0.08, base),
        second = point(i + 1, r + 0.08, base)
      const count = Math.round(r / 2.5)
      for (let j = 1; j < count; j++) {
        const xx = first[0] + ((second[0] - first[0]) * j) / count,
          zz = first[2] + ((second[2] - first[2]) * j) / count
        b.beam([xx, base, zz], [xx, top + 0.02, zz], 0.16, 0x584a43)
      }
    }
  }
  b.level = 0
  b.box(28, 725, 102, 55, -2, 10.6, 0xb7afa4)
  b.box(28, 720, 94, 44, 10.6, 17.1, 0xaea694)
  b.box(31, 773, 76, 45, -2, 9.1, bronze)
  b.box(48, 818, 50, 45, -2, 9.2, 0x514b49, glass)
  b.box(96, 840, 40, 16, -2, 8.7, bronze)
  hexagon(-18, 727, 18.8, 4.6, 10.5)
  hexagon(5, 766, 22, 4.35, 13.8)
  hexagon(12, 790, 16.9, 4.28, 10)
  hexagon(48.7, 790.7, 22.4, 4.35, 14.8)
  hexagon(30, 839, 17.8, 4.2, 12.1)
  hexagon(68.3, 861.1, 17.8, 4.2, 12.2)
  hexagon(103.7, 842.6, 15, 4.15, 9.3)
  b.level = 1
  b.box(91.4, 777.2, 36, 5.7, 4.85, 9.8, 0x445661, glass)
  b.box(91.4, 777.2, 36, 6, 9.8, 10.18, metal)
  b.box(91.4, 777.2, 36, 6, 4.38, 4.88, metal)
  b.box(78.7, 838.5, 53, 6.4, 5.2, 6.1, white)
  for (const x of [57, 80, 101]) b.box(x, 840, 0.74, 0.74, -2, 5.2, concrete)
  b.box(-23.3, 722, 1, 39, 7.5, 9.7, 0x403937, glass)
  b.box(28, 720, 94.6, 44.5, 16.75, 17.5, white)
  // Freestanding wayfinding totem by the southern entrance.
  b.box(85, 883, 7.1, 1, -1.4, 5.75, 0x364554)
  text(b, (x, y) => [82.4 + x, 3.13 + y, 883.62], 'CCD', 5.2, 1.78, 0.26, white)
  b.box(85, 883.56, 6.4, 0.15, 2.38, 2.64, 0xd0422f)
}

export function south(b: Batch) {
  b.level = 0
  // Hall 1 and its two-storey glass foyer.
  b.box(155.5, 704, 92.9, 178.3, -2, 19.5, 0xc1c4c6, panel)
  b.box(155, 803.8, 82.2, 21.5, -2, 18.3, 0x456071, foyer)
  canopy(b)
  b.level = 1
  for (let i = 0; i < 5; i++) {
    b.box(106.2, 643 + i * 30, 6.4, 21.2, -2, 12.1, metal, panel)
    b.box(102.9, 643 + i * 30, 0.25, 9.5, -1, 6.4, dark, panel)
  }
  for (let i = 0; i < 11; i++) b.box(155.5, 621 + i * 14.8, 75, 1.9, 19.5, 20.6, metal)
  b.box(155, 814.9, 83.5, 1.3, 5.2, 5.7, metal)
  b.box(155, 815.4, 39, 1.4, 7.55, 11.8, 0x4d4641)
  text(b, (x, y) => [140 + x, 8.2 + y, 816.32], 'MESSE', 30, 3, 0.48, white)
  b.level = 2
  for (let i = 0; i <= 16; i++) b.box(114.1 + 5.1 * i, 814.62, 0.21, 0.45, -1, 18.4, metal)
  for (let i = 0; i < 6; i++) {
    b.box(122 + i * 13, 815.1, 5.1, 1.3, -1, 3.8, 0x253442, glass)
    b.box(122 + i * 13, 815.8, 5.1, 0.3, 3.5, 3.87, white)
  }
  congress(b)
}

function facade6(b: Batch) {
  const x = -21,
    z = 352.2
  b.level = 0
  b.box(x, z, 159, 159, -2, 6.1, concrete)
  b.box(x, z, 160.8, 160.8, 6.1, 18.85, 0x244962, glass)
  b.box(x, z, 161, 161, 18.85, 19.7, metal)
  b.box(x, z, 90, 90, 19.7, 30.05, 0x405463, panel)
  b.box(x, z, 91, 91, 30, 30.4, metal)
  for (let k = 0; k < 4; k++) {
    const p = azimuth((k * Math.PI) / 2, x, z)
    b.level = 1
    for (const s of [-1, 1]) {
      const u = s * 49
      b.beam(p(u, -0.6, 81.4), p(u, 27.5, 81.4), 0.61, metal)
      b.beam(p(u, 19.7, 45), p(u, 27.5, 81.4), 0.4, metal)
      b.beam(p(u, 27.5, 45), p(u, 27.5, 81.4), 0.4, metal)
      text(b, (dx, y) => p(s * 52 - 1.6 + dx, 11.1 + y, 80.8), '6', 3.3, 4.8, 0.66, white)
    }
    for (let i = -45; i < 45; i += 9) {
      b.beam(p(i, 20, 45.4), p(i + 9, 29.3, 45.4), 0.33, metal)
      b.beam(p(i, 20, 45.4), p(i, 29.3, 45.4), 0.31, metal)
    }
    for (const y of [6.1, 12.4, 18.6]) b.beam(p(-80.4, y, 80.6), p(80.4, y, 80.6), 0.24, greyFrame)
    b.level = 2
    for (let i = -7; i <= 7; i++) {
      const u = i * 10
      b.beam(p(u, 5.8, 80.7), p(u, 19.6, 80.7), 0.32, greyFrame)
      if (i % 3 === 0) {
        b.face(
          p(u - 4.1, -0.5, 79.7),
          p(u + 4.1, -0.5, 79.7),
          p(u + 4.1, 5.8, 79.7),
          p(u - 4.1, 5.8, 79.7),
          0x526372,
          panel,
        )
      }
    }
  }
}

const greyFrame = 0x9ca5aa

function southGate(b: Batch) {
  // Tor 1, the checkpoint canopy and bus filling point on the dike side.
  b.level = 0
  b.box(-129.3, 513, 22.4, 22.5, -1.8, 7.53, 0x84919a)
  b.box(-129.3, 513, 22.9, 23, 7.49, 7.85, white)
  for (const z of [483, 452]) {
    const h = z === 483 ? 7.53 : 5.1
    const d = z === 483 ? 34 : 9
    b.box(-132, z, 16, d, h - 0.61, h, metal)
    b.level = 1
    for (const x of [-138, -126])
      for (const dir of [-1, 1]) {
        const zz = z + dir * (d / 2 - 2)
        b.box(x, zz, 0.52, 0.52, -1, h - 0.6, metal)
      }
  }
  b.level = 1
  for (const y of [1.32, 4.85]) b.box(-129.3, 513, 22.6, 22.65, y, y + 1.94, 0x39505c, glass)
  b.box(-132, 480, 3.8, 9, -1, 3.8, 0x3f515d, glass)
  b.box(-140.8, 516.9, 0.45, 4.3, 1.48, 7.74, 0xc74224)
  text(b, (x, y) => [-141.06, 2.9 + y, 515.8 + x], '1', 2, 3.4, 0.51, white)
  b.level = 2
  for (let i = 0; i < 8; i++) {
    const z = 468 + i * 4
    b.box(-141, z, 0.24, 0.24, -0.3, 1.57, 0xbe382e)
    b.box(-141, z, 0.26, 0.26, 1.15, 1.41, white)
  }
  for (const x of [-136, -127]) {
    b.box(x, 496, 1.16, 0.63, -0.5, 1.82, 0xd3653d)
    b.box(x, 496, 0.18, 0.18, 1.82, 6.38, white)
  }
}

export function rhineHalls(b: Batch) {
  facade6(b)
  southGate(b)
  b.level = 0
  // Hall 3, with vertical dark joints and the glazed horizontal band.
  b.box(19.3, 607.2, 119.7, 179.6, -2, 11.5, 0xb7ae89)
  b.box(19.3, 607.2, 120.4, 180, 4.5, 6.3, 0x4b4d51, glass)
  b.box(19.3, 607.2, 120.6, 180.2, 11.4, 11.85, metal)
  // Staggered warehouse wings in front of Hall 6.
  for (const [x, z] of [
    [-172, 358.7],
    [-154, 346.2],
  ]) {
    b.box(x, z, 18.3, 126, -2, 7.64, 0x818990, panel)
    b.box(x, z, 18.6, 126.3, 7.62, 8, metal)
  }
  b.level = 1
  for (let i = 0; i <= 12; i++) b.box(-41, 517.6 + i * 14.94, 0.7, 0.57, -0.8, 11.6, dark)
  for (let i = 0; i < 6; i++) {
    const z = 532 + i * 30
    b.box(-41.1, z, 0.45, 8, -0.4, 5.2, 0x56514a, panel)
    b.box(-41.8, z, 1.8, 9, 5.2, 5.5, metal)
  }
  text(b, (x, y) => [-41.5, 7 + y, 611 + x], '3', 2.4, 3.3, 0.5, white)
  b.box(-181.3, 358.7, 0.45, 125, 5.52, 6.88, 0x404752, glass)
  for (let i = 0; i < 10; i++) {
    const z = 303 + i * 12.3
    b.box(-181.4, z, 0.6, 6.2, -0.25, 4.1, 0x4a4b4e, panel)
    b.box(-182, z, 2.6, 7.32, 4.11, 4.42, metal)
  }
}
