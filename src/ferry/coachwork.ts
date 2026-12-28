import { enamel, rubber, steel } from '../riverlife/fittings'
import type { Builder, Vec } from '../riverlife/geometry'
import { mix } from '../world/path'
import { scarlet } from './ship'

// Metres right, up and forward. Lengths, heights and axles are those of the
// loading plan in cargo.ts. The A115 instances the middle level of detail.
export const cars = {
  compact: {
    end: 2.16,
    rear: -1.41,
    front: 1.37,
    roof: 1.49,
    skirt: 0.34,
    belt: 0.93,
    wedge: 0.014,
    nose: 0.775,
    dash: 1.085,
    brow: 0.33,
    back: -1.66,
    bow: 0.12,
    eave: 0.695,
    tail: 0.07,
    snout: 0.13,
  },
  van: {
    end: 2.45,
    rear: -1.7,
    front: 1.66,
    roof: 2.22,
    skirt: 0.42,
    belt: 1.14,
    wedge: 0,
    nose: 0.99,
    dash: 1.66,
    brow: 0.98,
    back: -2.07,
    bow: 0.24,
    eave: 0.785,
    tail: 0.04,
    snout: 0.11,
  },
} as const

export const halfWidth = 0.905
export const tyre = { radius: 0.34, hub: 0.325, face: 0.885 }
const sill = 0.2,
  arch = 0.395
const glass = 0x293d48,
  trim = 0x1d262c,
  tread = 0x202426,
  recess = 0x101619,
  headlamp = 0xfff3cf,
  // Unlit at dusk. The finish tags on the A115 look for exact lamp colours.
  brake = 0x7d1f26

type Row = Vec[]

/** Both rows run from left to right as seen from outside. */
function sheet(
  b: Builder,
  low: Row,
  high: Row,
  paint: number | ((i: number) => number),
  shade = 1,
  lit = shade,
) {
  for (let i = 1; i < low.length; i++) {
    const c = typeof paint === 'number' ? paint : paint(i - 1)
    if (c === glass) b.pane(low[i - 1], low[i], high[i], high[i - 1], c)
    // Mirror the diagonal of the twisted corner panels on the left.
    else if (shade === lit && low[i - 1][0] + low[i][0] < 0)
      b.quad(low[i], high[i], high[i - 1], low[i - 1], c, shade)
    else b.quad(low[i - 1], low[i], high[i], high[i - 1], c, shade, lit)
  }
}
const lerp = (a: Vec, b: Vec, t: number): Vec => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]
const between = (a: Row, b: Row, t: number) => a.map((p, i) => lerp(p, b[i], t))
/** Ribbon of an even convex polygon, counterclockwise from outside. */
function disc(b: Builder, rim: Row, paint: number) {
  const n = rim.length
  for (let i = 0; i < n / 2 - 1; i++) b.quad(rim[i], rim[i + 1], rim[n - 2 - i], rim[n - 1 - i], paint)
}

function wheel(b: Builder, side: number, z: number, van: boolean) {
  const { radius, hub, face } = tyre
  const fine = b.detail === 2
  const n = fine ? 14 : 10
  const at = (a: number, r: number, x: number): Vec => [
    side * x,
    hub + r * Math.sin(a),
    z - side * r * Math.cos(a),
  ]
  const angles = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * 2 * Math.PI - Math.PI / 2)
  const ring = (r: number, x: number) => angles.map((a) => at(a, r, x))
  const outer = ring(radius, face),
    inner = ring(radius, 0.69)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    // The arch hides the crown of the tyre.
    if (outer[i][1] + outer[j][1] < 2 * hub + 0.24) b.quad(outer[i], inner[i], inner[j], outer[j], tread)
  }
  disc(b, outer, tread)
  disc(
    b,
    inner.filter((p) => p[1] < hub + 0.01).sort((p, q) => side * (p[2] - q[2])),
    recess,
  )
  if (!fine) return disc(b, ring(0.215, face + 0.013), steel)
  disc(b, ring(0.222, face + 0.006), van ? steel : 0x39444a)
  if (van)
    return disc(
      b,
      angles.filter((_, i) => i % 7 < 3).map((a) => at(a, 0.085, face + 0.013)),
      rubber,
    )
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5 + Math.PI / 2
    b.quad(
      at(a - 0.7, 0.05, face + 0.015),
      at(a - 0.2, 0.213, face + 0.011),
      at(a + 0.2, 0.213, face + 0.011),
      at(a + 0.7, 0.05, face + 0.015),
      steel,
    )
  }
}

export function car(b: Builder, color: number, van: boolean) {
  const body = van ? cars.van : cars.compact
  const { end, roof, skirt, belt, dash, brow, back, bow, eave } = body
  const w = halfWidth,
    detail = b.detail
  const first = -end + 0.3,
    last = end - 0.3
  const seam = (z: number) =>
    z < dash ? belt + body.wedge * (dash - z) : mix(belt, body.nose, (z - dash) / (last - dash))
  // Rocker, lower crease, shoulder and belt. Every corner starts from these.
  const flank = [
    (z: number): Vec => [w - 0.055, sill, z],
    (z: number): Vec => [w, skirt, z],
    (z: number): Vec => [w, seam(z) - 0.1, z],
    (z: number): Vec => [w - 0.065, seam(z), z],
  ]
  /** Six points around one end of the car, rounded in plan. */
  function ring(sign: number, level: number, dx: number, dz: number): Row {
    const y = flank[level](sign < 0 ? first : last)[1]
    const right: Row = [
      [w - dx, y, sign * (end - 0.3)],
      [w - 0.06 - dx * 0.8, y, sign * (end - 0.1 - dz * 0.7)],
      [w - 0.22 - dx * 0.4, y, sign * (end - dz)],
    ]
    if (!detail) right.splice(1, 1)
    const left = right.map<Vec>(([x, h, z]) => [-x, h, z]).reverse()
    const row = [...right, ...left]
    return sign < 0 ? row : row.reverse()
  }
  const levels = (sign: number) => {
    const rake = sign < 0 ? body.tail : body.snout
    return [
      ring(sign, 0, 0.055, 0.05),
      ring(sign, 1, 0, 0),
      ring(sign, 2, 0, rake * 0.28),
      ring(sign, 3, 0.065, rake),
    ]
  }
  const nose = levels(1),
    stern = levels(-1)
  for (const rows of [nose, stern]) {
    sheet(b, rows[0], rows[1], rubber, 0.62, 1)
    sheet(b, rows[1], rows[2], color, 0.8, 0.96)
    sheet(b, rows[2], rows[3], color)
  }
  const m = nose[0].length
  const pick = (row: Row) => (detail ? row : row.filter((_, i) => i % 5 === 0 || i === 2 || i === 3))
  const across = (right: Row) =>
    pick([...right.map<Vec>(([x, y, z]) => [-x, y, z]), ...right.slice().reverse()])
  const cowl = across([
    [w - 0.065, belt, dash],
    [0.75, belt + 0.012, dash + 0.06],
    [0.44, belt + 0.022, dash + 0.1],
  ])
  const head = across([
    [eave, roof - 0.09, brow],
    [eave - 0.07, roof - 0.025, brow + 0.035],
    [0.38, roof, brow + 0.05],
  ])
  const crown = across([
    [eave, roof - 0.09, back],
    [eave - 0.07, roof - 0.028, back - bow * 0.65],
    [0.5, roof - 0.006, back - bow],
  ])
  sheet(b, nose[3], cowl, color)
  // Painted A pillars, a dark strip for the wipers and a curved screen.
  const edge = (i: number) => i === 0 || i === m - 2
  if (detail === 2) {
    const wipers = between(cowl, head, 0.07)
    sheet(b, cowl, wipers, (i) => (edge(i) ? color : trim))
    sheet(b, wipers, head, (i) => (edge(i) ? color : glass))
  } else sheet(b, cowl, head, (i) => (edge(i) ? color : glass))

  // The hatch roof runs on into a lip, shading the top of the rear window.
  const lip = !van && detail > 0
  const move = (row: Row, y: number, z: number) =>
    row.map<Vec>((p, i) => (i === 0 || i === m - 1 ? p : [p[0], p[1] + y, p[2] + z]))
  const tip = lip ? move(crown, -0.012, -0.1) : crown
  if (detail === 2) {
    const bend = between(head, tip, 0.45)
    for (const p of bend) p[1] += 0.012
    sheet(b, head, bend, color)
    sheet(b, bend, tip, color)
  } else sheet(b, head, tip, color)
  const header = (lip ? move(crown, -0.075, 0.012) : crown).slice().reverse()
  if (lip) sheet(b, header, tip.slice().reverse(), trim)

  // The tailgate shares the curved plan of the shoulder and roof.
  const hatch = stern[3]
  const c = m / 2 - 1
  sheet(b, hatch.slice(0, c + 1), header.slice(0, c + 1), color)
  sheet(b, hatch.slice(c + 1), header.slice(c + 1), color)
  const gate = (u: number, t: number, out = 0): Vec => {
    const p = lerp(lerp(hatch[c], hatch[c + 1], u), lerp(header[c], header[c + 1], u), t)
    return [p[0], p[1], p[2] - out]
  }
  const leaf = (paint: number, l: number, r: number, lo: number, hi: number, out = 0) => {
    const row = (t: number) => [gate(l, t, out), gate(r, t, out)]
    sheet(b, row(lo), row(hi), paint)
  }
  if (van && detail) {
    leaf(color, 0, 1, 0, 0.16)
    for (const [l, r, paint] of [
      [0, 0.07, color],
      [0.07, 0.465, glass],
      [0.465, 0.535, color],
      [0.535, 0.93, glass],
      [0.93, 1, color],
    ])
      leaf(paint, l, r, 0.16, 0.8)
    leaf(color, 0, 1, 0.8, 1)
  } else {
    leaf(color, 0, 1, 0, 0.13)
    leaf(glass, 0, 1, 0.13, van ? 0.84 : 1)
    if (van) leaf(color, 0, 1, 0.84, 1)
  }

  for (const s of [-1, 1]) {
    const on = ([x, y, z]: Vec, out = 0): Vec => [s * (x + out), y, z]
    /** List points from the nose backwards on both sides. */
    const skin = (low: Row, high: Row, paint: number, shade = 1, lit = shade, out = 0) => {
      const row = (p: Row) => (s > 0 ? p : p.slice().reverse()).map((q) => on(q, out))
      sheet(b, row(low), row(high), paint, shade, lit)
    }
    const [rocker, crease, shoulder, waist] = flank
    const run = (a: number, z: number) => {
      skin([rocker(a), rocker(z)], [crease(a), crease(z)], rubber, 0.62, 1)
      skin([crease(a), crease(z)], [shoulder(a), shoulder(z)], color, 0.8, 0.96)
    }
    if (detail) {
      run(last, body.front + arch)
      run(body.front - arch, body.rear + arch)
      run(body.rear - arch, first)
      for (const z of [body.front, body.rear]) {
        const lipLine: Row = [
          crease(z + arch),
          [w, 0.625, z + 0.285],
          [w, 0.725, z],
          [w, 0.625, z - 0.285],
          crease(z - arch),
        ]
        skin(
          lipLine,
          lipLine.map((p) => shoulder(p[2])),
          color,
          0.88,
          0.96,
        )
        // One dark panel behind the opening closes the shell.
        const wall = (y: number): Row => [
          [w - 0.1, y, z + 0.51],
          [w - 0.1, y, z - 0.51],
        ]
        skin(wall(sill), wall(0.77), recess)
        if (detail === 2) {
          const cut = [rocker(z + arch), ...lipLine, rocker(z - arch)]
          skin(
            cut.map<Vec>(([, y, d]) => [w - 0.1, y, d]),
            cut,
            recess,
          )
        }
        wheel(b, s, z, van)
      }
    } else {
      run(last, dash)
      run(dash, first)
      for (const z of [body.front, body.rear])
        skin(
          [
            [0.88, 0.01, z + 0.15],
            [0.88, 0.01, z - 0.15],
          ],
          [
            [0.88, sill, z + 0.31],
            [0.88, sill, z - 0.31],
          ],
          tread,
        )
    }
    // Tuck the shoulder a hair behind the panels cut by the arches.
    const tuck = (z: number): Vec => [w - 0.0012, seam(z) - 0.106, z]
    skin([tuck(last), tuck(dash), tuck(first)], [waist(last), waist(dash), waist(first)], color, 1)

    // Side glass between tapered A, B and C pillars, below a painted rail.
    const pane = (z: number, top: number, t: number): Vec => lerp(waist(z), [eave, roof - 0.09, top], t)
    const bay = (paint: number, a: number, a1: number, z: number, z1: number, lo = 0, hi = 1, out = 0) =>
      skin([pane(a, a1, lo), pane(z, z1, lo)], [pane(a, a1, hi), pane(z, z1, hi)], paint, 1, 1, out)
    const post = van ? 0.2 : -0.17
    const front: [number, number] = [dash - (van ? 0.15 : 0.11), brow - 0.11]
    const rear: [number, number] = van ? [post, post - 0.04] : [first + 0.33, back + 0.27]
    const head = 0.9
    bay(color, dash, brow, ...front)
    bay(glass, ...front, post + 0.09, post + 0.05)
    bay(van ? color : trim, post + 0.09, post + 0.05, post, post - 0.04)
    if (!van) bay(glass, post, post - 0.04, ...rear)
    bay(color, ...rear, first, back)
    if (detail) {
      const from = van ? post + 0.09 : rear[0],
        to = van ? post + 0.05 : rear[1]
      bay(color, ...front, from, to, head, 1, 0.006)
    }
    if (!detail) continue

    // Door mirror. Its dark foot closes the front corner of the window.
    const mirror = dash - (van ? 0.2 : 0.24)
    const low = belt + 0.045,
      high = low + (van ? 0.2 : 0.125)
    const cap = (y: number, k: number): Row => [
      [0.835, y, mirror + 0.03 * k],
      [1.03, y, mirror + 0.045 * k],
      [1.05, y, mirror - 0.05],
      [0.835, y, mirror - 0.05],
    ]
    const shell = detail === 2 ? color : rubber
    skin(cap(low, 1), cap(high, 0.5), shell, 0.76, 1)
    const [a, d, e, f] = cap(high, 0.5)
    skin([d, e], [a, f], shell)
    if (detail === 2) {
      const row = (y: number) => [0.088, -0.088].map<Vec>((x) => [s * 0.945 + x, y, mirror - 0.054])
      sheet(b, row(low + 0.014), row(high - 0.014), trim)
    }
    // Lamps follow the rounded corners and remain visible from the side.
    for (const [rows, paint] of [
      [nose, headlamp],
      [stern, scarlet],
    ] as const) {
      const tail = rows === stern
      const [lo, hi, inside] = tail
        ? van
          ? [0.3, 0.97, 0.59]
          : [0.6, 0.93, 0.41]
        : van
          ? [0.52, 0.9, 0.43]
          : [0.5, 0.94, 0.4]
      const near = tail === s > 0
      const lens = (t: number, out: number, l = inside): Row => {
        const corner = lerp(rows[1][near ? 1 : 4], rows[2][near ? 1 : 4], t),
          face = lerp(rows[1][near ? 2 : 3], rows[2][near ? 2 : 3], t)
        const z = Math.sign(face[2]) * out
        const points: Row = [
          [s * l, face[1], face[2] + z],
          [face[0] + s * out * 0.4, face[1], face[2] + z],
          [corner[0] + s * out * 0.2, corner[1], corner[2] + z * 0.2],
        ]
        return (tail ? s < 0 : s > 0) ? points : points.reverse()
      }
      sheet(b, lens(lo, 0.018), lens(hi, 0.018), paint, 0.9, 1)
      if (detail < 2) continue
      // Dark housing, visible as a thin seal around the lens.
      sheet(b, lens(lo - 0.05, 0.009, inside - 0.025), lens(hi + 0.04, 0.009, inside - 0.025), trim)
    }
    if (detail < 2) continue
    // Shut lines, handles and the seal below the glass.
    const line = (z: number, lo = skirt + 0.03) =>
      skin(
        [
          [w, lo, z + 0.008],
          [w, lo, z - 0.008],
        ],
        [shoulder(z + 0.008), shoulder(z - 0.008)],
        trim,
        1,
        1,
        0.006,
      )
    line(post + 0.04)
    line(van ? post - 1.12 : dash - 0.31, van ? undefined : 0.42)
    bay(trim, ...front, ...(van ? ([post + 0.09, post + 0.05] as const) : rear), 0, 0.055, 0.007)
    for (const z of [post + 0.2, van ? post - 0.13 : -0.93]) {
      const y = seam(z) - 0.17
      skin(
        [
          [w, y, z + 0.09],
          [w, y, z - 0.09],
        ],
        [
          [w, y + 0.032, z + 0.08],
          [w, y + 0.032, z - 0.08],
        ],
        van ? trim : steel,
        1,
        1,
        0.012,
      )
    }
  }
  if (!detail) return
  // Flush inserts replace the former blocks on both bumpers.
  const insert = (
    sign: number,
    half: number,
    lo: number,
    hi: number,
    paint: number,
    out: number,
    x = 0,
  ) => {
    const z = (y: number) => {
      const rows = sign < 0 ? stern : nose
      const k = y < skirt ? 0 : 1
      const [p, q] = [rows[k][c], rows[k + 1][c]]
      return mix(p[2], q[2], (y - p[1]) / (q[1] - p[1])) + sign * out
    }
    const l = sign * (x - half),
      r = sign * (x + half)
    b.quad([l, lo, z(lo)], [r, lo, z(lo)], [r, hi, z(hi)], [l, hi, z(hi)], paint)
  }
  insert(1, 0.36, skirt + 0.12, seam(last) - 0.12, trim, 0.015)
  for (const sign of [-1, 1]) insert(sign, 0.26, skirt + 0.005, skirt + 0.115, enamel, 0.024)
  if (detail < 2) return
  insert(1, 0.37, seam(last) - 0.17, seam(last) - 0.15, steel, 0.024)
  for (const sign of [-1, 1]) insert(sign, 0.021, skirt + 0.005, skirt + 0.115, 0x285699, 0.032, -0.239)
  if (van) insert(-1, 0.008, skirt + 0.13, seam(first) - 0.1, trim, 0.012)
  leaf(
    brake,
    van ? 0.38 : 0.33,
    van ? 0.62 : 0.67,
    van ? 0.92 : 0.95,
    van ? 0.97 : 1,
    van ? 0.012 : 0.02,
  )
}
