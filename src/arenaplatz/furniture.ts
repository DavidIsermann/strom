import type { BufferGeometry } from 'three'
import { Builder, type P } from '../kaiserswerth/fabric'
import type { Circuit } from '../world/course'
import { line, middle, seats, verge, way, type Ground, type XY } from './paths'
import type { Footprints } from './planting'
import { paint } from './material'

const steel = 0x657277,
  iron = 0x303a41,
  zinc = 0xbec5be,
  rubber = 0x202428
const finish = 0x1000000,
  reflector = 3 * finish + 0xf6ede1,
  red = 0xcd1425,
  lamp = finish + 0xffefd2
const legends = ['Arena', 'Sportpark', 'Messe', 'Lohauser Deich']
export function signs() {
  return paint(256, 256, (c) => {
    c.textBaseline = 'middle'
    for (const [i, text] of legends.entries()) {
      const y = i * 64
      c.fillStyle = i === 0 ? '#b9142c' : i === 3 ? '#19518a' : '#173e58'
      c.fillRect(0, y, 256, 64)
      c.fillStyle = c.strokeStyle = '#fff9e9'
      c.font = 'bold 41px Arial, sans-serif'
      c.fillText(text, 14, y + 34, i === 3 ? 229 : 169)
      if (i === 3) continue
      c.lineWidth = 7
      c.beginPath()
      c.moveTo(196, y + 32)
      c.lineTo(239, y + 32)
      c.moveTo(221, y + 14)
      c.lineTo(239, y + 32)
      c.lineTo(221, y + 50)
      c.stroke()
    }
  })
}

export function print(geometry: BufferGeometry) {
  const uv = geometry.getAttribute('uv'),
    kind = geometry.getAttribute('finish')
  for (let i = 0; i < kind.count; i++) {
    const slot = kind.getX(i) - 8
    if (slot < 0) continue
    for (let k = 0; k < 4; k++)
      uv.setXY(i + k, k === 0 || k === 3 ? 0.015 : 0.985, 1 - (slot + (k < 2 ? 0.94 : 0.06)) * 0.25)
    i += 3
  }
}

function fingerpost(b: Builder, labels: number[]) {
  b.round(0, 0, -0.21, 2.38, 0.053, 0.041, steel, 7)
  b.round(0, 0, 2.38, 2.42, 0.056, 0.046, zinc, 7)
  for (const [i, label] of labels.entries()) {
    const y = 1.94 - 0.406 * i
    b.box(0, y, 0, 1.56, 0.382, 0.078, zinc)
    b.panel(0, y + 0.013, 0.041, 1.528, 0.356, (8 + label) * finish + 0xffffff)
    b.detail(2, () => b.box(0, y + 0.108, -0.052, 0.16, 0.13, 0.064, iron))
  }
}

function bollard(b: Builder) {
  b.round(0, 0, -0.18, 0.88, 0.083, 0.073, iron, 7)
  b.round(0, 0, 0.68, 0.77, 0.077, 0.077, reflector, 7)
  b.round(0, 0, 0.88, 0.932, 0.073, 0.052, steel, 7)
  b.detail(2, () => b.round(0, 0, 0.033, 0.095, 0.123, 0.114, steel, 7))
}

function stop(b: Builder, w: number) {
  for (const side of [-1, 1]) {
    b.box(w * 0.49 * side, -0.23, 0, 0.19, 1.29, 0.21, steel)
    b.box(w * 0.49 * side, 0.93, 0, 0.22, 0.18, 0.24, red)
  }
  b.box(0, 0.78, 0, w, 0.156, 0.095, reflector)
  const n = Math.floor(w / 0.94)
  for (let i = 0; i < n; i++) b.box(w * ((i + 0.5) / n - 0.5), 0.775, 0, 0.42, 0.165, 0.099, red)
  b.detail(1, () => b.beam([-w * 0.47, 0.39, 0], [0.28, 0.8, 0], 0.052, steel))
}

// Commuter frame with a rear rack. Each tyre and its machined rim are annular
// strips rather than toruses. Only the near index carries spokes and luggage.
function bicycle(b: Builder, colour: number) {
  const chain: P = [-0.08, 0.316, 0],
    seat: P = [-0.2, 0.78, 0],
    headset: P = [0.368, 0.796, 0]
  for (const x of [-0.54, 0.54]) {
    const hub: P = [x, 0.344, 0]
    const rim = (angle: number, r: number, z = 0): P => [
      x + Math.sin(angle) * r,
      0.344 + Math.cos(angle) * r,
      z,
    ]
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10,
        t = a + Math.PI / 10
      b.face(rubber, rim(a, 0.344), rim(t, 0.344), rim(t, 0.302), rim(a, 0.302))
      b.face(
        rubber,
        rim(a, 0.342, -0.019),
        rim(t, 0.342, -0.019),
        rim(t, 0.342, 0.019),
        rim(a, 0.342, 0.019),
      )
      b.detail(2, () => {
        b.face(zinc, rim(a, 0.309), rim(t, 0.309), rim(t, 0.292), rim(a, 0.292))
        if (i % 2 === 0) b.face(steel, hub, rim(a, 0.3), rim(a + 0.022, 0.3))
        if (i === 6)
          b.face(0xffa126, rim(a, 0.18), rim(a, 0.26), rim(a + 0.17, 0.26), rim(a + 0.17, 0.18))
      })
    }
    b.beam(hub, x < 0 ? seat : headset, 0.034, colour)
    if (x < 0) b.beam(hub, chain, 0.028, iron)
  }
  b.beam(chain, headset, 0.054, colour)
  b.beam(seat, headset, 0.039, colour)
  b.beam(seat, chain, 0.04, colour)
  b.beam([-0.246, 0.923, 0], seat, 0.032, steel)
  b.box(-0.245, 0.89, 0, 0.224, 0.052, 0.118, rubber)
  b.beam(headset, [0.304, 1.016, 0], 0.04, iron)
  b.box(0.304, 1.005, 0, 0.035, 0.038, 0.563, iron)
  b.detail(2, () => {
    b.box(-0.541, 0.737, 0, 0.372, 0.03, 0.151, steel)
    b.box(-0.696, 0.707, 0, 0.065, 0.054, 0.1, red)
    b.box(-0.507, 0.443, -0.112, 0.274, 0.32, 0.151, 0x354752)
    b.beam([-0.08, 0.316, 0], [-0.18, 0.188, 0.052], 0.026, zinc)
    b.box(-0.18, 0.183, 0.118, 0.074, 0.022, 0.121, iron)
  })
}

function rack(b: Builder, i: number) {
  for (const x of [-0.39, 0.39]) b.box(x, -0.097, 0, 0.052, 0.833, 0.052, steel)
  b.box(0, 0.711, 0, 0.824, 0.055, 0.052, zinc)
  if (i >= 0)
    b.detail(1, () => b.at(0, 0, -0.18, 0.135, () => bicycle(b, [0xca2030, 0x357985, 0xe89c34][i])))
}

function seat(b: Builder) {
  for (const s of [-1, 1]) {
    b.box(0.86 * s, -0.12, 0, 0.25, 0.543, 0.55, 0x938a79)
    b.beam([0.82 * s, 0.3, -0.17], [0.82 * s, 0.83, -0.319], 0.054, iron)
  }
  for (let i = 0; i < 4; i++)
    b.box(0, 0.407, -0.18 + i * 0.134, 2.27, 0.065, 0.121, i % 2 ? 0xa1643b : 0x94502c)
  for (let i = 0; i < 2; i++)
    b.box(0, 0.561 + i * 0.143, -0.27 - i * 0.042, 2.27, 0.125, 0.061, 0xa35d30)
}

function fence(b: Builder, ground: Ground, points: XY[], height: number, step: number) {
  let last: P | undefined
  line(points, step, ([x, z]) => {
    const y = ground(x, z)
    const p: P = [x, y + height, z]
    // Two perpendicular flanges, with continuous rails rather than a
    // sub-pixel wire grid scintillating against the meadow in motion.
    const dark = 0x354941
    for (const [dx, dz] of [
      [0.055, 0],
      [0, 0.055],
    ])
      b.face(
        dark,
        [x - dx, y - 0.14, z - dz],
        [x + dx, y - 0.14, z + dz],
        [x + dx, p[1] + 0.06, z + dz],
        [x - dx, p[1] + 0.06, z - dz],
      )
    if (last) {
      const [u, h, v] = last
      for (const drop of [0, height * 0.59])
        b.face(
          dark,
          [u, h - drop - 0.069, v],
          [x, p[1] - drop - 0.069, z],
          [x, p[1] - drop, z],
          [u, h - drop, v],
        )
    }
    last = p
  })
}

export function furniture(course: Circuit, ground: Ground, shade: Footprints) {
  const close = new Builder(),
    park = new Builder(),
    fields = new Builder()
  const at = (s: number, d: number) => verge(course, s, d)
  const yaw = (s: number) => {
    const p = course.at(s)
    return Math.atan2(p.dz, p.dx)
  }
  function put(b: Builder, [x, z]: XY, angle: number, draw: (b: Builder) => void, h = 0) {
    b.at(x, ground(x, z) + h, z, angle, () => draw(b))
    if (draw === seat) shade.add([x, z], angle, 1.67, 0.67, 0.58, h + 0.03)
    else if (draw === bollard) shade.add([x, z], angle, 0.32, 0.32, 0.6, 0.088)
    else if (b === close) shade.add([x, z], angle, 0.99, 0.43, 0.39, h + 0.049)
  }

  for (const p of way('949216990')) put(close, p, 0, bollard)
  line(way('1291034128'), 3.7, (p) => put(close, p, 0, bollard))
  for (const [s, d] of [
    [1780, 7.2],
    [1784, 9.3],
    [1819.5, 6.42],
    [1824.6, 7.47],
    [1901.7, 7.45],
    [1906.5, 7.46],
    [1974, 7.94],
    [1979, 6.73],
  ])
    put(close, at(s, d), 0, bollard)
  put(close, way('1884971286')[0], yaw(1824) + Math.PI / 2, (b) => stop(b, 4.14))
  put(close, way('5853619295')[0], yaw(1986) + Math.PI / 2, (b) => stop(b, 4.08))
  put(park, way('4417693693')[0], 0.61, (b) => stop(b, 3.8))
  put(fields, way('4417693828')[0], -0.38, (b) => stop(b, 3.96))
  put(fields, way('9099257043')[0], yaw(2177), (b) => stop(b, 3.4))
  put(close, way('12104031819')[0], yaw(1806) + 2.22, (b) => fingerpost(b, [0, 1, 2]))
  put(close, way('12134496805')[0], yaw(1993) + 2.04, (b) => fingerpost(b, [3]))
  put(park, way('11969707240')[0], 0.27, (b) => fingerpost(b, [0, 2]))
  put(park, way('11969707243')[0], 0.74, (b) => fingerpost(b, [0, 1]))
  // Temporary directions and railings face the walking route back to the
  // signed access at 1806 m. Leave the vehicular crossing at 1903 m clear.
  put(close, at(1895, 8.85), yaw(1895) + 2.52, (b) => fingerpost(b, [0, 1]))
  for (const [s, d] of [
    [1841, 11.65],
    [1866, 10.94],
    [1921, 9.85],
    [1958, 9.07],
  ])
    put(close, at(s, d), yaw(s) - 0.035, (b) => stop(b, 2.86), 0.045)
  for (const [s, d] of seats) put(close, at(s, d), yaw(s) + Math.PI, seat, 0.063)
  // Segmented wheel stops along the walking edge. Keep openings for seats,
  // supporters, cycle racks and the junction at the end of each run.
  for (const [start, count, d, slope] of [
    [1833.42, 18, 8.57, -0.03],
    [1920, 19, 6.62, -0.017],
  ]) {
    for (let i = 0; i < count; i++) {
      const s = start + i * 2.64
      if (seats.some(([bench]) => Math.abs(s - bench) < 2.4)) continue
      const [x, z] = at(s, d + (s - start) * slope)
      close.at(x, ground(x, z), z, yaw(s) + slope, () => {
        close.detail(1, () => close.box(0, 0.01, 0, 1.56, 0.158, 0.17, 0xaaa79c))
      })
    }
  }
  const bay = way('1512991809')
  for (let i = 0; i < 4; i++) {
    const p = middle(middle(bay[0], bay[1], (i + 0.5) / 4), middle(bay[3], bay[2], (i + 0.5) / 4))
    put(close, p, yaw(1826) + 1.2, (b) => rack(b, [0, -1, 1, -1][i]), 0.059)
  }
  // Three extra hoops on hardstanding for the match.
  for (const [s, d, i] of [
    [1883.5, 9.46, 0],
    [1898.1, 9.2, 1],
    [1899.45, 9.62, 2],
  ])
    put(close, at(s, d), yaw(s) + (i === 0 ? 0.57 : -0.32), (b) => rack(b, i), 0.045)

  // Existing fairground poles stand on the dike. These five are the mapped
  // lights at the crossing and along the raised Beckbuschstraße approach.
  for (const id of ['7693010836', '3308330774', '3308330775', '3308330777', '3308330779'] as const) {
    put(park, way(id)[0], -0.68, (b) => {
      b.round(0, 0, -0.24, 6.08, 0.111, 0.066, steel, 6)
      b.box(0, 6.06, 0, 0.9, 0.16, 0.52, iron)
      b.box(0, 5.93, 0, 0.78, 0.146, 0.45, lamp)
      b.lamp(5.99)
    })
  }
  for (const id of ['1884971290', '1884971291'] as const) {
    const [x, z] = way(id)[0],
      sign = id === '1884971290' ? 1 : -1
    put(park, [x + sign * 3.35, z - sign * 1.89], -0.51, (b) => {
      b.box(0, -0.14, 0, 0.105, 3.28, 0.105, steel)
      b.box(0, 2.42, 0, 0.296, 0.86, 0.216, iron)
      for (let j = 0; j < 3; j++)
        b.panel(0, 2.49 + 0.257 * j, 0.113, 0.173, 0.176, j === 2 ? red : 0x29302c)
    })
  }
  fence(park, ground, way('444281490').slice(0, 5), 1.26, 5)
  fence(park, ground, way('444281496').slice(2, 24), 1.64, 6.5)
  const works = way('984097062')
  // Set the adjoining fence just inland of the mapped tree row.
  fence(
    park,
    ground,
    [at(2146, 14.6), at(2115, 14.85), at(2050, 16.3), at(2026, 17.4), ...works.slice(20, 24)],
    1.26,
    3.8,
  )
  fence(
    fields,
    ground,
    [works[6], at(2526, 18.3), at(2460, 17.9), at(2411, 16), at(2372, 15.2)],
    1.48,
    3.8,
  )
  fence(
    fields,
    ground,
    [
      at(2333, 10),
      at(2327, 9.7),
      at(2321, 8.52),
      at(2299, 7.44),
      at(2255, 9.55),
      at(2227, 11.27),
      at(2211, 10.36),
      at(2184, 12.7),
    ],
    1.4,
    4.35,
  )
  const [a, b, c, d] = way('875425416')
  const net = [middle(a, b), middle(c, d)]
  for (const end of net) put(park, end, 0, (b) => b.box(0, 0, 0, 0.146, 2.52, 0.146, red))
  const [[u, v], [x, z]] = net,
    y = ground(u, v) + 2.49,
    h = ground(x, z) + 2.49
  park.face(0xfff4df, [u, y, v], [x, h, z], [x, h - 0.114, z], [u, y - 0.114, v])
  for (const depth of [0.35, 0.58, 0.81, 1])
    park.face(
      iron,
      [u, y - depth, v],
      [x, h - depth, z],
      [x, h - depth - 0.038, z],
      [u, y - depth - 0.038, v],
    )
  // Low field stakes mark the nursery boundary below the sight window.
  const nursery = way('142744758')
  line([middle(nursery[5], nursery[6], 0.68), ...nursery.slice(6, 9)], 7.4, (p, angle) => {
    put(fields, p, angle, (b) => {
      b.box(0, -0.26, 0, 0.128, 1.45, 0.132, 0x71583c)
      b.box(0, 1.04, 0, 0.134, 0.09, 0.136, 0xddd2ad)
    })
  })
  return { close, park, fields }
}
