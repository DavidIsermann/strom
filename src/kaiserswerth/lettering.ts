import type { Builder } from './fabric'

// Simple painted capitals. Each pair of digits is one grid point on a 4×6
// grid. A space lifts the brush. Keep the signs legible without web fonts.
const strokes: Record<string, string> = {
  A: '002640 1232',
  B: '000636453403 34413000',
  C: '4536160501103041',
  E: '46060040 0333',
  F: '000646 0333',
  G: '45361605011030414323',
  H: '0006 4046 0343',
  I: '0646 2620 0040',
  J: '01304146',
  L: '060040',
  N: '00064046',
  O: '103041453616050110',
  P: '00063645443303',
  R: '00063645443303 2340',
  S: '453616050413334241301001',
  T: '0646 2620',
  U: '060110304146',
  W: '0600234046',
  '’': '2615',
}

export function paintSign(m: Builder, word: string, width: number, height: number, color: number) {
  const size = width / (word.length * 6 - 2)
  m.detail(2, () => {
    for (let i = 0; i < word.length; i++) {
      const path = strokes[word[i]]
      if (!path) continue
      const x0 = -width / 2 + 6 * i * size
      for (const line of path.split(' ')) {
        for (let j = 2; j < line.length; j += 2) {
          const x = x0 + Number(line[j - 2]) * size,
            y = (Number(line[j - 1]) * height) / 6
          const a = x0 + Number(line[j]) * size,
            b = (Number(line[j + 1]) * height) / 6
          const k = Math.hypot(a - x, b - y)
          const u = ((b - y) / k) * size * 0.43,
            v = ((x - a) / k) * size * 0.43
          m.face(color, [x - u, y - v, 0], [x + u, y + v, 0], [a + u, b + v, 0], [a - u, b - v, 0])
        }
      }
    }
  })
}
