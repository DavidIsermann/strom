import { expect, it } from 'vitest'
import { drawnFrames, locateIntervals } from '../tools/rides/timing.mjs'

// Only the active seconds and distance columns from the CSV are used.
const row = (t, m) => ['trainer', 'sample', '', String(t), '', '', '', '', '', String(m)]

it('counts skipped refreshes once across windows, including the last partial second', () => {
  const values = [...Array(499).fill(20), 33.3, 83.3, 16.7]
  const before = values.slice()
  const metrics = drawnFrames({ times: values, missed: [{ at: 14112, activeMs: 10097, ms: 83 }] })
  expect(values).toEqual(before)
  expect(metrics).toMatchObject({ intervals: 502, over20: 2, over33: 1, over50: 1, p99: 20, max: 83.3 })
  expect(metrics.windows).toEqual([
    { fromMs: 0, toMs: 10013, frames: 500, over20: 1, max: 33.3 },
    { fromMs: 10013, toMs: 10113, frames: 2, over20: 1, max: 83.3 },
  ])
  locateIntervals(metrics, [row(1, 1), row(10, 95), row(10.11, 96.1)])
  expect(metrics.windows[0]).toMatchObject({ fromM: 0, toM: 95 })
  expect(metrics.windows[1]).toMatchObject({ fromM: 95, toM: 96 })
  expect(metrics.missed[0]).toMatchObject({ startM: 95, endM: 96 })
})

it('locates the gap before rather than after a pause and clamps to the recorded section', () => {
  const metrics = drawnFrames({
    times: [500, 750, 31],
    missed: [
      { activeMs: 500, at: 500, ms: 500 },
      { activeMs: 1250, at: 30250, ms: 750 },
    ],
  })
  locateIntervals(metrics, [row(1, 8), row(1.25, 10)])
  expect(metrics.missed[0]).toMatchObject({ startM: 0, endM: 4 })
  expect(metrics.missed[1]).toMatchObject({ startM: 4, endM: 10 })
  expect(metrics.windows).toMatchObject([{ fromM: 0, toM: 10 }])
  expect(() => locateIntervals(metrics, [])).toThrow('Missing samples')
})

it('keeps reports finite if no frames were measured or a single long gap skips a window', () => {
  expect(drawnFrames({ times: [], missed: [] })).toMatchObject({ fps: 0, windows: [], max: 0 })
  const m = drawnFrames({ times: [22000, 16.7], missed: [{}] })
  expect(m.windows).toHaveLength(2)
  expect(m.windows[1]).toMatchObject({ fromMs: 22000, frames: 1 })
})
