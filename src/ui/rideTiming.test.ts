import { expect, it } from 'vitest'
import { RideTiming } from './rideTiming'

it('counts whole seconds consistently on a 60 Hz display, with a bounded recent history', () => {
  const meter = new RideTiming('first', 'city', 900)
  for (let i = 0; i <= 60 * 65 + 15; i++) meter.draw(2250 + i * (1000 / 60), i / 6)
  const report = meter.snapshot()!
  expect(report.recent).toEqual(Array(60).fill(60))
  expect(report.fps).toBeCloseTo(60, 8)
  expect(report.maxMs).toBeCloseTo(1000 / 60, 8)
  expect(report.over50).toBe(0)
  expect(report.seconds).toBe(65)
})

it('preserves the place of a slowdown from a custom start and uses measured elapsed time', () => {
  const meter = new RideTiming('lap', 'long', 24500)
  meter.draw(130, 100)
  for (let i = 1; i <= 40; i++) meter.draw(130 + i * 20, 100 + i / 10)
  meter.draw(1130, 105)
  expect(meter.snapshot()).toMatchObject({
    id: 'lap',
    route: 'long',
    seconds: 1,
    recent: [41],
    fps: 41,
    maxMs: 200,
    over50: 1,
    distanceM: 105,
    positionM: 24605,
  })
  for (let i = 1; i <= 25; i++) meter.draw(1130 + i * 40, 105 + i / 10)
  expect(meter.snapshot()!.recent).toEqual([41, 25])
  expect(meter.snapshot()!.fps).toBe(33)
  expect(meter.snapshot()!.positionM).toBe(24605)
})

it('excludes pauses, loading, review and hidden intervals without losing the partial second', () => {
  const meter = new RideTiming('ride', 'north', 0)
  for (let i = 0; i <= 15; i++) meter.draw(i * 20, i)
  meter.suspend()
  meter.suspend()
  expect(meter.snapshot()).toBeUndefined()
  for (let i = 0; i <= 35; i++) meter.draw(89000 + i * 20, i + 15)
  expect(meter.snapshot()).toMatchObject({ seconds: 1, recent: [50], fps: 50, maxMs: 20, over50: 0 })
  const next = new RideTiming('next', 'north', 120)
  next.draw(90000, 0)
  expect(next.snapshot()).toBeUndefined()
})

it('retains seconds with no frames, including a gap longer than the entire chart', () => {
  const meter = new RideTiming('ride', 'havel', 0)
  meter.draw(0, 0)
  meter.draw(1000, 3)
  meter.draw(4200, 18)
  meter.draw(5000, 21)
  expect(meter.snapshot()!.recent).toEqual([1, 0, 0, 0, 2])
  meter.draw(86000, 30)
  expect(meter.snapshot()!.recent).toEqual([...Array(59).fill(0), 1])
  meter.draw(86016, 31)
  expect(meter.snapshot()!.recent).toEqual([...Array(59).fill(0), 1])
  expect(meter.snapshot()!.over50).toBe(4)
})

it('ignores repeated or invalid frame timestamps and matches the renderer gap threshold', () => {
  const meter = new RideTiming('ride', 'city', 0)
  for (let i = 0; i <= 20; i++) {
    meter.draw(i * 50.5, 0)
    meter.draw(i * 50.5, 0)
    meter.draw(i * 50.5 - 1, 0)
    meter.draw(NaN, 0)
  }
  expect(meter.snapshot()).toMatchObject({ recent: [19], maxMs: 50.5, over50: 0 })
  meter.draw(1060.6, 4)
  expect(meter.snapshot()!.over50).toBe(1)
})
