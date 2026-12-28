import { brick, type Builder, type P } from '../kaiserswerth/fabric'
import { plank, post } from './surfaces'

const steel = 0x46534e,
  zinc = 0x94a09f
const oak = plank(0x9b7147),
  dark = plank(0x684c34)

export function bench(m: Builder, metal: boolean) {
  const seat = metal ? 0x758380 : oak
  const support = metal ? steel : 0x353c39
  for (const x of [-0.69, 0.69]) {
    m.box(x, -0.2, 0, 0.19, 0.23, 0.49, 0x787468)
    m.beam([x, 0.02, 0.15], [x, 0.439, -0.03], 0.071, support, 0.066)
    m.beam([x, 0.03, -0.15], [x, 0.381, 0.15], 0.059, support)
    m.box(x, 0.365, 0, 0.075, 0.05, 0.465, support)
    m.beam([x, 0.32, -0.172], [x, 0.89, -0.308], 0.054, support)
    m.detail(2, () => {
      m.beam([x, 0.41, 0.13], [x, 0.65, 0.13], 0.036, support)
      m.beam([x, 0.65, 0.148], [x, 0.675, -0.25], 0.044, support)
      for (const z of [-0.15, 0.15]) m.box(x, 0.026, z, 0.119, 0.024, 0.1, zinc)
    })
  }
  // Real gaps between the slats. A sloping rear rail throws a separate shadow.
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * 0.098
    m.box(0, 0.411, z, 1.91, 0.044, 0.086, i === 2 && !metal ? dark : seat)
    m.detail(2, () => {
      for (const x of [-0.69, 0.69]) m.round(x, z, 0.455, 0.46, 0.009, 0.009, steel, 5)
    })
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.591 + i * 0.109,
      z = -0.19 - i * 0.027
    m.box(0, y, z, 1.91, 0.094, 0.047, i === 1 && !metal ? plank(0x885735) : seat)
    m.detail(2, () => {
      for (const x of [-0.69, 0.69]) m.box(x, y + 0.045, z + 0.025, 0.018, 0.018, 0.006, steel)
    })
  }
  m.detail(1, () => m.box(0, 0.262, -0.079, 1.36, 0.052, 0.04, support))
}

export function picnic(m: Builder) {
  for (const x of [-0.66, 0.66]) {
    for (const d of [-1, 1]) {
      m.beam([x, -0.15, d * 0.81], [x, 0.708, -d * 0.13], 0.096, dark, 0.124)
      m.box(x, -0.17, d * 0.669, 0.19, 0.21, 0.23, 0x837b6e)
    }
    m.box(x, 0.333, 0, 0.1, 0.08, 1.82, dark)
    m.box(x, 0.649, 0, 0.1, 0.074, 0.85, dark)
  }
  for (let i = -2; i <= 2; i++) m.box(0, 0.716, i * 0.162, 2.035, 0.051, 0.15, i === -1 ? dark : oak)
  for (const d of [-1, 1]) for (const o of [0.66, 0.817]) m.box(0, 0.41, d * o, 2.03, 0.053, 0.145, oak)
  m.detail(1, () => {
    for (const d of [-1, 1]) m.beam([0, 0.66, 0], [0.64 * d, 0.396, 0], 0.067, dark)
  })
}

export function basket(m: Builder) {
  m.round(0, -0.116, -0.16, 0.85, 0.037, 0.036, steel, 6)
  m.round(0, 0, 0.22, 0.71, 0.123, 0.155, 0x435948, 9)
  m.round(0, 0, 0.697, 0.737, 0.167, 0.167, 0x293734, 9)
  m.round(0, 0, 0.738, 0.742, 0.138, 0.138, 0x171915, 9)
  m.detail(1, () => {
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9
      m.beam(
        [0.126 * Math.cos(a), 0.24, 0.126 * Math.sin(a)],
        [0.154 * Math.cos(a), 0.695, 0.154 * Math.sin(a)],
        0.013,
        steel,
      )
    }
  })
}

export function cross(m: Builder) {
  for (const [w, y, h] of [
    [1, -0.28, 0.41],
    [0.76, 0.13, 0.14],
    [0.56, 0.27, 0.68],
    [0.73, 0.95, 0.1],
    [0.51, 1.05, 0.14],
  ]) {
    m.box(0, y, 0, w, h, w * 0.78, 0xb6ab95)
  }
  m.box(0, 1.18, 0, 0.165, 1.67, 0.164, 0x998e77)
  m.box(0, 2.28, 0, 1.04, 0.156, 0.168, 0xa59a84)
  m.detail(1, () => {
    m.panel(0, 0.406, 0.221, 0.374, 0.39, 0x464941)
    m.box(0, 1.66, 0.088, 0.037, 0.85, 0.018, 0x68512d)
    m.box(0, 2.16, 0.088, 0.357, 0.037, 0.018, 0x68512d)
    m.round(0.36, 0.23, 0.13, 0.28, 0.044, 0.048, 0x932720, 8)
    m.round(0.36, 0.23, 0.28, 0.3, 0.052, 0.042, 0xaf8340, 8)
  })
}

export function villageLight(m: Builder) {
  m.round(0, 0, -0.21, 1, 0.075, 0.072, 0x636e6d, 7)
  m.round(0, 0, 1, 4.55, 0.059, 0.044, zinc, 7)
  m.beam([0, 4.44, 0], [0, 4.65, 0.63], 0.059, zinc)
  m.box(0, 4.588, 0.79, 0.288, 0.097, 0.593, steel)
  m.box(0, 4.553, 0.805, 0.23, 0.037, 0.491, 0xebe6d3)
  m.detail(1, () => m.box(0, 0.34, 0.071, 0.061, 0.257, 0.012, steel))
}

/** A gate leaf between two hinge posts. Shift in height follows the actual
 * parcel boundary. It spans a space in the fence, never the wheel tracks. */
export function gate(m: Builder, w: number, rise: number, wood: boolean) {
  const rail = wood ? plank(0x91603b) : 0x86938e
  const upright = wood ? post(0x785034) : 0x54605a
  const bar = wood ? 0.071 : 0.043
  for (const [x, y] of [
    [0, 0],
    [w, rise],
  ]) {
    m.box(x, y - 0.23, 0, 0.17, 1.59, 0.17, post(0x624b38))
    m.box(x, y + 1.348, 0, 0.183, 0.034, 0.183, 0x535953)
    m.box(x === 0 ? 0.139 : x - 0.139, y + 0.174, 0, bar, 0.966, bar, upright)
  }
  for (let i = 0; i < (wood ? 4 : 5); i++) {
    const h = 0.192 + (0.916 * i) / (wood ? 3 : 4)
    m.beam([0.14, h, 0], [w - 0.14, h + rise, 0], bar, rail, wood ? 0.111 : bar)
  }
  m.beam([0.14, 0.229, 0.05], [w - 0.14, 1.081 + rise, 0.05], bar, rail, wood ? 0.105 : bar)
  if (!wood) m.beam([0.14, 1.081, -0.05], [w - 0.14, 0.229 + rise, -0.05], bar, rail)
  m.detail(1, () => {
    for (const y of [0.23, 1.056]) {
      m.box(0.126, y, 0.065, 0.211, 0.05, 0.051, steel)
      m.round(0.109, 0.084, y - 0.02, y + 0.087, 0.022, 0.022, zinc, 6)
    }
    m.box(w - 0.102, 0.995 + rise, 0.067, 0.196, 0.064, 0.043, steel)
    m.box(w - 0.258, 1.036 + rise, 0.067, 0.17, 0.026, 0.032, zinc)
    if (!wood)
      for (const d of [-1, 1])
        m.box(w * 0.5 + d * 0.213, 0.811 + rise * 0.5, 0.047, 0.14, 0.088, 0.016, 0xa32a18)
  })
}

export function gardenWall(m: Builder, w: number, rise: number, rail: boolean) {
  const clinker = brick(0x975947)
  const h = rail ? 0.41 : 0.84
  const n = Math.max(1, Math.ceil(w / 3.45))
  for (let i = 0; i <= n; i++) {
    const x = (i * w) / n,
      y = (i * rise) / n
    m.box(x, y - 0.32, 0, 0.312, 1.39, 0.312, clinker)
    m.box(x, y + 1.069, 0, 0.393, 0.07, 0.39, 0xc0b29e)
    if (i === n) break
    const l = w / n,
      b = y + rise / n
    m.beam([x, y + h / 2 - 0.17, 0], [x + l, b + h / 2 - 0.17, 0], 0.201, clinker, h + 0.34)
    m.beam([x, y + h, 0], [x + l, b + h, 0], 0.241, 0x928e7d, 0.059)
    if (rail) {
      for (const a of [0.52, 0.926]) m.beam([x, y + a, 0], [x + l, b + a, 0], 0.041, steel)
      m.detail(1, () => {
        const bars = Math.ceil(l / 0.17)
        for (let j = 1; j < bars; j++) {
          const v = j / bars
          const a = x + l * v,
            p = y + (rise / n) * v
          m.face(
            0x384849,
            [a - 0.014, p + 0.485, 0],
            [a + 0.014, p + 0.485, 0],
            [a + 0.014, p + 0.98, 0],
            [a - 0.014, p + 0.98, 0],
          )
        }
      })
    }
  }
  m.detail(1, () => {
    m.box(0.01, 0.65, 0.177, 0.254, 0.245, 0.096, 0x2d423f)
    m.box(0.01, 0.841, 0.227, 0.211, 0.026, 0.015, 0x131f1d)
    m.box(0.01, 0.751, 0.228, 0.088, 0.033, 0.01, 0xc9ccba)
  })
}

export function fishing(m: Builder) {
  // A folded umbrella, seat, bait box and a pair of rods resting in a pod.
  const olive = 0x535a3e
  for (const d of [-1, 1]) {
    const x = 0.265 * d
    m.beam([x, -0.105, -0.2], [x, 0.466, 0.2], 0.026, steel)
    m.beam([x, -0.105, 0.2], [x, 0.466, -0.2], 0.026, steel)
    m.beam([x, 0.45, -0.18], [x, 0.98, -0.28], 0.022, steel)
  }
  m.box(0, 0.44, 0, 0.554, 0.044, 0.398, olive)
  m.face(olive, [-0.27, 0.5, -0.196], [0.27, 0.5, -0.196], [0.27, 0.95, -0.274], [-0.27, 0.95, -0.274])
  m.round(-0.49, 0, -0.12, 2.02, 0.016, 0.016, zinc, 6)
  m.round(-0.49, 0, 0.81, 1.93, 0.105, 0.034, olive, 9)
  m.round(-0.49, 0, 1.26, 1.314, 0.083, 0.083, steel, 8)
  m.box(0.64, -0.069, -0.1, 0.413, 0.321, 0.322, 0x3e5550)
  m.box(0.64, 0.247, -0.1, 0.429, 0.073, 0.331, 0xc0b896)
  m.round(0.68, 0.4, -0.131, 0.22, 0.128, 0.16, 0x8e5030, 9)
  for (const d of [-1, 1]) {
    const a: P = [d * 0.23, 0.37, 0.45],
      b: P = [d * 0.61, 1.87, 4.52]
    m.beam(a, b, 0.021, 0x202c2b)
    m.beam([a[0], 0.37, 0.45], [d * 0.278, 0.554, 0.95], 0.044, 0x8a663f)
    m.round(d * 0.292, 1.1, 0.475, 0.594, 0.062, 0.062, zinc, 8)
    m.beam([d * 0.35, -0.84, 1.735], [d * 0.35, 0.87, 1.735], 0.022, steel)
    m.detail(2, () => {
      m.beam(b, [d * 0.63, 1.95, 4.73], 0.014, 0xce5e24)
      for (const t of [0.29, 0.55, 0.81]) {
        m.round(
          d * (0.23 + 0.38 * t),
          0.45 + 4.07 * t,
          0.35 + 1.5 * t,
          0.382 + 1.5 * t,
          0.024,
          0.024,
          zinc,
          5,
        )
      }
    })
  }
}
