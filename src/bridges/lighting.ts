import type { Alignment, Frame } from './alignment'
import type { Fixtures } from './dusk'
import type { Batch, Spans } from './geometry'

const mast = 0x7d8383
const cable = 0x46484a
const glass = 0xe9e5d7

function post(g: Batch, f: Frame, d: number, height: number) {
  g.rod(f.at(d, -0.2), f.at(d, height), 0.139, mast, 7, 0.076, true)
  g.rod(f.at(d, -0.2), f.at(d, 0.67), 0.178, 0x555a5a, 7, 0.169, true)
}

function swanNeck(g: Batch, f: Frame, d: number, fixtures: Fixtures) {
  const sign = Math.sign(d)
  post(g, f, d, 7.36)
  const bend = f.at(d, 8.52)
  fixtures.strands.push([f.at(d, 0), bend], [bend, f.at(d - sign * 3.23, 9.4)])
  const curve = [
    [0, 7.3],
    [0.12, 8.17],
    [0.36, 8.62],
    [0.78, 8.91],
    [2.84, 9.43],
  ]
  for (let k = 1; k < curve.length; k++) {
    const [x, y] = curve[k - 1],
      [u, v] = curve[k]
    g.rod(f.at(d - sign * x, y), f.at(d - sign * u, v), 0.072, mast, 5)
  }
  g.block(f, d - sign * 3.23, 9.49, 0.43, 1.27, 0.16, 0x5c6366)
  fixtures.lamp(f.at(d - sign * 3.23, 9.4))
  g.light.use('head', () => g.block(f, d - sign * 3.23, 9.4, 0.35, 1.14, 0.066, glass))
}

function tramWires(g: Batch, a: Frame, b: Frame) {
  post(g, a, 0, 7.4)
  g.block(a, 0, 6.52, 0.092, 7.8, 0.124, mast)
  for (const sign of [-1, 1]) {
    const z = sign * 3.22
    g.rod(a.at(0, 7.22), a.at(z, 6.52), 0.034, cable, 4)
    g.rod(a.at(z, 5.41), b.at(z, 5.41), 0.038, cable, 4)
    const middle = a.at(z, 6.51).lerp(b.at(z, 6.51), 0.5)
    middle.y -= 0.5
    g.rod(a.at(z, 6.51), middle, 0.031, cable, 4)
    g.rod(middle, b.at(z, 6.51), 0.031, cable, 4)
    g.rod(middle, a.at(z, 5.41).lerp(b.at(z, 5.41), 0.5), 0.021, cable, 4)
    g.rod(a.at(z, 5.41), a.at(z, 6.51), 0.03, cable, 4)
  }
}

export function lights(spans: Spans, line: Alignment, fixtures: Fixtures) {
  const knee = line.kind === 'knee',
    central = line.kind === 'central'
  const spacing = knee ? 75 : central ? 38 : 36
  const offset = knee ? 9.6 : central ? 14.45 : 7.64
  // Phase the north lights between stay anchorages.
  let start = knee ? 14 : 9
  if (line.kind === 'north' && line.towers.length) start = (line.towers[0].s + 18) % spacing
  for (let s = start; s < line.length; s += spacing) {
    const g = spans.at(s)
    const a = line.at(s),
      b = line.at(s + spacing)
    if (central && s + spacing < line.length) tramWires(g, a, b)
    for (const sign of [-1, 1]) {
      const d = sign * offset
      if (knee) {
        post(g, a, d, 10.6)
        fixtures.strands.push([a.at(d, 0), a.at(d, 10.43)])
        g.rod(a.at(d, 10.43), a.at(d - sign * 1.6, 10.43), 0.05, mast, 5)
        if (s + spacing >= line.length) continue
        const z = d - sign * 1.6
        let last = a.at(z, 10.43)
        const end = b.at(z, 10.43)
        for (let i = 1; i <= 6; i++) {
          const t = i / 6,
            p = a.at(z, 10.43).lerp(end, t)
          p.y -= 4 * t * (1 - t) * 0.86
          g.rod(last, p, 0.036, cable, 4)
          fixtures.strands.push([last, p, true])
          if (i % 2 === 1) {
            const c = line.at(s + spacing * t)
            c.center.copy(p)
            g.rod(p, c.at(0, -0.28), 0.04, mast, 4)
            g.block(c, 0, -0.34, 1.14, 0.54, 0.17, mast)
            fixtures.lamp(c.at(0, -0.445))
            g.light.use('head', () => g.block(c, 0, -0.445, 1, 0.47, 0.057, glass))
          }
          last = p
        }
      } else if (central) {
        post(g, a, d, 9.18)
        fixtures.strands.push([a.at(d, 0), a.at(d, 9.18)])
        g.block(a, d - sign * 0.68, 9.18, 0.37, 1.55, 0.17, mast)
        fixtures.lamp(a.at(d - sign * 0.86, 9.077))
        g.light.use('head', () => g.block(a, d - sign * 0.86, 9.077, 0.29, 1.09, 0.06, glass))
      } else swanNeck(g, a, d, fixtures)
    }
  }
}
