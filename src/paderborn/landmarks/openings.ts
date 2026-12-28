import { type Builder, type P, accent, iron, lime, pane, pi } from '../../kaiserswerth/fabric'

/** Church glass stays dark from outside. The windows never glow like a living room. */
export const leaded = accent(pane, 'archGlass')
export const louvre = 0x3b332c

type Outline = [x: number, y: number][]

/** Two arcs struck from the opposite springing points, the usual High Gothic head. */
function pointed(w: number, h: number, n: number): Outline {
  const r = w,
    rise = w * Math.sin(pi / 3)
  const list: Outline = []
  for (let i = 0; i <= n; i++) {
    const a = pi - (i * pi) / 3 / n
    list.push([w / 2 + r * Math.cos(a), h - rise + r * Math.sin(a)])
  }
  for (let i = n - 1; i >= 0; i--) list.push([-list[i][0], list[i][1]])
  return list
}

function rounded(w: number, h: number, n: number): Outline {
  return Array.from({ length: 2 * n + 1 }, (_, i) => {
    const a = pi - (i * pi) / 2 / n
    return [(w / 2) * Math.cos(a), h - w / 2 + (w / 2) * Math.sin(a)]
  })
}

/** Filled head and shaft, in front of the wall by z. */
function fill(m: Builder, x: number, y: number, z: number, w: number, head: Outline, paint: number) {
  const spring = head[0][1]
  m.panel(x, y, z, w, spring, paint)
  const base: P = [x, y + spring, z]
  for (let i = 1; i < head.length; i++)
    m.face(paint, base, [x + head[i - 1][0], y + head[i - 1][1], z], [x + head[i][0], y + head[i][1], z])
}

export function lancet(
  m: Builder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  paint: number,
  round = false,
  n = 4,
) {
  fill(m, x, y, z, w, round ? rounded(w, h, n) : pointed(w, h, n), paint)
}

export function disc(m: Builder, x: number, y: number, z: number, r: number, paint: number, n = 12) {
  const p = (i: number): P => [x + r * Math.cos((2 * pi * i) / n), y + r * Math.sin((2 * pi * i) / n), z]
  for (let i = 0; i < n; i++) m.face(paint, [x, y, z], p(i), p(i + 1))
}

/** Round window with a stone ring and petals of glass around the hub. */
export function rose(
  m: Builder,
  x: number,
  y: number,
  z: number,
  r: number,
  trim: number,
  petals = 6,
  glass = leaded,
) {
  disc(m, x, y, z, r * 1.24, trim, 16)
  m.detail(1, () => {
    for (let i = 0; i < petals; i++) {
      const a = (2 * pi * i) / petals + pi / 2
      disc(m, x + r * 0.6 * Math.cos(a), y + r * 0.6 * Math.sin(a), z + 0.06, r * 0.32, glass, 8)
    }
    disc(m, x, y, z + 0.06, r * 0.24, glass, 8)
  })
}

/** Tracery window. The opening is drawn in every tier, bars and foils only near by. */
export function tracery(
  m: Builder,
  x: number,
  y: number,
  w: number,
  h: number,
  lights: number,
  trim: number,
  round = false,
) {
  lancet(m, x, y - 0.2, 0.06, w + 0.9, h + 0.65, trim, round, 5)
  lancet(m, x, y, 0.13, w, h, leaded, round, 5)
  m.detail(1, () => {
    const pitch = w / lights
    const head = round ? w / 2 : w * 0.866
    const spring = h - head
    for (let i = 1; i < lights; i++)
      m.box(x - w / 2 + i * pitch, y, 0.2, 0.16, spring + pitch * 0.5, 0.18, trim)
    m.box(x, y - 0.42, 0.24, w + 1.3, 0.3, 0.5, trim)
    // Small heads over the lights, then the foiled circles above them.
    for (let i = 0; i < lights; i++) {
      const cx = x - w / 2 + (i + 0.5) * pitch
      const r = pitch / 2
      for (const s of [-1, 1])
        m.beam([cx + s * r, y + spring + 0.1, 0.2], [cx, y + spring + pitch * 0.85, 0.2], 0.13, trim)
    }
    const foil = (cx: number, cy: number, r: number) => {
      disc(m, cx, cy, 0.18, r, trim, 12)
      disc(m, cx, cy, 0.23, r * 0.36, leaded, 8)
      m.detail(2, () => {
        for (let i = 0; i < 6; i++) {
          const a = (pi * i) / 3
          disc(m, cx + r * 0.58 * Math.cos(a), cy + r * 0.58 * Math.sin(a), 0.23, r * 0.25, leaded, 7)
        }
      })
    }
    const r = w * (lights > 2 ? 0.2 : 0.26)
    foil(x, y + h - r * (round ? 1.25 : 1.9), r)
    if (lights > 3) for (const s of [-1, 1]) foil(x + s * w * 0.25, y + spring + pitch * 1.05, w * 0.12)
    m.detail(2, () => {
      for (let k = 1; k * 1.1 < spring; k++) m.panel(x, y + k * 1.1, 0.17, w, 0.05, iron)
    })
  })
}

/** Paired bell openings with a little column, set in one shallow arch. */
export function twin(
  m: Builder,
  x: number,
  y: number,
  w: number,
  h: number,
  trim: number,
  dark = louvre,
  z = 0,
) {
  lancet(m, x, y - 0.08, z + 0.05, w + 0.34, h + 0.26, trim, true, 3)
  for (const s of [-1, 1]) lancet(m, x + s * w * 0.27, y, z + 0.11, w * 0.42, h * 0.92, dark, true, 3)
  m.detail(2, () => {
    m.round(x, z + 0.16, y + 0.15, y + h * 0.66, 0.08, 0.08, trim, 6)
    m.box(x, y - 0.2, z + 0.12, w + 0.5, 0.14, 0.3, trim)
  })
}

/** Plain round-headed window with a stone surround and leading. */
export function romanesque(
  m: Builder,
  x: number,
  y: number,
  w: number,
  h: number,
  trim: number,
  glass = leaded,
  z = 0,
) {
  lancet(m, x, y - 0.1, z + 0.05, w + 0.5, h + 0.35, trim, true, 4)
  lancet(m, x, y, z + 0.11, w, h, glass, true, 4)
  m.detail(2, () => {
    m.panel(x, y, z + 0.15, 0.06, h - 0.1, iron)
    for (let k = 1; k * 0.8 < h - w / 2; k++) m.panel(x, y + k * 0.8, z + 0.155, w, 0.045, iron)
    m.box(x, y - 0.22, z + 0.1, w + 0.7, 0.14, 0.26, trim)
  })
}

/** Rectangular town window: stone frame, glass, white bars. */
export function sashes(
  m: Builder,
  x: number,
  y: number,
  w: number,
  h: number,
  frame: number,
  glazing: number,
  bars = lime,
  z = 0,
) {
  m.panel(x, y - 0.14, z + 0.05, w + 0.36, h + 0.3, frame)
  m.panel(x, y, z + 0.1, w, h, glazing)
  m.detail(1, () => {
    m.panel(x, y, z + 0.14, 0.1, h, bars)
    m.panel(x, y + h * 0.62, z + 0.14, w, 0.09, bars)
    for (const s of [-1, 1]) m.panel(x + s * (w / 2 - 0.04), y, z + 0.14, 0.08, h, bars)
    for (const k of [0, h - 0.08]) m.panel(x, y + k, z + 0.14, w, 0.08, bars)
  })
  m.detail(2, () => {
    m.panel(x, y + h * 0.31, z + 0.145, w, 0.045, bars)
    m.box(x, y - 0.2, z + 0.12, w + 0.5, 0.13, 0.26, frame)
  })
}

/** Standing stone figure in a long robe, about h tall. The attribute is held by the caller. */
export function figure(m: Builder, y: number, h: number, paint: number) {
  const k = h / 1.9
  const body: [r: number, y: number][] = [
    [0.4, 0],
    [0.33, 0.35],
    [0.27, 0.95],
    [0.35, 1.32],
    [0.27, 1.5],
    [0.09, 1.56],
    [0.15, 1.66],
    [0.16, 1.78],
    [0.06, 1.92],
  ]
  for (let i = 1; i < body.length; i++)
    m.round(
      0,
      0,
      y + body[i - 1][1] * k,
      y + body[i][1] * k,
      body[i - 1][0] * k,
      body[i][0] * k,
      paint,
      9,
    )
}
