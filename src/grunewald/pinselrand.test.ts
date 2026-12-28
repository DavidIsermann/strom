import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { leafTile, size } from './atlas'
import { brush } from './brushes'
import { geometry } from './geometry'
import { model, species } from './growth'

// Measures how much foliage the panels crop along their straight outlines.
// The outlines are read from the real texture coordinates.
const grid = 128
let masks: Float32Array[] = []

/** Collects the opaque area of a brush. Leaves count as ellipses. */
function stencil() {
  const dots = new Uint8Array(512 * 512)
  const dot = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < 512 && y < 512) dots[Math.floor(y) * 512 + Math.floor(x)] = 1
  }
  let origin = [0, 0, 0, 1, 1],
    from = [0, 0],
    to = [0, 0]
  const ctx = {
    lineWidth: 1,
    canvas: { dots },
    beginPath() {},
    save() {},
    restore() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    moveTo: (x: number, y: number) => (from = [x, y]),
    lineTo: (x: number, y: number) => (to = [x, y]),
    translate: (x: number, y: number) => (origin = [x, y, 0, 1, 1]),
    rotate: (a: number) => (origin[2] = a),
    scale: (x: number, y: number) => origin.splice(3, 2, x, y),
    stroke(vein?: unknown) {
      if (vein) return
      const dx = to[0] - from[0],
        dy = to[1] - from[1],
        l = Math.hypot(dx, dy) || 1
      for (let s = 0; s <= l; s += 0.5)
        for (let r = -ctx.lineWidth / 2; r <= ctx.lineWidth / 2; r += 0.5)
          dot(from[0] + (dx * s - dy * r) / l, from[1] + (dy * s + dx * r) / l)
    },
    fill() {
      const [x, y, a, sx, sy] = origin
      for (let v = -12.5; v <= 12.5; v += 0.4)
        for (let u = -8; u <= 8; u += 0.4) {
          if ((u / 8) ** 2 + (v / 12.5) ** 2 > 1) continue
          const p = u * sx,
            q = (v - 12) * sy
          dot(x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a))
        }
    },
  }
  return ctx
}

beforeAll(() => {
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal('document', { createElement: () => ({ getContext: stencil }) })
  masks = [0, 1, 2, 3].map((i) => {
    const { dots } = brush(i) as unknown as { dots: Uint8Array }
    const mean = new Float32Array(grid * grid)
    dots.forEach((v, k) => (mean[(k >> 11) * grid + ((k & 511) >> 2)] += v / 16))
    // Same ramp as the multisampled cutout in the material
    return mean.map((v) => {
      const t = Math.max(0, Math.min(1, (v - 0.105) / 0.505))
      return t * t * (3 - 2 * t)
    })
  })
})
afterAll(() => vi.unstubAllGlobals())

/** Open edges of all panels, as u, v to u, v within their tile. */
function outlines() {
  const found = [0, 1, 2, 3].map(() => new Map<string, number[]>())
  species.forEach((_, variant) => {
    const m = model(variant)
    for (const level of ['near', 'middle'] as const) {
      const geo = geometry(m, variant, level)
      const { uv, detail } = geo.attributes,
        index = geo.index!
      const edges = new Map<string, number[]>()
      for (let i = 0; i < index.count; i++) {
        const a = index.getX(i),
          b = index.getX(i % 3 === 2 ? i - 2 : i + 1)
        if (detail.getX(a) < 0) continue
        const key = `${Math.min(a, b)} ${Math.max(a, b)}`
        if (!edges.delete(key)) edges.set(key, [Math.min(a, b), Math.max(a, b)])
      }
      for (const ends of edges.values()) {
        const at = ends.map((i) => [uv.getX(i) * size, (1 - uv.getY(i)) * size])
        const x = (at[0][0] + at[1][0]) / 2,
          y = (at[0][1] + at[1][1]) / 2
        const tile = (x > 1536 ? 1 : 0) + (y > 512 ? 2 : 0)
        const [left, top, w, h] = leafTile(tile)
        const line = at.flatMap(([x, y]) => [(x - left) / w, (y - top) / h])
        found[tile].set(line.map((n) => n.toFixed(2)).join(), line)
      }
      geo.dispose()
    }
  })
  return found.map((lines) => [...lines.values()])
}

it('schneidet Nadeln und Laub nirgends entlang einer langen geraden Kante ab', () => {
  outlines().forEach((lines, tile) => {
    const mask = masks[tile]
    const mass = mask.reduce((a, b) => a + b) / mask.length
    let sum = 0,
      total = 0,
      longest = 0
    for (const [ax, ay, bx, by] of lines) {
      const l = Math.hypot(bx - ax, by - ay)
      let run = 0
      for (let i = 0; i < 400; i++) {
        const t = (i + 0.5) / 400
        const cell = (n: number) => Math.max(0, Math.min(grid - 1, Math.floor(n * grid)))
        const alpha = mask[cell(ay + (by - ay) * t) * grid + cell(ax + (bx - ax) * t)]
        sum += (alpha * l) / 400
        run = alpha > 0.5 ? run + l / 400 : 0
        longest = Math.max(longest, run)
      }
      total += l
    }
    const edge = sum / total
    if (process.env.GRUNEWALD_DECKUNG) console.log(tile, { lines: lines.length, mass, edge, longest })
    expect(lines.length).toBeGreaterThan(8)
    expect(longest).toBeLessThan(0.16)
    expect(edge).toBeLessThan(0.17)
    // The openings must not thin out the crown.
    expect(mass).toBeGreaterThan([0.29, 0.3, 0.41, 0.35][tile])
  })
})
