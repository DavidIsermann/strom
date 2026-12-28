import {
  type Builder,
  accent,
  blue,
  brick,
  clinker,
  dining,
  iron,
  lead,
  lime,
  oak,
  pane,
  pi,
  room,
  stone,
  tile,
} from './fabric'
import { arch, sash } from './openings'
import { paintSign } from './lettering'

const timber = 0x332a23
const linen = 0xe9e5d7
const dove = 0x658495
const green = 0x345248
const sill = stone(0xb7aa93)

export function inn(
  m: Builder,
  w: number,
  d: number,
  h: number,
  rise: number,
  wall: number,
  roof: number,
  bays: number,
  floors: number,
  shutters?: number,
  hip = 0,
) {
  const storey = h / floors
  m.box(0, -3, 0, w, h + 3, d, wall)
  m.roof(0, 0, w + 0.42, d + 0.49, h, rise, roof, hip, wall)
  m.detail(1, () => {
    m.box(0, -2.5, 0, w + 0.15, 3.04, d + 0.15, sill)
    m.box(0, h - 0.38, 0, w + 0.28, 0.19, d + 0.28, wall)
    m.box(w * 0.283, h + rise * 0.57, 0, 0.81, rise * 0.46 + 1.01, 0.92, clinker)
    m.box(w * 0.283, h + rise + 1, 0, 1.08, 0.24, 1.12, lead)
    for (let i = 0; i < 4; i++)
      m.at(0, 0, 0, (i * pi) / 2, () => {
        const front = i % 2 === 0
        const extent = front ? w : d,
          z = (front ? d : w) * 0.5
        const count = front ? bays : Math.max(1, Math.floor(d / 3.36))
        const step = extent / count
        const width = Math.min(step * 0.44, 1.24)
        for (let j = 0; j < count; j++) {
          const x = (j - (count - 1) / 2) * step
          for (let l = 0; l < floors; l++) {
            if (l === 0 && j === Math.floor(count / 2) && i === 0) {
              m.panel(x, -0.1, z + 0.087, 1.81, storey * 0.82, sill)
              m.panel(x, 0, z + 0.1, 1.44, storey * 0.74, green)
              m.panel(x, storey * 0.56, z + 0.118, 1.29, 0.43, room)
              m.box(x, 0.01, z + 0.33, 1.87, 0.22, 0.85, sill)
              continue
            }
            // Adjoining bays share a room. Keep most upper floors dark.
            const bay = (j + i + floors + Math.round(w)) % count
            const occupied = l === 0 ? bay < Math.ceil(count / 2) : (bay + 3 * l + bays + i) % 7 < 2
            sash(
              m,
              x,
              l * storey + storey * 0.25,
              z + 0.012,
              width,
              Math.min(1.93, storey * 0.57),
              linen,
              step > width * 2 + 0.24 ? shutters : undefined,
              occupied ? (l === 0 ? dining : room) : pane,
            )
          }
        }
        if (!front && !hip) {
          sash(m, 0, h + 0.47, z + 0.24, 0.86, Math.min(1.41, rise * 0.42))
        }
        if (front)
          m.detail(2, () => {
            for (const s of [-1, 1])
              m.box(s * (w / 2 - 0.16), -0.41, z + 0.079, 0.094, h + 0.39, 0.119, lead)
            if (rise > 3.1 && d > 6.5 && w > 7.5) {
              const n = Math.max(1, Math.floor((w - 2 * hip) / 3.7))
              for (let k = 0; k < n; k++) {
                const cx = (k - (n - 1) / 2) * 3.49
                m.box(cx, h + 0.64, z * 0.63, 1.49, 1.47, 1.86, lead)
                m.roof(cx, z * 0.63, 1.7, 2.1, h + 2.07, 0.52, blue, 0.51)
                sash(m, cx, h + 0.91, z * 0.63 + 0.94, 0.85, 0.89)
              }
            }
          })
      })
  })
}

function frame(m: Builder, length: number, z: number, studs: number) {
  const half = length * 0.5
  for (const [h, t] of [
    [3.71, 0.24],
    [4.92, 0.17],
    [6.62, 0.16],
    [7.54, 0.22],
  ])
    m.box(0, h, z, length, t, 0.16, timber)
  for (let i = 0; i <= studs; i++) {
    const x = (i / studs - 0.5) * (length - 0.18)
    m.box(x, 3.79, z, 0.165, 3.9, 0.18, timber)
  }
  for (const s of [-1, 1])
    m.beam([s * (half - 0.13), 3.96, z + 0.04], [s * (half - 1.54), 7.52, z + 0.04], 0.125, timber, 0.18)
}

/** The former tow station. Its narrow west end is only a few metres from the rider. */
export function werth(m: Builder) {
  m.box(0, -3, 0, 18, 6.86, 10.36, brick(0xe4e0d6))
  m.box(0, 3.82, 0, 18, 3.96, 10.36, linen)
  m.roof(0, 0, 18.86, 11.27, 7.86, 4.76, tile, 4.97)
  m.box(0, 7.49, 0, 18.49, 0.28, 10.82, timber)
  for (let i = 0; i < 4; i++)
    m.at(0, 0, 0, (i * pi) / 2, () => {
      const long = i % 2 === 0
      const z = long ? 5.19 : 9.01
      const length = long ? 18.09 : 10.47
      m.detail(1, () => {
        frame(m, length, z, long ? 15 : 9)
        m.box(0, -1, z, length, 1.41, 0.2, stone(0x70685a))
        for (const x of long ? [-6, -2.4, 1.2, 4.8, 7.17] : [-2.35, 1.16]) {
          if (long && x === 4.8) {
            m.box(x, -0.35, z + 0.04, 1.45, 3.35, 0.17, 0x928576)
            m.box(x, -0.08, z + 0.1, 1.19, 2.77, 0.16, 0x486778)
            m.panel(x, 2.4, z + 0.191, 1.16, 0.33, room)
            for (let i = 0; i < 3; i++)
              m.box(x, -0.55 + i * 0.21, z + 1.1 - 0.39 * i, 1.94, 0.26, 0.45, sill)
          } else
            sash(
              m,
              x,
              1.08,
              z + 0.027,
              1.04,
              1.54,
              dove,
              dove,
              x === -2.4 || x === 1.2 || x === 1.16 ? room : pane,
            )
        }
        for (const x of long ? [-5.95, -2.39, 1.18, 4.75] : [-2.3, 1.15]) {
          sash(m, x, 5.08, z + 0.095, 0.98, 1.5, linen)
          // Shut the storm shutters on the north side.
          if (i === 2 || i === 1) m.box(x, 5.02, z + 0.16, 1.09, 1.65, 0.12, dove)
        }
        m.detail(2, () => {
          for (const s of [-1, 1]) {
            m.box(s * (length / 2 - 0.08), -0.7, z + 0.14, 0.12, 8.48, 0.13, lead)
            m.box(s * (length / 2 - 0.08), -0.41, z + 0.14, 0.18, 1.34, 0.19, iron)
          }
          for (let j = 1; j <= 6; j++) {
            const x = (j / 7 - 0.5) * length
            m.box(x, 3.04, z + 0.066, 0.067, 0.51, 0.094, iron)
            m.panel(x, 3.16, z + 0.13, 0.29, 0.062, iron)
          }
        })
      })
    })
}

function stepped(m: Builder, width: number, top: number, base: number, paint: number) {
  for (let i = 0; i < 5; i++) {
    const w = width * (1 - 0.18 * i),
      y = base + (i * (top - base)) / 5
    m.box(0, y, 0, w, (top - base) / 5 + 0.025, 0.35, paint)
    m.box(0, y + (top - base) / 5 - 0.07, 0, w + 0.15, 0.14, 0.49, 0x766c61)
  }
  for (const x of [-0.23, 0, 0.23]) sash(m, x * width, base + 0.43, 0.19, 0.91, 1.36)
  if (top - base > 4) sash(m, 0, base + 2.63, 0.19, 0.77, 1.16)
}

export function customs(m: Builder) {
  const brown = brick(0x84523e)
  m.box(0, -3, 0, 13.4, 13.73, 11.1, brown)
  for (const [x, w, h] of [
    [-4.6, 4.2, 4.1],
    [2.1, 9.2, 5.35],
  ]) {
    m.at(x, 0, 0, pi / 2, () => m.roof(0, 0, 11.13, w, 10.75, h, tile, 0, brown))
    m.at(x, 0, 5.66, 0, () => stepped(m, w, 10.82 + h, 10.39, brown))
  }
  m.detail(1, () => {
    for (let floor = 0; floor < 3; floor++) {
      for (const x of [-4.6, -1.1, 2.1, 5.3]) {
        if (!floor && x === -1.1) arch(m, x, 0, 5.62, 1.69, 2.98, 0.18, sill, timber)
        else
          sash(
            m,
            x,
            0.88 + floor * 3.48,
            5.57,
            1.32,
            1.9,
            lime,
            undefined,
            floor === 0 ? dining : floor === 1 && x < 0 ? room : pane,
          )
      }
    }
    for (const y of [6.99, 10.4]) m.box(0, y, 5.6, 13.66, 0.15, 0.41, 0x6a5548)
  })
}

export function stiftsplatz(m: Builder) {
  inn(m, 11.4, 12.1, 8.13, 5.52, linen, blue, 4, 2, green, 5.19)
  m.detail(1, () => {
    // Square projecting bay and pyramidal slate cap.
    m.box(5.24, -1, 5.55, 3.75, 9.64, 3.21, linen)
    m.round(5.24, 5.55, 8.64, 11.92, 2.84, 0, blue, 4, pi / 4)
    for (const y of [1.32, 5.42]) sash(m, 5.24, y, 7.17, 1.19, 1.88, linen, green, y < 2 ? room : pane)
  })
}

export function tables(m: Builder, n: number, spacing: number, shade: number) {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * spacing
    m.detail(1, () => {
      const lit = i % 2 === 0
      m.box(x, 0, 0, 0.085, 2.98, 0.085, oak)
      const canvas = lit ? accent(shade, 'canopy') : shade
      m.round(x, 0, 2.51, 3.26, 1.91, 0.094, canvas, 8)
      m.round(x, 0, 2.33, 2.52, 1.9, 1.91, canvas, 8)
      m.box(x, 0.78, 0, 2.22, 0.11, 0.86, lit ? accent(0x966546, 'table') : 0x966546)
      if (lit) {
        // Frosted collar below the umbrella hub.
        m.round(x, 0, 2.04, 2.23, 0.093, 0.132, accent(linen, 'lantern'), 6)
        m.round(x, 0, 2.23, 2.32, 0.154, 0.063, iron, 6)
      }
      for (const s of [-1, 1]) m.box(x, 0.43, s * 0.78, 2.12, 0.1, 0.36, oak)
    })
    m.detail(2, () => {
      for (let j = 0; j < 8; j++) {
        const a = (j * pi) / 4
        m.beam([x, 3.28, 0], [x + 1.91 * Math.cos(a), 2.52, 1.91 * Math.sin(a)], 0.035, lime)
      }
      for (const s of [-1, 1])
        for (const k of [-1, 1]) {
          m.box(x + s * 0.87, -0.09, k * 0.76, 0.083, 0.54, 0.11, iron)
          m.box(x + s * 0.8, -0.09, k * 0.29, 0.092, 0.89, 0.1, iron)
        }
    })
  }
}

export function jupp(m: Builder) {
  inn(m, 15.77, 10.48, 6.36, 4.73, brick(0xe9e3cf), blue, 5, 2, 0x716f64)
  m.detail(1, () => {
    m.box(0, 3.09, 5.31, 15.87, 0.18, 0.19, timber)
    m.box(0, 2.38, 5.56, 3.61, 0.71, 0.22, linen)
    m.at(0, 2.51, 5.687, 0, () => paintSign(m, 'BRAND’S JUPP', 3.24, 0.39, timber))
    for (let i = -2; i <= 2; i++) {
      const x = i * 3.16
      m.box(x - 1.49, 3.21, 5.32, 0.16, 3.15, 0.12, timber)
      m.box(x - 0.04, 0.64, 5.55, 1.63, 0.24, 0.31, 0x82452e)
      for (const s of [-1, 1]) m.box(x + s * 0.46, 0.89, 5.54, 0.37, 0.17, 0.27, 0xaf352e)
    }
    m.box(0, -2, 8.53, 16, 2, 6.58, stone(0xa89880))
    m.at(0, 0.01, 8.44, 0, () => tables(m, 3, 4.64, green))
  })
}

export function entrance(m: Builder) {
  m.detail(1, () => {
    for (const s of [-1, 1]) {
      m.box(s * 1.67, -1, 0, 0.104, 4.87, 0.111, green)
      m.box(s * 1.67, 3.93, 0, 0.147, 0.147, 0.147, iron)
      m.box(s * 2.35, 0.96, 0, 1.36, 0.1, 0.11, green)
      for (let j = 0; j < 7; j++) m.box(s * (1.73 + 0.21 * j), -0.72, 0, 0.052, 1.88, 0.054, green)
    }
    m.box(0, 2.94, 0, 4.42, 0.85, 0.18, green)
    m.box(0, 2.98, 0.02, 4.35, 0.76, 0.17, accent(linen, 'canopy'))
    m.at(0, 3.14, 0.11, 0, () => paintSign(m, 'GARTENWIRTSCHAFT', 3.94, 0.41, green))
  })
}

export function garden(m: Builder) {
  inn(m, 10.49, 9.98, 3.65, 3.15, brick(0xdbd1b9), blue, 3, 1, green)
  // Low wooden kiosk and open-sided shelter at the foot of the dyke.
  m.box(-1.1, -2, 8.58, 7.42, 5.46, 7.18, oak)
  m.box(2.87, 3.45, 9.31, 16.3, 0.24, 8.81, iron)
  m.panel(-1.1, 1.21, 12.19, 5.8, 1.64, 0x302822)
  m.box(-1.1, 1.16, 12.41, 6.2, 0.11, 0.61, accent(oak, 'table'))
  m.detail(1, () => {
    for (const x of [3, 6.76, 10.59]) m.box(x, -1, 13.31, 0.16, 4.46, 0.16, timber)
    for (const [z, y] of [
      [16.21, 0.93],
      [21.47, 1.63],
    ]) {
      m.box(0, -2.61, z, 23.71, 2.61 + y, 5.29, stone(0xb8a991))
      m.at(0, y, z, 0, () => tables(m, 5, 4.52, green))
    }
    for (let i = 0; i < 5; i++)
      m.box(0, 0.16 * i + 0.02, 12.41 + i * 0.31, 3.14, 0.28, 0.32, stone(0x8c8275))
  })
}

export function burghof(m: Builder) {
  inn(m, 10.86, 8.5, 7.14, 4.4, 0xe3d3b9, tile, 4, 2, green)
  m.at(0, 0, 10.34, pi / 2, () => inn(m, 12.6, 5.41, 3.61, 2.36, 0xe2d2b2, tile, 5, 1))
  m.box(0, 2.41, 16.91, 4.29, 0.82, 0.16, oak)
  m.at(0, 2.58, 17.004, 0, () => paintSign(m, 'BURGHOF', 3.59, 0.48, lime))
}

export function ferryInn(m: Builder) {
  inn(m, 19.86, 11.51, 6.88, 3.97, linen, tile, 6, 2, green, 3.65)
  m.box(0, -3, 11.84, 20.54, 3.15, 12.56, stone(0xa08c74))
  for (const z of [9.18, 14.18]) m.at(0, 0.17, z, 0, () => tables(m, 4, 4.6, 0xe2d7b6))
}

/** The poet Herbert Eulenberg's Haus Freiheit, Burgallee 4. The river-facing
 * pavilion has a broad bank of lower windows and one small attic lunette. */
export function freiheit(m: Builder) {
  const cream = 0xebe4d4
  m.box(0, -3, 0, 9.58, 10.8, 9.54, cream)
  m.roof(0, 0, 10.13, 10.06, 7.88, 3.98, blue, 4.91)
  m.box(-2.87, -3, -5.22, 10.63, 9.71, 7.91, cream)
  m.roof(-2.87, -5.22, 11.02, 8.48, 6.8, 2.52, tile, 4.1)
  m.box(-6.34, -3, 0.43, 3.1, 10.08, 4.82, cream)
  m.detail(1, () => {
    m.box(0, 7.57, 0, 9.97, 0.24, 9.89, linen)
    for (let i = -2; i <= 2; i++)
      sash(m, i * 1.63, 0.98, 4.8, 1.21, 2.42, linen, undefined, i < 1 ? room : pane)
    for (const s of [-1, 1]) {
      sash(m, s * 0.66, 5.13, 4.8, 1.17, 1.5, linen)
      m.at(0, 0, 0, (s * pi) / 2, () => {
        for (const y of [1.01, 5.09]) {
          for (const x of [-2.57, 0.14, 2.77]) sash(m, x, y, 4.82, 1.16, 1.73, linen)
        }
      })
    }
    m.box(-6.34, 7.08, 0.43, 3.36, 0.19, 5.08, lead)
    for (const y of [1.01, 4.31]) sash(m, -6.34, y, 2.88, 1.29, 1.81, linen)
    m.box(0, 8.32, 3.45, 2.35, 1.45, 1.63, blue)
    arch(m, 0, 8.57, 4.29, 1.59, 0.85, 0.13, linen, iron)
    m.box(0, 8.49, 4.3, 2.04, 0.1, 0.13, lead)
    m.roof(0, 3.45, 2.71, 1.87, 9.77, 0.54, blue, 1.26)
    m.box(-1.38, 9.08, -1.69, 0.61, 2.97, 0.61, clinker)
    // Two brick gate piers with lanterns and wrought-iron fans on the alley.
    m.at(-3.23, 0, -10.65, pi, () => {
      for (const s of [-1, 1]) {
        m.box(s * 2.08, -1, 0, 0.62, 3.81, 0.61, clinker)
        m.box(s * 2.08, 2.74, 0, 0.79, 0.19, 0.76, sill)
        m.round(s * 2.08, 0, 2.94, 3.62, 0.21, 0.33, accent(linen, 'lantern'), 4, pi / 4)
        m.round(s * 2.08, 0, 3.62, 3.91, 0.43, 0, iron, 4, pi / 4)
      }
      for (const h of [0.16, 0.76, 1.53, 2.47]) m.box(0, h, 0, 3.69, 0.052, 0.059, iron)
      m.detail(2, () => {
        arch(m, 0, 2.04, 0, 3.49, 1.91, 0.074, iron, undefined, 16)
        for (let i = -9; i <= 9; i++) {
          const x = i * 0.19
          m.box(x, 0.13, 0, 0.041, 2.09 + Math.sqrt(3.1 - x * x), 0.045, iron)
        }
      })
    })
  })
}
