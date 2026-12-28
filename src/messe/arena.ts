import {
  azimuth,
  concourse,
  foyer,
  glass,
  hotel,
  panel,
  roofSteel,
  screen,
  seats,
  type Batch,
  type P,
} from './geometry'
import { pennant, text } from './details'

const white = 0xe7e6df
const chord = 0xd7dbe0
const grey = 0xb5b9ba
const recess = 0x333c48
const cladding = 0xb7c4d5

// Surveyed in the stadium grid. +Z points towards the two hotel wings.
// The fixed roof rises slightly towards the 68 x 113 m opening.
function roof(b: Batch) {
  b.level = 0
  for (const s of [-1, 1]) {
    const p = azimuth(s < 0 ? Math.PI : 0)
    b.box(0, s * 118.95, 202, 6.6, 39.6, 40.65, grey)
    b.box(s * 97.7, 0, 6.6, 231.3, 39.6, 40.65, grey)
    b.face(p(-94.4, 40.5, 115.65), p(94.4, 40.5, 115.65), p(34, 43, 56.5), p(-34, 43, 56.5), 0xb5b5b4)
    b.face(p(94.4, 40.5, 115.65), p(94.4, 40.5, -115.65), p(34, 43, -56.5), p(34, 43, 56.5), 0xa4a8ae)
    b.box(0, s * 56.5, 68, 0.65, 39, 43, grey)
    // Open sliding leaves, with the dark inner faces of their deep edge beams.
    b.box(s * 52.7, 0, 37.4, 116.8, 43.2, 47.55, 0xb7b9be, panel)
    b.box(s * 33.9, 0, 0.25, 116.8, 43.4, 47.27, recess)
    b.level = 1
    for (let x = -84; x < 84; x += 12) {
      // Photovoltaic fields set into the north and south aprons.
      const y = 40.55 + Math.max(0, 84 - Math.abs(x + 6)) * 0.003
      b.face(
        p(x, y + 0.28, 108),
        p(x + 11.45, y + 0.28, 108),
        p(x + 11.45, y + 1.23, 86),
        p(x, y + 1.23, 86),
        0x44566a,
        panel,
      )
    }
    for (let z = -58; z < 58; z += 8) {
      const v = Math.min(58, z + 8)
      b.beam([s * 33.65, 43.25, z], [s * 33.65, 47.4, v], 0.23, chord)
      b.beam([s * 33.65, 43.25, z], [s * 33.65, 47.4, z], 0.21, chord)
    }
    b.level = 2
    // Standing seams on the two leaves and small vents along the outer gutter.
    for (let z = -54; z < 58; z += 6) b.beam([s * 34, 47.58, z], [s * 71.4, 47.58, z], 0.13, grey)
    for (let i = -3; i <= 3; i++) {
      b.box(i * 24, s * 117, 3.6, 1.65, 40.64, 41.16, 0x75797c)
      b.box(i * 24, s * 117, 3.8, 1.8, 41.16, 41.33, chord)
    }
    b.level = 0
  }

  for (const s of [-1, 1]) {
    const far = s * 63.4
    // Each transverse box truss carries a track. The ends slope down to the
    // supports. Read together these are the two long ridges over the mesh.
    const top = (u: number) => 52.15 - 0.023 * Math.abs(u) - 0.235 * Math.max(0, Math.abs(u) - 60)
    const foot = (u: number) => 42.6 - 0.021 * Math.abs(u)
    for (const j of [-1, 1]) {
      const z = far + j * 1.52
      for (const [x, v] of [
        [-90, -60],
        [-60, 0],
        [0, 60],
        [60, 90],
      ]) {
        b.beam([x, top(x), z], [v, top(v), z], 0.84, chord, roofSteel)
        b.beam([x, foot(x), z], [v, foot(v), z], 0.54, grey, roofSteel)
      }
      b.level = 1
      for (let x = -90; x < 90; x += 10) {
        const peak: P = [x + 5, top(x + 5), z]
        b.beam([x, foot(x), z], peak, 0.52, chord, roofSteel)
        b.beam(peak, [x + 10, foot(x + 10), z], 0.52, chord, roofSteel)
        if (j === 1) b.beam([x, foot(x), z], [x, foot(x), z - 3.04], 0.41, grey)
      }
      b.level = 0
    }
    for (const [x, v] of [
      [-90, -60],
      [-60, 0],
      [0, 60],
      [60, 90],
    ]) {
      b.face(
        [x, top(x), far - 1.6],
        [v, top(v), far - 1.6],
        [v, top(v), far + 1.6],
        [x, top(x), far + 1.6],
        recess,
      )
    }
    for (const x of [44.3, 62.2]) {
      b.beam([s * x, 52.4, -65], [s * x, 52.4, 65], 0.86, white, roofSteel)
      b.level = 1
      for (let j = 0; j < 12; j++) {
        const z = 10 * j - 60
        b.beam([s * x, 47.4, z], [s * x, 52.45, z + 5], 0.41, chord, roofSteel)
        b.beam([s * x, 52.45, z + 5], [s * x, 47.4, z + 10], 0.41, chord, roofSteel)
      }
      b.level = 2
      for (const z of [-62.5, 62.5]) {
        b.box(s * x, z, 3.8, 4, 50, 52.3, 0x69757d)
        b.box(s * x, z, 1.3, 1.7, 52.3, 53.35, grey)
        b.box(s * x, z, 0.5, 0.5, 53.35, 53.88, 0xb93937)
      }
      b.level = 0
    }
  }
}

function bowl(b: Batch) {
  // The rounded tribune corners are visible through the roof from above.
  b.level = 1
  b.box(0, 0, 84, 122, 1.1, 1.9, 0x47783e)
  const corners = (width: number, length: number, r: number, y: number) => {
    const points: P[] = []
    for (let i = 0; i < 4; i++) {
      const x = i === 0 || i === 3 ? width - r : -width + r
      const z = i < 2 ? length - r : -length + r
      for (let j = 0; j <= 4; j++) {
        const a = ((i + j / 4) * Math.PI) / 2
        points.push([x + r * Math.cos(a), y, z + r * Math.sin(a)])
      }
    }
    return points
  }
  const rings = [
    corners(40, 59, 8, 2.4),
    corners(62, 81, 20, 14.4),
    corners(63, 82, 21, 17.1),
    corners(86, 105, 38, 33.7),
    corners(86, 105, 38, 40.4),
  ]
  for (let j = 1; j < rings.length; j++) {
    const a = rings[j - 1],
      c = rings[j]
    for (let i = 0; i < a.length; i++) {
      const k = (i + 1) % a.length
      b.face(
        a[i],
        a[k],
        c[k],
        c[i],
        j === 2 ? 0xa5352c : j === 4 ? recess : 0xbbbec1,
        j % 2 === 1 ? seats : 0,
      )
    }
  }
  b.level = 2
  for (let i = -5; i < 5; i++) {
    if (i % 2 !== 0) b.box(0, (i + 0.5) * 10.5, 68, 10.5, 1.91, 1.93, 0x4e8043)
  }
  for (const s of [-1, 1]) {
    b.box(0, s * 52.5, 68, 0.18, 1.94, 1.96, white)
    b.box(s * 34, 0, 0.18, 105, 1.94, 1.96, white)
    b.box(0, s * 60, 16, 1, 29, 37, 0x252930)
  }
  b.box(0, 0, 68, 0.18, 1.94, 1.96, white)
}

function facade(b: Batch) {
  b.level = 0
  for (const s of [-1, 1]) {
    b.box(s * 89, 0, 17, 238, -3, 6.6, 0x777470)
    b.box(0, s * 110, 161, 18, -3, 6.6, 0x777470)
    b.box(s * 89, 0, 14, 235, 6.6, 9.55, recess, concourse)
    b.box(0, s * 110, 164, 15, 6.6, 9.55, recess, concourse)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const right = i % 2 === 0 ? 101 : 122.25
    const front = i % 2 === 0 ? 122.25 : 101
    const p = azimuth(a)
    const strip = (l: number, r: number, lo: number, hi: number, v: number, tint: number, kind = 0) =>
      b.face(p(l, lo, v), p(r, lo, v), p(r, hi, v), p(l, hi, v), tint, kind)
    // There is a two-storey cutout for the hotel on the south end.
    b.level = 0
    if (i === 0) {
      strip(-right, -30, 9, 39.7, front, cladding, screen)
      strip(30, right, 9, 39.7, front, cladding, screen)
      strip(-30, 30, 24, 39.7, front, cladding, screen)
      strip(-30, 30, 9, 24, front - 3, 0x394857, glass)
    } else strip(-right, right, 9, 39.7, front, cladding, screen)
    strip(-right, right, 8.85, 9.27, front + 0.04, grey)
    strip(-right, right, 39.18, 39.6, front + 0.08, 0x889399)
    strip(-right, right, 39.7, 40.75, front + 0.08, white)
    // Blue wraparound corner banners, with neutral lettering in place of sponsors.
    for (const end of [-1, 1]) {
      const start = end < 0 ? -right : right - 37.6
      strip(start, start + 37.6, 21.6, 37.1, front + 0.62, 0x154487)
      b.level = 1
      text(b, (x, y) => p(start + 4 + x, 24 + y, front + 1.03), 'ARENA', 29.6, 6, 0.94, 0xffd362)
      b.level = 2
      text(b, (x, y) => p(start + 4 + x, 31.7 + y, front + 1.03), 'DÜSSELDORF', 29.6, 2.85, 0.45, white)
      b.level = 0
    }
    b.level = 1
    // Walkway lip and the shadowed underside of the overhanging screen.
    b.face(
      p(-right, 8.9, front),
      p(right, 8.9, front),
      p(right, 8.9, front - 6),
      p(-right, 8.9, front - 6),
      0x474b53,
    )
    b.beam(p(-right, 40.92, front - 0.6), p(right, 40.92, front - 0.6), 0.24, chord)
    // Sloping grassed banks and concrete stairs rise to the concourse.
    const division = (right * 2) / (i % 2 === 0 ? 28 : 34)
    for (let j = 0; j <= Math.round((2 * right) / division); j++) {
      const u = j * division - right
      if (i === 0 && Math.abs(u) < 30) continue
      if (Math.abs(u) > right - 38) {
        b.beam(p(u, 9, front), p(u, 21.6, front), 0.28, 0xc3cbd3)
        b.beam(p(u, 37.1, front), p(u, 39.7, front), 0.28, 0xc3cbd3)
      } else b.beam(p(u, 9, front), p(u, 39.7, front), 0.28, 0xc3cbd3)
      if (j % 2 === 0) b.beam(p(u, 6, front - 4), p(u, 9.2, front - 4), 0.84, grey)
    }
    if (i === 0) continue
    // Dark portals recessed into the base at the ends of each bank.
    for (const s of [-1, 1]) {
      const u = s * (right - 9)
      strip(u - 6.5, u + 6.5, -1.5, 6.54, front - 2.85, 0xd4cdc1)
      strip(u - 5.3, u + 5.3, -1, 4.77, front - 2.71, 0x354352, foyer)
      strip(u - 5.3, u + 5.3, 4.8, 5.83, front - 2.68, 0xae2834)
      for (const dx of [-5.4, -1.8, 1.8, 5.4])
        b.beam(p(u + dx, -1, front - 2.6), p(u + dx, 4.8, front - 2.6), 0.28, white)
    }
    for (let j = -2; j < 2; j++) {
      const u = right * j * 0.42
      const v = u + right * 0.42
      b.face(
        p(u + 4, 0, front + 12),
        p(v - 4, 0, front + 12),
        p(v - 4, 6.6, front - 3),
        p(u + 4, 6.6, front - 3),
        0x697339,
      )
      b.face(
        p(u - 4, 0, front + 12),
        p(u + 4, 0, front + 12),
        p(u + 4, 6.6, front - 3),
        p(u - 4, 6.6, front - 3),
        0xc7c1af,
      )
      b.level = 2
      for (let step = 0; step < 22; step++) {
        const h = step * 0.3,
          z = front + 12 - (step * 15) / 22
        b.face(p(u - 4, h, z), p(u + 4, h, z), p(u + 4, h + 0.3, z), p(u - 4, h + 0.3, z), 0x928e84)
        const next = z - 15 / 22
        b.face(
          p(u - 4, h + 0.3, z),
          p(u + 4, h + 0.3, z),
          p(u + 4, h + 0.3, next),
          p(u - 4, h + 0.3, next),
          0xcac5ba,
        )
      }
      for (const offset of [-4, 0, 4]) {
        b.beam(p(u + offset, 1, front + 12), p(u + offset, 7.6, front - 3), 0.15, white)
        for (let k = 0; k <= 3; k++) {
          b.beam(
            p(u + offset, k * 2.2, front + 12 - k * 5),
            p(u + offset, k * 2.2 + 1, front + 12 - k * 5),
            0.13,
            grey,
          )
        }
      }
      b.level = 1
    }
  }
}

function forecourt(b: Batch) {
  b.level = 0
  // Elevated concourse, U-shaped hotel and the roof of the light rail station.
  b.box(0, 165, 73.4, 92, 5.3, 6.25, grey)
  b.box(-21, 241.5, 19.5, 61, 5.25, 6.18, grey)
  b.box(131, 179.75, 189, 57.5, 10.8, 11.65, 0xa9b5b9)
  for (const s of [-1, 1]) {
    b.box(s * 19.5, 152.6, 18, 65.6, 9.3, 23.1, 0xe5e4de, hotel)
    b.level = 1
    b.box(s * 19.5, 152.6, 18.3, 65.95, 9, 9.35, 0x7d848a)
    b.box(s * 19.5, 152.6, 18.3, 65.95, 23.1, 23.42, white)
    b.box(s * 19.5, 152.6, 15, 62, 23.42, 23.54, 0x686865)
    for (let i = 0; i < 6; i++) {
      const z = 127 + i * 11
      b.box(s * 19.5, z, 10, 5, 23.54, 24.51, grey)
      for (const x of [12, 26]) b.box(s * x, z, 1, 1, 6.25, 9, grey)
    }
    b.level = 0
  }
  b.level = 1
  for (let j = 0; j <= 10; j++) {
    const x = 36.8 + j * 18.85
    b.box(x, 179.75, 0.52, 57.5, 11.6, 11.98, 0x697781)
    for (const z of [153, 180, 206]) b.beam([x, -2, z], [x, 10.8, z], 0.56, grey)
  }
  for (let j = 0; j < 5; j++) b.box(131, 153 + j * 13.4, 188, 2.3, 11.67, 11.84, 0x638293)
  for (const x of [-32, 32, -21]) for (let z = 128; z <= 208; z += 20) b.box(x, z, 1, 1, -2, 5.3, grey)
  for (const z of [222, 259]) b.box(-21, z, 1.8, 2, -2, 5.25, grey)
  for (let j = 0; j < 8; j++) pennant(b, -124, -92 + 26 * j, 0.1, 10, 2.6, j % 2 === 0)
  for (let j = 0; j < 7; j++) pennant(b, -95 + 8 * j, 143, 0.1, 11, 2.8, j % 2 === 0)
  b.level = 2
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = s * (36 + j * 10.4)
      b.box(x, 120.4, 10.1, 3.8, 0.4, 5.75, 0x314254, glass)
      b.box(x, 121.5, 10.4, 4.4, 5.75, 6, grey)
      b.box(x, 123.6, 10.2, 0.25, 5.22, 5.8, j % 2 === 0 ? 0xb62335 : white)
    }
  }
}

export function arena(b: Batch) {
  facade(b)
  roof(b)
  bowl(b)
  forecourt(b)
}
