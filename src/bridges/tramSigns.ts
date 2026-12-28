import { Vector3 } from 'three'
import type { Batch } from './geometry'
import type { Service } from './tramMotion'

// Five columns per glyph, lowest bit at the top, as on a dot matrix display.
const font: Record<string, number[]> = {
  ' ': [0, 0, 0, 0, 0],
  '.': [0, 0x60, 0x60, 0, 0],
  5: [0x27, 0x45, 0x45, 0x45, 0x39],
  6: [0x3c, 0x4a, 0x49, 0x49, 0x30],
  7: [0x01, 0x71, 0x09, 0x05, 0x03],
  A: [0x7e, 0x11, 0x11, 0x11, 0x7e],
  B: [0x7f, 0x49, 0x49, 0x49, 0x36],
  H: [0x7f, 0x08, 0x08, 0x08, 0x7f],
  K: [0x7f, 0x08, 0x14, 0x22, 0x41],
  L: [0x7f, 0x40, 0x40, 0x40, 0x40],
  N: [0x7f, 0x04, 0x08, 0x10, 0x7f],
  R: [0x7f, 0x09, 0x19, 0x29, 0x46],
  S: [0x46, 0x49, 0x49, 0x49, 0x31],
  U: [0x3f, 0x40, 0x40, 0x40, 0x3f],
  V: [0x1f, 0x20, 0x40, 0x20, 0x1f],
  a: [0x20, 0x54, 0x54, 0x54, 0x78],
  b: [0x7f, 0x48, 0x44, 0x44, 0x38],
  d: [0x38, 0x44, 0x44, 0x48, 0x7f],
  e: [0x38, 0x54, 0x54, 0x54, 0x18],
  f: [0x08, 0x7e, 0x09, 0x01, 0x02],
  h: [0x7f, 0x08, 0x04, 0x04, 0x78],
  i: [0, 0x44, 0x7d, 0x40, 0],
  l: [0, 0x41, 0x7f, 0x40, 0],
  m: [0x7c, 0x04, 0x18, 0x04, 0x78],
  n: [0x7c, 0x08, 0x04, 0x04, 0x78],
  o: [0x38, 0x44, 0x44, 0x44, 0x38],
  r: [0x7c, 0x08, 0x04, 0x04, 0x08],
  s: [0x48, 0x54, 0x54, 0x54, 0x20],
  t: [0x04, 0x3f, 0x44, 0x40, 0x20],
  u: [0x3c, 0x40, 0x40, 0x20, 0x7c],
}

function write(
  g: Batch,
  text: string,
  origin: Vector3,
  right: Vector3,
  lean: number,
  w: number,
  h: number,
) {
  const columns = [...text].flatMap((c) => {
    const glyph = font[c]
    if (!glyph) throw new Error('Missing display glyph ' + c)
    return [...glyph, 0]
  })
  const dx = w / (columns.length - 1),
    dy = h / 7
  const out = new Vector3().crossVectors(right, new Vector3(0, 1, 0))
  const at = (column: number, row: number) =>
    origin
      .clone()
      .addScaledVector(right, column * dx - w / 2)
      .addScaledVector(out, lean * (3.5 - row) * dy)
      .setY(origin.y + (3.5 - row) * dy)
  for (const [i, bits] of columns.entries()) {
    for (let row = 0; row < 7; row++) {
      if (!(bits & (1 << row))) continue
      const start = row
      while (bits & (1 << (row + 1))) row++
      g.quad(at(i, row + 1), at(i + 0.86, row + 1), at(i + 0.86, start), at(i, start), 0xb7cf58)
    }
  }
}

/** Front and rear show line and destination, the four side boxes the line. */
export function signs(g: Batch, { line, destination }: Service) {
  // A dimmed neutral lamp. The shared atlas has no green for the real matrix.
  g.light.use(
    () => [1.55, 3],
    () => {
      const text = line + ' ' + destination
      const size = Math.min(1.62, text.length * 0.095)
      // Parallel to the raked windscreen, 3 cm in front of its dark header.
      for (const dir of [-1, 1])
        write(g, text, new Vector3(dir * 13.195, 2.85, 0), new Vector3(0, 0, -dir), -0.23, size, 0.2)
      for (const dir of [-1, 1])
        for (const sign of [-1, 1])
          write(
            g,
            line,
            new Vector3(dir * 5.46, 2.76, sign * 1.325),
            new Vector3(sign, 0, 0),
            0,
            0.42,
            0.12,
          )
    },
  )
}
