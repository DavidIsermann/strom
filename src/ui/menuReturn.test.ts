import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LanePainter, along, type Band } from './lanes'
import { handOver, settle, takeBack } from './menuReturn'

type Dot = [number, number]
let waiting: FrameRequestCallback[] = []
let still = false
const frame = (now: number) => {
  const due = waiting
  waiting = []
  due.forEach((f) => f(now))
}
beforeEach(() => {
  waiting = []
  still = false
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => waiting.push(f))
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void waiting.splice(id - 1, 1))
  vi.stubGlobal('matchMedia', () => ({ matches: still }))
  vi.stubGlobal(
    'Path2D',
    class {
      dots: Dot[] = []
      moveTo(...dot: Dot) {
        this.dots.push(dot)
      }
      lineTo(...dot: Dot) {
        this.dots.push(dot)
      }
      closePath() {}
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

function easel() {
  const tops: number[] = []
  const pen = new Proxy(
    { fill: (path: { dots: Dot[] }) => void tops.push(path.dots[0][1]) } as Record<string, unknown>,
    { get: (o, k: string) => o[k] ?? (() => {}) },
  )
  const canvas = { width: 0, height: 0, getContext: () => pen } as unknown as HTMLCanvasElement
  /** Upper edge of the first lane in the last frame. */
  return { canvas, top: () => tops.splice(0).at(-3) }
}
const row = (y: number): Band[] =>
  [0, 1, 2].map((lane) =>
    along(
      [
        [0, y + lane * 50],
        [900, y + lane * 50],
      ],
      40,
    ),
  )

function setup() {
  const home = easel()
  const painter = new LanePainter(home.canvas)
  const lanes = { painter, shape: row(620), light: null }
  painter.show(lanes.shape, null, 0)
  frame(0)
  home.top()
  /** Opens the other page as useLanePage and RoutePage do. */
  const open = () => {
    const other = easel()
    handOver(lanes)
    const page = new LanePainter(other.canvas)
    page.show(row(120), null, 850)
    return { page, top: other.top }
  }
  return { home, lanes, open }
}

it('moves the lanes both ways on every change, not only on the first', () => {
  const { home, lanes, open } = setup()
  for (let round = 0; round < 3; round++) {
    const start = 10_000 * (round + 1)
    const { page, top } = open()
    frame(start)
    expect(top()).toBeCloseTo(600)
    frame(start + 425)
    expect(top()).toBeCloseTo(350)
    frame(start + 850)
    expect(top()).toBeCloseTo(100)
    home.top()
    page.stop()
    takeBack(lanes, home.canvas)
    frame(start + 2000)
    expect(home.top()).toBeCloseTo(100)
    frame(start + 2350)
    expect(home.top()).toBeCloseTo(350)
    frame(start + 2700)
    expect(home.top()).toBeCloseTo(600)
    expect(waiting).toHaveLength(0)
  }
})

it('turns around in the middle of a change without a jump', () => {
  const { home, lanes, open } = setup()
  const { page, top } = open()
  frame(1000)
  frame(1425)
  expect(top()).toBeCloseTo(350)
  page.stop()
  takeBack(lanes, home.canvas)
  home.top()
  frame(1430)
  expect(home.top()).toBeCloseTo(350)
  frame(1780)
  const midway = home.top()!
  expect(midway).toBeCloseTo(475)
  // The next page starts there too, and the start page rests behind it.
  const again = open()
  frame(1790)
  expect(again.top()).toBeCloseTo(midway)
  expect(home.top()).toBeCloseTo(600)
  expect(lanes.painter.morphing).toBe(false)
  frame(2640)
  expect(again.top()).toBeCloseTo(100)
  expect(lanes.shape[0].left[1]).toBeCloseTo(600)
})

it('leaves the lanes to a swipe that begins while they return', () => {
  const { home, lanes, open } = setup()
  open().page.stop()
  takeBack(lanes, home.canvas)
  const swipe = vi.fn(() => null)
  lanes.painter.live = swipe
  frame(1000)
  expect(swipe).not.toHaveBeenCalled()
  settle(lanes)
  frame(1016)
  expect(swipe).toHaveBeenCalledOnce()
  expect(home.top()).toBeCloseTo(600)
})

it('shows the resting lanes at once with reduced motion', () => {
  still = true
  const { home, lanes, open } = setup()
  const { page, top } = open()
  frame(1000)
  expect(top()).toBeCloseTo(100)
  home.top()
  page.stop()
  takeBack(lanes, home.canvas)
  frame(2000)
  expect(home.top()).toBeCloseTo(600)
  expect(waiting).toHaveLength(0)
})
