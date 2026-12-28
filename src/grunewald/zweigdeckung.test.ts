import { BufferGeometry, Line3, Vector3 } from 'three'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { size } from './atlas'
import { brush } from './brushes'
import { geometry } from './geometry'
import { model, species } from './growth'

// Projects the close-up and middle crowns on the CPU and compares the cover
// that remains after the alpha test. Only the leaf outlines are simplified, to
// ellipses. Shoots, needles and twigs come from the real brush.
const grid = 128
const cell = 512 / grid
let masks: Float32Array[] = []

/** Just enough of a 2D context to run brush() and keep its opaque area. */
function stencil() {
  const dots = new Uint8Array(512 * 512)
  let m = [1, 0, 0, 1, 0, 0]
  const stack: number[][] = []
  let from = [0, 0],
    to = [0, 0]
  function disc(ax: number, ay: number, bx: number, by: number, r: number) {
    const dx = bx - ax,
      dy = by - ay
    const l2 = dx * dx + dy * dy || 1
    for (
      let y = Math.max(0, Math.floor(Math.min(ay, by) - r));
      y <= Math.min(511, Math.max(ay, by) + r);
      y++
    )
      for (
        let x = Math.max(0, Math.floor(Math.min(ax, bx) - r));
        x <= Math.min(511, Math.max(ax, bx) + r);
        x++
      ) {
        const t = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / l2))
        if ((ax + t * dx - x - 0.5) ** 2 + (ay + t * dy - y - 0.5) ** 2 <= r * r) dots[y * 512 + x] = 1
      }
  }
  const ctx = {
    lineWidth: 1,
    canvas: { dots },
    beginPath() {},
    moveTo: (x: number, y: number) => (from = [x, y]),
    lineTo: (x: number, y: number) => (to = [x, y]),
    stroke(path?: unknown) {
      // Veins lie inside the leaf.
      if (!path) disc(from[0], from[1], to[0], to[1], Math.max(0.5, ctx.lineWidth / 2))
    },
    save: () => stack.push(m),
    restore: () => (m = stack.pop()!),
    translate(x: number, y: number) {
      m = [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]
    },
    rotate(a: number) {
      const c = Math.cos(a),
        s = Math.sin(a)
      m = [
        m[0] * c + m[2] * s,
        m[1] * c + m[3] * s,
        m[2] * c - m[0] * s,
        m[3] * c - m[1] * s,
        m[4],
        m[5],
      ]
    },
    scale(x: number, y: number) {
      m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]
    },
    // Both leaf paths reach about 25 units up from the stalk, 8 to each side.
    fill() {
      const [a, b, c, d, e, f] = m
      const det = a * d - b * c
      const cx = e - 12 * c,
        cy = f - 12 * d
      const r = 13 * Math.max(Math.hypot(a, b), Math.hypot(c, d))
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(511, cy + r); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(511, cx + r); x++) {
          const px = x + 0.5 - cx,
            py = y + 0.5 - cy
          const u = (d * px - c * py) / det / 8,
            v = (a * py - b * px) / det / 12.5
          if (u * u + v * v <= 1) dots[y * 512 + x] = 1
        }
    },
    createLinearGradient: () => ({ addColorStop() {} }),
  }
  return ctx
}

beforeAll(() => {
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('document', { createElement: () => ({ getContext: stencil }) })
  masks = [0, 1, 2, 3].map((i) => {
    const { dots } = brush(i) as unknown as { dots: Uint8Array }
    const mean = new Float32Array(grid * grid)
    dots.forEach((v, k) => {
      mean[Math.floor(k / 512 / cell) * grid + Math.floor((k % 512) / cell)] += v / cell ** 2
    })
    return mean
  })
})
afterAll(() => vi.unstubAllGlobals())

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const focal = 330
type View = { distance: number; azimuth: number; eye: number; height: number; w: number; h: number }
function project(geo: BufferGeometry, view: View) {
  const { distance, azimuth, eye, height, w, h } = view
  const cover = new Float32Array(w * h)
  const p = geo.attributes.position,
    uv = geo.attributes.uv,
    detail = geo.attributes.detail,
    index = geo.index!
  const c = Math.cos(azimuth) * height,
    s = Math.sin(azimuth) * height
  const pitch = Math.atan2(height * 0.55 - eye, distance)
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const at = (i: number) => {
    const forward = distance + c * p.getX(i) + s * p.getZ(i)
    const y = p.getY(i) * height - eye
    const depth = forward * cp + y * sp
    return [
      w / 2 + (focal * (c * p.getZ(i) - s * p.getX(i))) / depth,
      h / 2 - (focal * (y * cp - forward * sp)) / depth,
      uv.getX(i) * size,
      (1 - uv.getY(i)) * size,
    ]
  }
  for (let t = 0; t < index.count; t += 3) {
    const first = index.getX(t)
    const [a, b, d] = [at(first), at(index.getX(t + 1)), at(index.getX(t + 2))]
    const area = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(area) < 1e-6) continue
    const wood = detail.getX(first) < 0
    const right = (a[2] + b[2] + d[2]) / 3 > 1536 ? 1 : 0,
      below = (a[3] + b[3] + d[3]) / 3 > 520 ? 1 : 0
    const mask = masks[right + 2 * below]
    const gradient = (k: number) => [
      ((b[k] - a[k]) * (d[1] - a[1]) - (d[k] - a[k]) * (b[1] - a[1])) / area,
      ((d[k] - a[k]) * (b[0] - a[0]) - (b[k] - a[k]) * (d[0] - a[0])) / area,
    ]
    const [ux, uy] = gradient(2),
      [vx, vy] = gradient(3)
    // The material thins out panels seen edge-on.
    const ratio = Math.abs(ux * vy - uy * vx) / Math.max(ux * ux + vx * vx + uy * uy + vy * vy, 1e-12)
    const facing = 0.24 + 0.76 * smooth(0, 0.17, ratio)
    const xs = [a[0], b[0], d[0]],
      ys = [a[1], b[1], d[1]]
    for (
      let y = Math.max(0, Math.ceil(Math.min(...ys) - 0.5));
      y <= Math.min(h - 1, Math.max(...ys) - 0.5);
      y++
    )
      for (
        let x = Math.max(0, Math.ceil(Math.min(...xs) - 0.5));
        x <= Math.min(w - 1, Math.max(...xs) - 0.5);
        x++
      ) {
        const dx = x + 0.5 - a[0],
          dy = y + 0.5 - a[1]
        const l = (dx * (d[1] - a[1]) - dy * (d[0] - a[0])) / area
        const m = (dy * (b[0] - a[0]) - dx * (b[1] - a[1])) / area
        if (l < 0 || m < 0 || l + m > 1) continue
        let alpha = 1
        if (!wood) {
          const u = Math.floor(((a[2] + ux * dx + uy * dy - 1040 - 512 * right) / 480) * grid)
          const v = Math.floor(((a[3] + vx * dx + vy * dy - 16 - 512 * below) / 480) * grid)
          const edge = (n: number) => Math.max(0, Math.min(grid - 1, n))
          alpha = smooth(0.105, 0.61, mask[edge(v) * grid + edge(u)] * facing)
        }
        cover[y * w + x] = Math.max(cover[y * w + x], alpha)
      }
  }
  return cover
}

/** Mean cover around a pixel, about 25 cm wide at the tree. */
function soften(a: Float32Array, w: number, h: number, r: number) {
  const pass = (from: Float32Array, step: number, line: number, n: number, lines: number) => {
    const out = new Float32Array(from.length)
    for (let j = 0; j < lines; j++) {
      let sum = 0
      for (let i = -r; i < n; i++) {
        if (i + r < n) sum += from[j * line + (i + r) * step]
        if (i > r) sum -= from[j * line + (i - r - 1) * step]
        if (i >= 0) out[j * line + i * step] = sum / (2 * r + 1)
      }
    }
    return out
  }
  return pass(pass(a, 1, w, w, h), w, 1, h, w)
}

function transition(variant: number) {
  const m = model(variant)
  const levels = (['near', 'middle'] as const).map((level) => geometry(m, variant, level))
  const height = m.height * 0.9
  const sum = { density: 0, holes: 0, pops: 0, skyline: 0 }
  const distances = [16, 23, 32],
    eyes = [1.9, 6]
  let views = 0
  for (const distance of distances)
    for (const eye of eyes)
      for (let k = 0; k < 4; k++) {
        const w = Math.ceil((focal * 1.5 * m.width * 0.9) / distance),
          h = Math.ceil((focal * 1.5 * height) / distance)
        const azimuth = (k * Math.PI) / 2 + 0.3 * variant + distance * 0.1 + eye * 0.13
        const view = { distance, azimuth, eye, height, w, h }
        const raw = levels.map((geo) => project(geo, view))
        const metres = distance / focal
        const [a, b] = raw.map((c) => soften(c, w, h, Math.max(1, Math.round(0.125 / metres))))
        const total = raw.map((c) => c.reduce((x, y) => x + y))
        let closed = 0,
          lost = 0,
          added = 0
        a.forEach((before, i) => {
          if (before > 0.5) {
            closed++
            if (b[i] < 0.15) lost++
          } else if (before < 0.15 && b[i] > 0.5) added++
        })
        let columns = 0,
          jump = 0
        const top = (c: Float32Array, x: number) => {
          let y = 0
          while (y < h && c[y * w + x] < 0.3) y++
          return y
        }
        for (let x = 0; x < w; x++) {
          const y = top(a, x)
          if (y === h) continue
          columns++
          jump += Math.min(3, Math.abs(y - top(b, x)) * metres)
        }
        views++
        sum.density += total[1] / total[0]
        sum.holes += lost / closed
        sum.pops += added / closed
        sum.skyline += jump / columns
      }
  levels.forEach((geo) => geo.dispose())
  return {
    density: sum.density / views,
    holes: sum.holes / views,
    pops: sum.pops / views,
    skyline: sum.skyline / views,
  }
}

const trees = species.map((type, i) => [type, i] as const).filter(([type]) => type !== 'S')

it.each(trees)('hält Lücken und Kronenrand von %s%i beim Wechsel nah/mittel', (_, variant) => {
  const result = transition(variant)
  if (process.env.GRUNEWALD_DECKUNG) console.log(variant, result)
  expect(result.density).toBeGreaterThan(0.9)
  expect(result.density).toBeLessThan(1.08)
  expect(result.holes).toBeLessThan(0.045)
  expect(result.pops).toBeLessThan(0.04)
  expect(result.skyline).toBeLessThan(0.24)
})

it.each(trees)('setzt jeden Trieb von %s%i in der mittleren Stufe am Ast an', (_, variant) => {
  const m = model(variant)
  const geo = geometry(m, variant, 'middle')
  expect(geo.index!.count / 3).toBeLessThanOrEqual([430, 430, 448, 448, 400][variant])
  const branches = m.limbs
    .filter((l) => l.sides === 5)
    .flatMap(({ path }) => [new Line3(path[0], path[2]), new Line3(path[2], path[4])])
  const { position, detail } = geo.attributes
  const at = (i: number) => new Vector3().fromBufferAttribute(position, i).multiplyScalar(m.height)
  const near = (lines: Line3[], p: Vector3) =>
    Math.min(...lines.map((l) => l.closestPointToPoint(p, true, new Vector3()).distanceTo(p)))
  let i = 0
  while (detail.getX(i) < 0) i++
  let stem = new Line3()
  for (const spray of m.sprays) {
    const foot = at(i)
    if (!spray.lateral) {
      expect(near(branches, foot)).toBeLessThan(0.001)
      stem = new Line3(foot, at(i + 1).lerp(at(i + 2), 0.5))
    } else expect(near([stem], foot)).toBeLessThan(0.001)
    i += !spray.lateral && m.limbs.some((l) => l.path[2] === spray.base && l.sides === 3) ? 4 : 3
  }
  expect(i).toBe(position.count)
  // Same winding as the close-up blades, or the shading flips in the blend.
  const uv = geo.attributes.uv,
    index = geo.index!
  for (let t = 0; t < index.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index.getX(t + k))
    if (detail.getX(a) < 0) continue
    const u = (k: number) => uv.getX(k) - uv.getX(a),
      v = (k: number) => uv.getY(k) - uv.getY(a)
    expect(u(b) * v(c) - v(b) * u(c)).toBeLessThan(0)
  }
  geo.dispose()
})
