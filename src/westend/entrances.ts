import { clamp, mix } from '../world/path'
import { palette, pathBed, type Yard } from './gardens'
import type { Front } from './geometry'
import { lantern, paving, stone } from './material'

const bronze = 0x9b7750,
  granite = 0xa79e8e,
  edging = 0x81786b

// The rear kerb is a straight chord between two terrain samples, including
// the granite cap. Sampling the middle of the chord fails at a change of slope.
function kerb(f: Front, u: number, depth: number, gate: number[], start: number) {
  if (gate.length < start + 4) return f.floor(u, -depth) + 0.236
  const [x, , z] = f.point(u, 0, -depth)
  const a = gate[start],
    b = gate[start + 1],
    c = gate[start + 2],
    d = gate[start + 3]
  const dx = c - a,
    dz = d - b
  const t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1)
  return mix(f.ground(a, b), f.ground(c, d), t) + 0.236
}

// Level landing at both posts, independently fitted sidewalk corners.
export function landing(f: Front, gate: number[]) {
  const [u, width, depth, apronL, apronR, sill] = gate
  const l = u - width / 2,
    r = u + width / 2
  const drive = !sill
  const high = (v: number) => Math.max(f.floor(l, v), f.floor(u, v), f.floor(r, v))
  const yL = kerb(f, l, apronL, gate, 7),
    yR = kerb(f, r, apronR, gate, 11)
  const shortFlight = depth < 2.8 && sill - high(depth) > 0.72
  const level = Math.max(
    high(-0.22) + 0.078,
    high(0) + 0.078,
    high(0.26) + 0.078,
    (yL + yR) * 0.5 - (shortFlight ? 0 : 0.06),
  )
  const bottom = Math.min(f.floor(l), f.floor(r), f.floor(u))
  const apronGrade = Math.max(
    Math.abs(level - yL) / (apronL - 0.22),
    Math.abs(level - yR) / (apronR - 0.22),
  )
  const open = sill < 0 || level - bottom > (drive ? 0.58 : 0.88) || apronGrade > (drive ? 0.18 : 0.28)
  const edge = high(depth) + 0.07
  // Havelstadt's bottom step is at sill - 19 cm. A short flight against
  // the house bridges the difference to the lower, coarse fallback terrain.
  // On a very short garden the last tread runs underneath the existing
  // step. Match its height, with a 6 mm recess to prevent coplanar faces.
  const target = drive ? edge : Math.max(sill - (shortFlight ? 0.196 : 0.3), edge)
  const flight = target > edge + 0.25
  const length = depth - 0.27
  const n = shortFlight
    ? Math.max(1, Math.ceil((target - level) / 0.18))
    : Math.max(1, Math.ceil(length / (drive ? 0.72 : flight ? 0.345 : 0.51)))
  const walk = [{ v: 0.27, y: level }]
  for (let i = 1; i <= n; i++) {
    const v = 0.27 + (length * i) / n
    const path = mix(level, shortFlight || i === n ? target : Math.min(target, edge + 0.19), i / n)
    walk.push({ v, y: Math.max(high(v) + 0.07, path) })
  }
  // Limit abrupt changes in slope. Excess crossfall on the fallback is
  // handled by leaving the entrance open and retaining its two cheeks.
  const grade = drive ? 0.18 : shortFlight ? 0.68 : flight ? 0.49 : 0.4
  let steep = false
  for (let i = n - 1; i >= 0; i--) {
    const a = walk[i],
      b = walk[i + 1],
      step = grade * (b.v - a.v)
    if (i > 0) a.y = Math.max(a.y, b.y - step)
    if (b.y > a.y + step + 0.025) steep = true
  }
  for (let i = 1; i <= n; i++) {
    const a = walk[i - 1],
      b = walk[i]
    b.y = Math.max(b.y, a.y - grade * (b.v - a.v))
  }
  return {
    l,
    r,
    u,
    level,
    yL,
    yR,
    apronL,
    apronR,
    apronGrade,
    walk,
    drive,
    open: open || steep || walk[n].y > target + 0.45,
  }
}

type Landing = ReturnType<typeof landing>

function approach({ f, body, close }: Yard, entry: Landing) {
  const { l, r, level, apronL, apronR, yL, yR, walk, drive } = entry
  const flag = drive ? 0x999389 : 0xb8ad9d
  const hue = drive ? 0x716e63 : 0x9b9082
  function strip(a: number, b: number, y: number, h: number, left = a, right = a, yl = y, yr = y) {
    const p = f.point(l, yl, left),
      q = f.point(r, yr, right),
      s = f.point(r, h, b),
      t = f.point(l, h, b)
    body.quad(p, q, s, t, flag, paving, (r - l) * 0.65, (b - a) * 0.64)
    for (const [x, near, low, far] of [
      [l, p, left, t],
      [r, q, right, s],
    ] as const) {
      const under = Math.min(f.floor(x, low), f.floor(x, b), y, h) - 0.38
      body.quad(f.point(x, under, low), f.point(x, under, b), far, near, hue)
      const inner = x === l ? x + 0.089 : x - 0.089
      close.quad(
        f.point(x, near[1] + 0.01, low),
        f.point(inner, near[1] + 0.01, low),
        f.point(inner, h + 0.01, b),
        f.point(x, h + 0.01, b),
        edging,
      )
    }
  }
  strip(-(apronL + apronR) * 0.5, -0.22, (yL + yR) * 0.5, level, -apronL, -apronR, yL, yR)
  strip(-0.22, 0.27, level, level)
  for (let i = 1; i < walk.length; i++) {
    const a = walk[i - 1],
      b = walk[i]
    const rise = b.y - a.y
    if (drive || Math.abs(rise) < 0.078) {
      strip(a.v, b.v, a.y, b.y)
    } else {
      // One or two horizontal granite treads per short riser run.
      const count = Math.ceil(Math.abs(rise) / 0.19)
      for (let j = 0; j < count; j++) {
        const left = mix(a.v, b.v, j / count),
          right = mix(a.v, b.v, (j + 1) / count)
        const y = mix(a.y, b.y, (j + (rise > 0 ? 1 : 0)) / count)
        const low = Math.min(f.floor(l, left), f.floor(r, left), a.y, b.y) - 0.42
        body.box(l, r, left, right, low, y, granite)
        close.box(l - 0.012, r + 0.012, left - 0.022, left + 0.061, y - 0.025, y + 0.009, 0xcac1b2)
      }
    }
  }
  const last = walk[walk.length - 1]
  // Follow the outer edge of a long flight with a painted iron handrail.
  let first = walk.length - 1
  while (first > 0 && walk[first].y - walk[first - 1].y >= 0.078) first--
  if (!drive && last.y - walk[first].y > 0.58) {
    const x = r - 0.081,
      a = walk[first]
    const length = last.v - a.v
    const finish = 0x454947
    const count = Math.ceil(length / 0.93)
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const v = mix(a.v + 0.026, last.v - 0.047, t)
      const h = mix(a.y, last.y, t)
      close.box(x - 0.023, x + 0.023, v - 0.023, v + 0.023, h - 0.19, h + 0.914, finish)
    }
    for (const du of [-0.024, 0.024]) {
      close.quad(
        f.point(x + du, a.y + 0.879, a.v),
        f.point(x + du, last.y + 0.879, last.v),
        f.point(x + du, last.y + 0.934, last.v),
        f.point(x + du, a.y + 0.934, a.v),
        finish,
      )
    }
    close.quad(
      f.point(x - 0.024, a.y + 0.934, a.v),
      f.point(x - 0.024, last.y + 0.934, last.v),
      f.point(x + 0.024, last.y + 0.934, last.v),
      f.point(x + 0.024, a.y + 0.934, a.v),
      0x6a6e68,
    )
  }
  body.quad(
    f.point(l, last.y - 0.88, last.v),
    f.point(r, last.y - 0.88, last.v),
    f.point(r, last.y, last.v),
    f.point(l, last.y, last.v),
    hue,
  )
}

export function entrance(yard: Yard, gate: number[]) {
  const { kind, seed, body, close, f } = yard
  const entry = landing(f, gate)
  const { l, r, u, level, open, drive } = entry
  const style = palette(kind, seed)
  const narrow = kind === 4
  const pier = narrow ? 0.138 : kind === 2 ? 0.18 : 0.215
  const top = level + (narrow ? 1.04 : kind === 2 ? 1.12 : 1.35)
  const cap = top + 0.077
  if (!open) {
    approach(yard, entry)
    if (gate[6]) pathBed(yard, u + gate[6], gate[2])
  }
  for (const x of [l - pier, r + pier]) {
    const foot = Math.min(level - 0.45, f.floor(x) - 0.54)
    body.box(x - pier, x + pier, -pier, pier, foot, top, style.wall, style.render)
    body.box(x - pier - 0.034, x + pier + 0.034, -pier - 0.034, pier + 0.034, top, cap, style.cap)
    close.box(
      x - pier - 0.012,
      x + pier + 0.012,
      -pier - 0.012,
      pier + 0.012,
      top - 0.084,
      top - 0.052,
      edging,
    )
    if (!narrow)
      close.box(
        x - pier + 0.012,
        x + pier - 0.012,
        -pier + 0.012,
        pier - 0.012,
        cap,
        cap + 0.037,
        granite,
      )
    if (open) continue
    for (const h of [level + 0.198, top - 0.297]) {
      const hinge = x < u ? l : r
      close.box(hinge - 0.054, hinge + 0.054, -0.057, 0.022, h, h + 0.077, bronze)
    }
  }
  if (open) return
  const dark = style.metal
  const bottom = level + 0.07,
    upper = top - 0.114
  function leaf(a: number, b: number) {
    body.quad(
      f.point(a, bottom, 0),
      f.point(b, bottom, 0),
      f.point(b, upper, 0),
      f.point(a, upper, 0),
      dark,
      style.fence,
      1,
      1,
    )
    for (const x of [a, b])
      body.box(x - 0.023, x + 0.023, -0.034, 0.034, bottom, upper, dark, stone, true)
    for (const h of [bottom + 0.08, upper - 0.19])
      close.box(a, b, -0.042, 0.042, h, h + 0.052, dark, stone, true)
    if (narrow && seed % 4 !== 1) {
      // A sloping brace on the garden face of the wooden leaf.
      const x = a < u && b <= u ? b : a,
        end = x === a ? b : a
      close.quad(
        f.point(x, bottom + 0.096, 0.049),
        f.point(end, upper - 0.22, 0.049),
        f.point(end, upper - 0.143, 0.049),
        f.point(x, bottom + 0.171, 0.049),
        dark,
      )
    }
    if (seed % 3 === 0 || drive)
      close.box(a, b, -0.027, 0.023, bottom + 0.025, bottom + 0.186, dark, stone, true)
  }
  if (drive) {
    leaf(l + 0.038, u - 0.036)
    leaf(u + 0.036, r - 0.038)
  } else leaf(l + 0.038, r - 0.038)

  // Recessed letter slot, bell plate, brass handle and shielded porch light.
  const x = l - pier,
    w = Math.min(pier - 0.02, 0.159)
  const y = level + (narrow ? 0.71 : 0.865)
  close.box(x - w, x + w, -pier - 0.043, -pier, y - 0.132, y + 0.129, dark)
  close.box(x - w + 0.017, x + w - 0.017, -pier - 0.064, -pier - 0.043, y + 0.035, y + 0.071, bronze)
  close.box(x - w + 0.029, x + w - 0.029, -pier - 0.046, -pier - 0.042, y - 0.052, y - 0.003, 0xe6dcc6)
  close.box(x - 0.018, x + 0.018, -pier - 0.058, -pier - 0.043, y - 0.099, y - 0.063, bronze)
  const latch = drive ? u : r - 0.11
  close.box(latch - 0.035, latch + 0.035, -0.054, -0.02, y - 0.098, y + 0.07, dark)
  close.box(latch - 0.096, latch + 0.034, -0.107, -0.052, y, y + 0.026, bronze, stone, true)
  if (seed % 4 !== 1) {
    const h = cap + (narrow ? 0 : 0.037)
    close.box(x - 0.093, x + 0.093, -0.092, 0.092, h, h + 0.056, dark)
    close.box(x - 0.077, x + 0.077, -0.076, 0.076, h + 0.056, h + 0.222, 0xf5dfb0, lantern)
    close.box(x - 0.106, x + 0.106, -0.106, 0.106, h + 0.222, h + 0.265, dark)
  }
}
