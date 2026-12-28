import {
  type Builder,
  type P,
  accent,
  blue,
  brick,
  iron,
  lead,
  lime,
  pane,
  pi,
  room,
  slate,
  stone,
  tile,
  tuff,
} from './fabric'
import { arch, sash } from './openings'

const ochre = stone(0xab9678)
const sand = stone(0xd0ba93)
const dress = stone(0xd5c4a6)
const shade = 0x695846

function cross(m: Builder, x: number, y: number) {
  m.box(x - 0.02, y, 0, 0.105, 1.92, 0.1, iron)
  m.box(x, y + 1.24, 0, 0.1, 0.1, 0.97, iron)
  m.box(x, y + 1.24, 0, 0.96, 0.1, 0.1, iron)
  m.round(x, 0, y + 0.34, y + 0.64, 0.18, 0.17, 0xc3994e, 8)
}

function light(
  m: Builder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  glazing = accent(pane, 'archGlass'),
) {
  arch(m, x, y, z, w + 0.32, h + 0.16, 0.17, shade, 0x443930)
  arch(m, x, y, z + 0.032, w, h, 0.14, dress, glazing)
  m.detail(2, () => {
    m.panel(x, y, z + 0.054, 0.065, h, iron)
    for (let i = 1; i <= 3; i++) m.panel(x, y + (h * i) / 4, z + 0.059, w, 0.065, iron)
    m.box(x, y - 0.13, z + 0.02, w + 0.63, 0.13, 0.22, dress)
  })
}

function quatrefoil(m: Builder, x: number, y: number, z: number) {
  function disk(cx: number, cy: number, d: number, r: number, paint: number) {
    const p = (i: number): P => [cx + Math.cos((i * pi) / 6) * r, cy + Math.sin((i * pi) / 6) * r, d]
    for (let i = 0; i < 12; i++) m.face(paint, [cx, cy, d], p(i), p(i + 1))
  }
  disk(x, y, z + 0.01, 1.1, shade)
  disk(x, y, z + 0.025, 1.01, dress)
  for (const s of [-1, 1]) {
    disk(x + s * 0.36, y, z + 0.039, 0.38, accent(iron, 'quatrefoil'))
    disk(x, y + s * 0.36, z + 0.039, 0.38, accent(iron, 'quatrefoil'))
  }
  m.detail(2, () => disk(x, y, z + 0.047, 0.31, accent(pane, 'quatrefoil')))
}

function gable(m: Builder, west: boolean) {
  m.box(0, 15.46, 0.035, 10.64, 0.21, 0.25, shade)
  m.detail(1, () => {
    for (const x of [-3.04, 0, 3.04]) light(m, x, 10.26, 0.056, 1.23, 3.62)
    arch(m, 0, 15.78, 0.22, 1.04, 2.77, 0.2, shade, ochre)
    for (const s of [-1, 1]) {
      m.box(4.98 * s, -0.6, 0.01, 0.34, 15.93, 0.36, ochre)
      m.beam([s * 5.45, 15.75, 0.2], [0, 21.94, 0.2], 0.17, lead)
    }
    if (west) {
      arch(m, 0, 0, 0.22, 3.05, 5.08, 0.32, shade, tuff)
      m.box(0, -0.1, 0.3, 2.39, 3.25, 0.25, 0x512d20)
      for (const s of [-1, 1]) {
        m.box(s * 1.48, -0.4, 0.36, 0.33, 3.87, 0.39, dress)
        m.box(s * 1.48, 3.42, 0.39, 0.61, 0.21, 0.44, ochre)
      }
      m.box(0, 3, 0.43, 3.11, 0.34, 0.25, dress)
      m.box(0, 0, 0.43, 0.042, 3.1, 0.043, iron)
      for (let i = 0; i < 3; i++) m.box(0, -0.52 + i * 0.167, 1.36 - i * 0.29, 4.32, 0.2, 0.79, ochre)
    }
  })
}

function aisle(m: Builder, side: number) {
  const d = 10.12
  m.box(12.3, -3, side * 7.42, 24.6, 9.42, 5.4, ochre)
  m.face(
    blue,
    [-0.14, 9.24, side * 4.86],
    [24.85, 9.24, side * 4.86],
    [24.85, 6.51, side * 10.47],
    [-0.14, 6.51, side * 10.47],
  )
  m.face(ochre, [0, 9.24, side * 4.86], [0, 6.25, side * 4.86], [0, 6.25, side * d])
  m.at(12.3, 0, 0, side > 0 ? 0 : pi, () => {
    m.box(0, 6.27, 10.31, 24.88, 0.27, 0.39, lead)
    m.box(0, -2, 10.07, 24.7, 2.56, 0.36, shade)
    m.detail(1, () => {
      for (let i = -3; i <= 3; i++)
        light(m, i * 3.35, 10.29, 5.19, 1.34, 3.35, accent(pane, 'clerestory'))
      for (let i = 0; i < 5; i++) quatrefoil(m, 4.51 * (i - 2), 4, 10.14)
      m.box(0, 15.08, 5.2, 24.74, 0.34, 0.35, tuff)
      m.detail(2, () => {
        for (let i = -15; i <= 15; i++)
          arch(m, i * 0.788, 14.48, 5.24, 0.58, 0.54, 0.11, dress, ochre, 6)
        for (let i = -2; i <= 2; i++) m.box(i * 4.51 - 2.23, -0.52, 10.16, 0.19, 6.79, 0.15, ochre)
      })
    })
  })
}

function apse(m: Builder, x: number, z: number, y: number, w: number, rise: number, paint: number) {
  const r = w / 2
  m.round(x, z, -2.5, y, r, r, paint, 12, pi / 12)
  m.round(x, z, y, y + rise, r + 0.3, 0, blue, 12, pi / 12)
  m.detail(1, () => {
    for (let i = -2; i <= 2; i++) {
      const a = (i * pi) / 6
      m.at(x + r * Math.cos(a) * 0.966, 0, z + r * Math.sin(a) * 0.966, a - pi / 2, () => {
        light(m, 0, y * 0.315, 0.04, w * 0.115, y * 0.54)
        m.box(w * 0.124, 0, 0, 0.19, y, 0.29, dress)
      })
    }
    m.round(x, z, y - 0.47, y - 0.24, r + 0.12, r + 0.12, shade, 12, pi / 12)
  })
}

/** West portal at local x=0, crossing at 31.7 m. No pre-war twin towers. */
export function basilica(m: Builder) {
  m.box(26.6, -4, 0, 53.2, 19.65, 10.32, tuff)
  m.roof(26.6, 0, 53.55, 10.98, 15.72, 6.11, blue, 0, ochre)
  m.at(0, 0, 0, pi / 2, () => gable(m, true))
  for (const s of [-1, 1]) {
    aisle(m, s)
    m.box(45, -2.5, s * 7.86, 14.41, 12.32, 6.2, sand)
    m.roof(45, s * 7.86, 14.98, 6.94, 9.86, 3.32, blue, 2.74)
    apse(m, 52.61, s * 8.15, 9.67, 5.62, 3.35, sand)
    m.at(45, 0, s * 10.96, s > 0 ? 0 : pi, () =>
      m.detail(1, () => {
        for (const x of [-4.7, 0, 4.7]) light(m, x, 4.22, 0.059, 1.41, 3.53)
      }),
    )
  }
  apse(m, 52.08, 0, 15.22, 10.87, 5.29, sand)
  m.at(31.7, 0, 0, pi / 2, () => {
    m.box(0, -2, 0, 28.5, 17.63, 11.86, tuff)
    m.roof(0, 0, 28.88, 12.47, 15.72, 6.2, blue, 0, ochre)
    for (const s of [-1, 1])
      m.at(14.25 * s, 0, 0, (-s * pi) / 2, () => {
        gable(m, false)
        m.detail(1, () => {
          for (const x of [-3, 0, 3]) quatrefoil(m, x, 6.51, 0.21)
          arch(m, 0, 0, 0.14, 2.68, 4.6, 0.39, shade, 0x513b2a)
        })
      })
  })
  // Open Romanesque arcades north of the nave.
  m.box(19.2, -1, -12.97, 13.85, 1.53, 5.79, ochre)
  m.box(19.2, 5.37, -12.97, 14, 0.62, 5.79, ochre)
  m.roof(19.2, -12.97, 14.41, 6.18, 6, 2.01, blue, 2.1)
  for (let i = 0; i < 7; i++) {
    const x = 12.65 + i * 2.18
    m.round(x, -15.58, 0.42, 4.48, 0.21, 0.19, shade, 8)
    m.detail(1, () => {
      m.box(x, 0.45, -15.58, 0.63, 0.47, 0.68, dress)
      m.box(x, 4.14, -15.58, 0.57, 0.4, 0.61, dress)
      if (i < 6) arch(m, x + 1.09, 4.14, -15.62, 1.75, 1.28, 0.31, tuff)
    })
  }
  // Slim octagonal slate fleche with alternating louvres.
  const x = 31.7
  m.round(x, 0, 20.43, 29.24, 1.62, 1.46, blue, 8, pi / 8)
  m.round(x, 0, 29.24, 32.62, 1.86, 0, blue, 8, pi / 8)
  m.detail(1, () => {
    for (let i = 0; i < 8; i++) {
      m.at(x, 0, 0, (i * pi) / 4, () => {
        m.panel(0, 22.58, 1.5, 0.57, 6, 0x202221)
        m.box(0.51, 21.21, 1.43, 0.077, 7.99, 0.09, lead)
      })
    }
    cross(m, x, 32.43)
    m.box(12.35, 21.7, 0, 25, 0.22, 0.21, lead)
  })
}

export function remigius(m: Builder) {
  m.box(10.47, -3, 0, 15.9, 11.86, 7.6, sand)
  m.roof(10.47, 0, 16.33, 8.12, 8.82, 3.95, blue, 0, dress)
  m.box(20, -2, 0, 5.71, 9.89, 6.83, sand)
  m.roof(20, 0, 6.15, 7.2, 7.96, 2.82, blue, 0, dress)
  apse(m, 22.06, 0, 6.18, 6.2, 2.5, sand)
  for (const s of [-1, 1]) {
    m.box(10.51, -3, s * 5.44, 15.95, 7.7, 3.43, sand)
    m.box(19.37, -2, s * 5, 4.91, 5.17, 3.6, sand)
    m.roof(19.37, s * 5, 5.11, 3.9, 3.24, 1.72, blue, 1.53)
    m.face(
      blue,
      [2.28, 4.7, s * 7.55],
      [18.6, 4.7, s * 7.55],
      [18.6, 6.51, s * 3.71],
      [2.28, 6.51, s * 3.71],
    )
    for (const x of [2.54, 18.48])
      m.face(sand, [x, 4.63, s * 7.19], [x, 4.63, s * 3.78], [x, 6.54, s * 3.78])
    m.at(10.48, 0, 0, s > 0 ? 0 : pi, () =>
      m.detail(1, () => {
        for (let i = -2; i <= 2; i++) {
          light(m, i * 2.76, 6.64, 3.83, 0.77, 1.77)
          light(m, i * 3.04, 2.45, 7.19, 0.66, 1.71)
        }
      }),
    )
  }
  m.box(2.78, -3, 0, 5.84, 20.84, 5.86, tuff)
  m.box(2.78, 17.52, 0, 6.22, 0.44, 6.22, dress)
  // The slate helm kicks out slightly over the eaves.
  m.round(2.78, 0, 17.96, 19.2, 4.62, 3.86, blue, 4, pi / 4)
  m.round(2.78, 0, 19.2, 28.49, 3.86, 0, blue, 4, pi / 4)
  m.detail(1, () => {
    // Plain shaft, panelled middle stage, then the low belfry. Only the two
    // upper stages rise above the village roofs on the Leinpfad. Keep 8 cm
    // between layers for the 24-bit depth buffer at 330 to 450 m.
    for (const y of [10.5, 14.62]) m.box(2.78, y, 0, 6.09, 0.2, 6.09, dress)
    for (let i = 0; i < 4; i++)
      m.at(2.78, 0, 0, (i * pi) / 2, () => {
        for (const x of [-2.72, -0.93, 0.93, 2.72]) m.box(x, 10.7, 2.96, 0.36, 3.92, 0.16, ochre)
        for (const x of [-2.72, 2.72]) m.box(x, 14.82, 2.96, 0.36, 2.7, 0.16, ochre)
        // Corbel tables below the string course and the eaves.
        for (const [y, n, step] of [
          [14.62, 9, 0.62],
          [17.52, 8, 0.64],
        ]) {
          m.panel(0, y - 0.2, 3.015, 5.1, 0.2, dress)
          for (let j = 0; j < n; j++) {
            const x = (j - (n - 1) / 2) * step
            const p = (t: number): P => [
              x - 0.2 * Math.cos(pi * t),
              y - 0.38 + 0.25 * Math.sin(pi * t),
              3.03,
            ]
            for (let k = 1; k < 3; k++) m.face(shade, p(0), p(k / 3), p((k + 1) / 3))
          }
        }
        for (const x of [-1, 1]) {
          arch(m, x, 14.92, 3.02, 1.4, 1.8, 0.15, dress, shade)
          for (const s of [-1, 1]) arch(m, x + s * 0.34, 14.98, 3.11, 0.5, 1.42, 0.08, sand, iron, 6)
          m.box(x, 14.98, 3.15, 0.13, 1.17, 0.14, dress)
        }
        m.panel(0, 8.8, 3.02, 0.17, 0.82, iron)
        if (i === 1) {
          light(m, 0, 5.72, 2.98, 0.94, 2.1)
          arch(m, 0, 0, 3.02, 1.74, 3.92, 0.3, dress, 0x3c332c)
        }
      })
    cross(m, 2.78, 28.15)
    m.box(9, -3, 10.8, 29, 4.05, 0.51, brick(0x86513e))
    m.box(9, 1, 10.8, 29, 0.17, 0.65, ochre)
  })
}

/** The mill's Rhine face has a protective layer of grey shingles. */
export function mill(m: Builder) {
  const red = brick(0x905e44)
  const n = 24
  m.round(0, 0, -6, 8.86, 5.2, 5.2, red, n)
  m.round(0, 0, 8.67, 9.04, 5.36, 5.36, iron, n)
  for (let i = 0; i < n; i++) {
    const a = (pi * (2 * i + 1)) / n
    const radius = 5.2 * Math.cos(pi / n)
    m.at(0, 0, 0, a - pi / 2, () => {
      m.face(
        i >= 6 && i <= 14 ? slate(0x787970) : red,
        [-0.68, 9.04, radius],
        [0.68, 9.04, radius],
        [0.525, 26.36, 3.96],
        [-0.525, 26.36, 3.96],
      )
      if (i % 4 === 0)
        m.detail(1, () => {
          for (const y of [2.55, 5.8, 9.75, 13.15, 21.63]) {
            const z = radius + 0.11 - Math.max(0, y - 9) * 0.069
            const w = y > 18 ? 0.61 : 1.04
            m.box(0, y - 0.14, z - 0.065, w + 0.31, 1.83, 0.23, ochre)
            m.panel(0, y, z + 0.08, w, 1.55, iron)
            m.panel(0, y + 0.08, z + 0.095, w - 0.14, 1.4, y === 13.15 || y === 5.8 ? room : pane)
          }
        })
    })
  }
  m.round(0, 0, 26.36, 26.74, 4.08, 4.08, lead, n)
  m.round(0, 0, 26.74, 27.28, 4.03, 0, blue, n)
  m.at(-8.66, -1.3, -1.13, 0.37, () => {
    m.box(0, -5, 0, 6.49, 11.15, 10.8, red)
    m.at(0, 0, 0, pi / 2, () => m.roof(0, 0, 11.04, 6.89, 6.26, 2.23, tile, 0, red))
  })
  m.at(-9.24, -3.18, 20.55, 0.37, () => {
    m.box(0, -3, 0, 18, 11.96, 10.23, red)
    m.roof(0, 0, 18.66, 10.77, 9, 4.05, tile, 3.77)
    for (const s of [-1, 1])
      m.at(0, 0, 0, s > 0 ? 0 : pi, () =>
        m.detail(1, () => {
          m.box(0, 6.71, 5.13, 18.21, 0.17, 0.15, dress)
          for (let i = -3; i <= 3; i++) {
            sash(m, i * 2.46, 3.57, 5.14, 1.03, 2.15, lime, undefined, i === 1 || i === 2 ? room : pane)
            sash(m, i * 2.46, 7.05, 5.14, 0.91, 1.21, lime)
          }
        }),
      )
  })
}
