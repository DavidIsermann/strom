import { azimuth, flag, lettering, type Batch, type P } from './geometry'

// Simple monoline lettering, drawn in a 4 x 6 grid. No fonts or sponsor artwork.
const letters: Record<string, string> = {
  A: '002640 1232',
  C: '4536160501103041',
  D: '00063645413000',
  E: '46060040 0333',
  F: '000646 0333',
  L: '060040',
  M: '0006234640',
  N: '00064046',
  O: '103041453616050110',
  R: '00063645443303 2340',
  S: '453616050413334241301001',
  Ü: '050110304145 1616 3636',
  '1': '042620 1030',
  '3': '063645443342413000 1333',
  '6': '453616050110304142331302',
}

export function text(
  b: Batch,
  at: (x: number, y: number) => P,
  label: string,
  width: number,
  height: number,
  stroke: number,
  color: number,
) {
  const scale = width / (label.length * 6 - 2)
  for (let i = 0; i < label.length; i++) {
    for (const path of letters[label[i]].split(' ')) {
      for (let k = 2; k < path.length; k += 2) {
        const x = (6 * i + +path[k - 2]) * scale,
          y = (+path[k - 1] * height) / 6
        const dx = (6 * i + +path[k]) * scale - x,
          dy = (+path[k + 1] * height) / 6 - y
        const a = Math.atan2(dy, dx)
        const u = stroke * 0.5 * Math.cos(a),
          v = stroke * 0.5 * Math.sin(a)
        b.face(
          at(x - u - v, y - v + u),
          at(x + dx + u - v, y + dy + v + u),
          at(x + dx + u + v, y + dy + v - u),
          at(x - u + v, y - v - u),
          color,
          lettering,
        )
      }
    }
  }
}

export function pennant(
  b: Batch,
  x: number,
  z: number,
  base: number,
  h: number,
  size: number,
  reverse = false,
) {
  const y = base + h
  b.beam([x, base - 0.5, z], [x, y + 0.12, z], h * 0.014, 0xdedbd0)
  const p = azimuth(0.13, x, z)
  const slices = h < 7 ? 9 : 3
  for (let i = 0; i < 2; i++) {
    const bottom = y - size * 0.65 + i * size * 0.325
    const top = bottom + size * 0.325
    for (let k = 0; k < slices; k++) {
      const start = (size * k) / slices,
        end = (size * (k + 1)) / slices
      b.face(
        p(start, bottom, 0),
        p(end, bottom, 0),
        p(end, top, 0),
        p(start, top, 0),
        i === +reverse ? 0xf6f5eb : 0xcf122c,
        flag,
        start,
      )
    }
  }
}
