import { type Builder, type P, iron, lime, pane, pi } from './fabric'

export function archPoint(x: number, h: number, z: number, r: number, t: number): P {
  return [x - r * Math.cos(pi * t), h + r * Math.sin(pi * t), z]
}

/** Separate voussoirs around the head. The clear width excludes the surround. */
export function arch(
  m: Builder,
  x: number,
  y: number,
  z: number,
  width: number,
  h: number,
  trim: number,
  color: number,
  infill?: number,
  segments = 9,
) {
  const r = width / 2
  const top = y + h - r
  if (infill !== undefined) m.panel(x, y, z, width, h - r, infill)
  for (const s of [-1, 1]) {
    m.panel(x + s * (r + trim / 2), y, z, trim, h - r, color)
    m.detail(2, () => m.box(x + s * (r + trim / 2), top - 0.125, z, trim + 0.095, 0.125, 0.13, color))
  }
  for (let i = 0; i < segments; i++) {
    const start = i / segments,
      end = (i + 1) / segments
    const a = archPoint(x, top, z, r, start),
      b = archPoint(x, top, z, r, end)
    if (infill !== undefined) m.face(infill, [x, top, z], a, b)
    const gap = 0.005
    m.face(
      color,
      archPoint(x, top, z, r, start + gap),
      archPoint(x, top, z, r, end - gap),
      archPoint(x, top, z, r + trim, end - gap),
      archPoint(x, top, z, r + trim, start + gap),
    )
  }
}

export function sash(
  m: Builder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  trim = lime,
  shutters?: number,
  glazing = pane,
) {
  m.panel(x, y - 0.1, z + 0.02, w + 0.32, h + 0.24, 0x514638)
  m.panel(x, y - 0.045, z + 0.035, w + 0.17, h + 0.14, trim)
  m.panel(x, y, z + 0.05, w, h, glazing)
  m.detail(2, () => {
    m.panel(x, y, z + 0.065, 0.058, h, trim)
    for (const f of [0.33, 0.68]) m.panel(x, y + f * h, z + 0.071, w, 0.045, trim)
    m.box(x, y - 0.13, z + 0.074, w + 0.38, 0.12, 0.19, trim)
    for (const s of [-1, 1]) {
      m.box(x + s * (w / 2 + 0.052), y, z + 0.048, 0.094, h, 0.085, trim)
      if (shutters !== undefined) {
        const cx = x + s * (w * 0.75 + 0.15)
        m.box(cx, y, z + 0.082, w * 0.48, h, 0.084, shutters)
        for (const f of [0.15, 0.84]) m.panel(cx, y + f * h, z + 0.13, w * 0.46, 0.055, iron)
      }
    }
  })
}
