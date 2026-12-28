import type { P } from '../messe/geometry'
import { timber, type Site } from './site'

type Point = readonly [number, number]
type Panel = { p: (u: number, h: number, v: number) => P; site: Site }
const sides = [-1, 1]

// Single strokes on a small grid, in tenths. The x height is 10, the
// baseline is 0. Only the characters on the two boards are included.
const glyphs: Record<string, [number, string]> = {
  S: [9, '8,13 5,15 1,14 0,11 2,8 7,6 8,3 6,0 2,0 0,2'],
  c: [7, '6,9 3,10 0,7 0,3 3,0 6,1'],
  h: [7, '0,0 0,15|0,7 3,10 6,8 6,0'],
  m: [11, '0,0 0,10|0,8 3,10 5,8 5,0|5,8 8,10 10,8 10,0'],
  e: [7, '0,5 6,6 5,10 1,9 0,3 2,0 6,1'],
  t: [6, '2,14 2,2 5,0|0,10 5,10'],
  r: [6, '0,0 0,10|0,7 5,10'],
  l: [3, '1,15 1,0'],
  i: [3, '1,10 1,0|1,13 1,15'],
  n: [7, '0,0 0,10|0,7 3,10 6,8 6,0'],
  g: [7, '6,10 1,9 0,3 6,2|6,10 6,-4 1,-5'],
  s: [7, '6,9 2,10 0,7 6,4 4,0 0,1'],
  '-': [6, '0,5 5,5'],
  p: [7, '0,-5 0,10 5,10 6,4 0,1'],
  a: [7, '0,9 5,10 6,6 6,0|6,6 0,5 1,0 6,2'],
  z: [7, '0,10 6,10 0,0 6,0'],
  P: [9, '0,0 0,15 6,15 8,13 8,9 6,7 0,7'],
  B: [9, '0,0 0,15 6,15 7,9 0,8|6,8 8,5 7,0 0,0'],
  u: [7, '0,10 0,2 3,0 6,2|6,10 6,0'],
  f: [6, '5,15 2,13 2,0|0,10 5,10'],
  ' ': [6, ''],
}

/** A flat polygon, star-shaped around its centre. It faces back along the
 * avenue. Outlines run counter-clockwise for the reader, whose right is +v. */
function plate({ p, site }: Panel, outline: Point[], depth: number, color: number, kind = 0) {
  const n = outline.length
  const v = outline.reduce((sum, a) => sum + a[0], 0) / n
  const h = outline.reduce((sum, a) => sum + a[1], 0) / n
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % n]
    site.body.face(p(-depth, a[1], a[0]), p(-depth, b[1], b[0]), p(-depth, h, v), null, color, kind)
  })
}

/** Closed board. Both faces share the double-sided finish. */
function board(panel: Panel, outline: Point[], front: number, back: number, color: number, kind = 0) {
  const { p, site } = panel
  plate(panel, outline, front, color, kind)
  plate(panel, outline, back, color, kind)
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]
    site.body.face(
      p(-front, b[1], b[0]),
      p(-front, a[1], a[0]),
      p(-back, a[1], a[0]),
      p(-back, b[1], b[0]),
      color,
    )
  })
}

const rect = (v: number, h: number, w: number, height: number): Point[] => [
  [v - w / 2, h],
  [v + w / 2, h],
  [v + w / 2, h + height],
  [v - w / 2, h + height],
]
const disc = (h: number, r: number, n = 20) =>
  Array.from({ length: n }, (_, i): Point => {
    const a = (2 * Math.PI * i) / n
    return [r * Math.cos(a), h + r * Math.sin(a)]
  })

function stroke({ p, site }: Panel, a: Point, b: Point, width: number, depth: number, color: number) {
  const dv = b[0] - a[0],
    dh = b[1] - a[1]
  const k = width / 2 / Math.hypot(dv, dh)
  // Extend both ends by half the width, so the corners of a letter close.
  const v = dv * k,
    h = dh * k
  const at = ([x, y]: Point, along: number, across: number) =>
    p(-depth, y + along * h + across * v, x + along * v - across * h)
  site.body.face(at(a, -1, -1), at(b, 1, -1), at(b, 1, 1), at(a, -1, 1), color)
}

export function textWidth(text: string, size: number) {
  return [...text].reduce((sum, c) => sum + glyphs[c][0] + 2, -2) * size * 0.1
}

function write(
  panel: Panel,
  text: string,
  v: number,
  h: number,
  size: number,
  depth: number,
  color: number,
  weight = 0.2,
) {
  let left = v - textWidth(text, size) / 2
  for (const c of text) {
    const [width, lines] = glyphs[c]
    for (const line of lines.split('|')) {
      const points = line
        .split(' ')
        .filter(Boolean)
        .map((pair): Point => {
          const [x, y] = pair.split(',').map(Number)
          return [left + x * size * 0.1, h + y * size * 0.1]
        })
      for (let i = 1; i < points.length; i++)
        stroke(panel, points[i - 1], points[i], size * weight, depth, color)
    }
    left += (width + 2) * size * 0.1
  }
}

/** Hand-cut name board over the parking sign, on one peeled log. The
 * proportions follow Kubrak's 2014 photograph, scaled by the blue panel. */
export function nameBoard(site: Site, s: number, r: number, lift: number) {
  const { body } = site
  const { p: local } = site.frame(s, r, -0.24)
  const p = (u: number, h: number, v: number) => local(u, h + lift, v)
  const panel: Panel = { p, site }
  const log = (i: number, h: number, radius: number) =>
    p(radius * Math.cos((i * Math.PI) / 4), h, radius * Math.sin((i * Math.PI) / 4))
  body.level = 0
  for (let i = 0; i < 8; i++) {
    // The first edge is vertical, so the grain follows the trunk.
    body.face(
      log(i, -0.45, 0.092),
      log(i, 3.05, 0.079),
      log(i + 1, 3.05, 0.079),
      log(i + 1, -0.45, 0.092),
      i % 3 ? 0x94815f : 0x7f7053,
      timber,
    )
  }
  body.face(log(0, 3.05, 0.079), log(2, 3.05, 0.079), log(4, 3.05, 0.079), log(6, 3.05, 0.079), 0xa99773)
  const name: Point[] = [
    [-0.33, 2.9],
    [0.33, 2.9],
    [0.36, 3.03],
    [0.435, 3.1],
    [0.405, 3.24],
    [-0.405, 3.24],
    [-0.435, 3.1],
    [-0.36, 3.03],
  ]
  board(panel, name, 0.128, 0.092, 0x4c3f35, timber)
  // Weathered battens above and below the enamelled panel.
  board(
    panel,
    [
      [-0.33, 2.735],
      [0.33, 2.735],
      [0.33, 2.79],
      [0, 2.87],
      [-0.33, 2.79],
    ],
    0.112,
    0.084,
    0xa27f52,
    timber,
  )
  board(
    panel,
    [
      [-0.31, 1.13],
      [0, 1.08],
      [0.31, 1.13],
      [0.31, 1.18],
      [-0.31, 1.18],
    ],
    0.112,
    0.084,
    0xa27f52,
    timber,
  )
  board(panel, rect(0, 2.08, 0.54, 0.655), 0.108, 0.094, 0x1c51a8)
  board(panel, rect(0, 1.52, 0.54, 0.56), 0.108, 0.094, 0xe6e6df)
  board(panel, rect(0, 1.18, 0.54, 0.34), 0.108, 0.094, 0x2f7440)
  body.level = 1
  write(panel, 'P', 0, 2.215, 0.255, 0.113, 0xf0f1ec, 0.27)
  for (const v of sides) plate(panel, rect(v * 0.259, 2.09, 0.009, 0.635), 0.112, 0xe9ebe8)
  for (const h of [2.09, 2.716]) plate(panel, rect(0, h, 0.527, 0.009), 0.112, 0xe9ebe8)
  // Notes too small to read from the lane stay as unlettered lines.
  body.level = 2
  ;[0.28, 0.32, 0.22, 0.4, 0.29].forEach((w, i) =>
    plate(panel, rect(0, 1.965 - i * 0.083, w, 0.024), 0.112, 0x5d615d),
  )
  ;[0.3, 0.42, 0.36, 0.45, 0.4].forEach((w, i) =>
    plate(panel, rect(i ? (w - 0.47) / 2 : 0, 1.452 - i * 0.052, w, i ? 0.013 : 0.023), 0.112, 0xbacdb6),
  )
  // Shallow cuts read darker than the oiled face.
  write(panel, 'Schmetterlings-', 0, 3.135, 0.047, 0.133, 0x17120f, 0.17)
  write(panel, 'platz', -0.11, 3.015, 0.047, 0.133, 0x17120f, 0.17)
  const wing = (side: number, outline: Point[], color: number) => {
    const points = outline.map(([v, h]): Point => [0.2 + side * v, 3.025 + h])
    plate(panel, side > 0 ? points : points.reverse(), 0.133, color)
  }
  for (const side of sides) {
    wing(
      side,
      [
        [0.005, 0.035],
        [0.03, 0.042],
        [0.058, 0.082],
        [0.03, 0.083],
      ],
      0x657c58,
    )
    wing(
      side,
      [
        [0.005, 0.033],
        [0.018, 0],
        [0.043, 0.004],
        [0.046, 0.034],
      ],
      0x8e5140,
    )
  }
  plate(panel, rect(0.2, 3.026, 0.007, 0.052), 0.136, 0x1c1713)
}

/** Closed to vehicles (sign 250) at the mouth of the bus loop. The real
 * plate names the operator. This one only states the exemption. */
export function closedLoop(site: Site, s: number, r: number, lift: number) {
  const { body } = site
  const { p: local } = site.frame(s, r, -0.12)
  const p = (u: number, h: number, v: number) => local(u, h + lift, v)
  const panel: Panel = { p, site }
  const tube = (i: number, h: number) =>
    p(0.032 * Math.cos((i * Math.PI) / 3), h, 0.032 * Math.sin((i * Math.PI) / 3))
  body.level = 0
  for (let i = 0; i < 6; i++)
    body.face(tube(i, -0.45), tube(i, 2.63), tube(i + 1, 2.63), tube(i + 1, -0.45), 0x949a9a)
  board(panel, disc(2.32, 0.3), 0.05, 0.036, 0xb52a2b)
  plate(panel, disc(2.32, 0.217), 0.055, 0xeceee9)
  board(panel, rect(0, 1.68, 0.42, 0.315), 0.05, 0.036, 0xeceee9)
  body.level = 1
  for (const v of sides) plate(panel, rect(v * 0.2, 1.69, 0.008, 0.295), 0.055, 0x222726)
  for (const h of [1.69, 1.977]) plate(panel, rect(0, h, 0.408, 0.008), 0.055, 0x222726)
  body.level = 2
  write(panel, 'Bus', 0, 1.86, 0.062, 0.055, 0x222726)
  write(panel, 'frei', 0, 1.74, 0.062, 0.055, 0x222726)
  for (const h of [0.9, 1.75, 2.22])
    body.box(...foot(p, h), 0.082, 0.05, p(0, h, 0)[1], p(0, h + 0.03, 0)[1], 0x73797a)
}

const foot = (p: Panel['p'], h: number): [number, number] => {
  const [x, , z] = p(0, h, 0)
  return [x, z]
}
