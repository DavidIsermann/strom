import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  LanePainter,
  along,
  bandPoints,
  curtainRest,
  measure,
  partly,
  reached,
  startLanes,
  trace,
  type Band,
} from './lanes'

type Dot = [number, number]
function drawn(band: Band, n: number) {
  const dots: Dot[] = []
  const add = (x: number, y: number) => void dots.push([x, y])
  trace({ moveTo: add, lineTo: add, closePath() {} }, band, n)
  return dots
}
const away = ([x, y]: Dot, [ax, ay]: Dot, [bx, by]: Dot) => {
  const dx = bx - ax,
    dy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - ax - t * dx, y - ay - t * dy)
}
/** Farthest any point of the band lies from the drawn outline. */
function error(band: Band, dots: Dot[]) {
  let worst = 0
  for (const side of [band.left, band.right])
    for (let i = 0; i < bandPoints; i++) {
      const p: Dot = [side[2 * i], side[2 * i + 1]]
      let near = Infinity
      for (let k = 1; k < dots.length; k++) near = Math.min(near, away(p, dots[k - 1], dots[k]))
      worst = Math.max(worst, near)
    }
  return worst
}

describe('outline of a lane', () => {
  it.each([
    [1440, 900],
    [2560, 1440],
    [390, 844],
  ])('keeps its shape at %i × %i with far fewer points', (width, height) => {
    const size = measure(width, height)
    for (const band of startLanes(size, curtainRest(size)).bands) {
      const dots = drawn(band, bandPoints)
      expect(error(band, dots)).toBeLessThan(0.011)
      expect(dots.length).toBeLessThan((2 * bandPoints) / 5)
    }
  })
  it('keeps spikes, turns back and loops', () => {
    const spike = along([[0, 0], [300, 0], [300, 200], [300, 20], [600, 20]], 8) // prettier-ignore
    const ring = along(
      Array.from({ length: 73 }, (_, i): Dot => [
        200 * Math.cos((i * Math.PI) / 36),
        90 * Math.sin((i * Math.PI) / 36),
      ]),
      20,
      true,
    )
    for (const band of [spike, ring]) expect(error(band, drawn(band, bandPoints))).toBeLessThan(0.011)
  })
  it('grows evenly instead of from point to point', () => {
    const line = along([[0, 0], [2877, 0]], 40) // prettier-ignore
    const tip = (t: number) => Math.max(...drawn(line, partly([line], t)[1]).map(([x]) => x))
    for (let t = 0.3; t < 0.31; t += 0.0004) expect(tip(t + 0.0004) - tip(t)).toBeCloseTo(1.152, 2)
    expect(tip(1)).toBeCloseTo(2877, 2)
    const share = reached([line, line, line], 1000)
    expect(tip(share)).toBeCloseTo(1000, 2)
    expect(reached([line, line, line], -5)).toBe(0)
    expect(reached([line, line, line], 9999)).toBe(1)
  })
})

describe('LanePainter', () => {
  let waiting: FrameRequestCallback[] = []
  const frame = (now: number) => {
    const due = waiting
    waiting = []
    due.forEach((f) => f(now))
  }
  beforeEach(() => {
    waiting = []
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => waiting.push(f))
    vi.stubGlobal('cancelAnimationFrame', () => (waiting = []))
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    vi.stubGlobal('devicePixelRatio', 2)
    vi.stubGlobal(
      'Path2D',
      class {
        dots: Dot[] = []
        moveTo(x: number, y: number) {
          this.dots.push([x, y])
        }
        lineTo(x: number, y: number) {
          this.dots.push([x, y])
        }
        closePath() {}
      },
    )
  })
  afterEach(() => vi.unstubAllGlobals())
  function setup() {
    const fills: Dot[][] = []
    const pen = new Proxy(
      { fill: (path: { dots: Dot[] }) => void fills.push(path.dots) } as Record<string, unknown>,
      { get: (o, k: string) => o[k] ?? (() => {}) },
    )
    let allocated = 0
    const box = { width: 0, height: 0 }
    const canvas = new Proxy(box, {
      set(o, k: 'width' | 'height', v: number) {
        allocated++
        o[k] = v
        return true
      },
    })
    const lanes = new LanePainter(
      Object.assign(canvas, { getContext: () => pen }) as unknown as HTMLCanvasElement,
    )
    allocated = 0
    return { lanes, fills, box, allocations: () => allocated }
  }
  const row = (y: number) => [0, 1, 2].map((i) => along([[0, y + i * 50], [900, y + i * 50]], 40)) // prettier-ignore

  it('keeps its pixels when the size stays the same', () => {
    const { lanes, box, allocations } = setup()
    lanes.resize(1440, 900)
    expect(box).toMatchObject({ width: 2880, height: 1800 })
    lanes.resize(1440, 900)
    expect(allocations()).toBe(2)
  })
  it('rests after one frame and wakes once for several changes', () => {
    const { lanes, fills } = setup()
    lanes.show(row(100), null, 0)
    lanes.shine({ from: 0, to: 400, base: 0 })
    expect(waiting).toHaveLength(1)
    frame(16)
    expect(waiting).toHaveLength(0)
    expect(fills).toHaveLength(6)
    expect(fills[3]).toBe(fills[0])
  })
  it('starts a morph with its first frame, however late that is, and then rests', () => {
    const { lanes, fills } = setup()
    lanes.show(row(100), null, 0)
    frame(0)
    lanes.show(row(300), null, 800)
    fills.length = 0
    const top = () => fills.splice(0)[0][0][1]
    frame(5000)
    expect(top()).toBeCloseTo(80)
    frame(5400)
    expect(top()).toBeCloseTo(180)
    frame(5800)
    expect(top()).toBeCloseTo(280)
    expect(waiting).toHaveLength(0)
    expect(lanes.morphing).toBe(false)
  })
})
