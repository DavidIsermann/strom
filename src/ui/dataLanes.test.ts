import { describe, expect, it } from 'vitest'
import { measure } from './lanes'
import {
  barHeight,
  closeAxis,
  columnAt,
  columns,
  dataBands,
  gaps,
  laneRows,
  targetBands,
  targetLimits,
  zeroAxis,
} from './dataLanes'

const target = { min: 121, max: 139 }
const values = (axis: ReturnType<typeof zeroAxis>) =>
  axis.ticks.map((t) => Number(t.text.replace('.', '')))

describe('axes', () => {
  it('reads 118 to 141 bpm on round ticks', () => {
    expect(values(closeAxis([118, 130, 141], 50, target)!)).toEqual([100, 110, 120, 130, 140, 150])
  })
  it.each([
    [[130, 130], undefined],
    [[118, 141], undefined],
    [[62, 68], target],
    [[180, 193], target],
    [[60, 185], target],
    [[100, 150], target],
    [[4, 9], undefined],
    [[40, 254.5], { min: 1, max: 255 }],
  ])('keeps %j and the limits %j within at least 50 bpm', (numbers, band) => {
    const axis = closeAxis(numbers, 50, band)!
    const all = [...numbers, ...(band ? [band.min, band.max] : [])]
    expect(axis.bottom).toBeGreaterThanOrEqual(0)
    expect(axis.bottom).toBeLessThanOrEqual(Math.min(...all))
    expect(axis.bottom + axis.range).toBeGreaterThanOrEqual(Math.max(...all))
    expect(axis.range).toBeGreaterThanOrEqual(50)
    const step = axis.range / (axis.ticks.length - 1)
    expect([10, 20, 25, 50, 100]).toContain(step)
    expect(axis.ticks.length).toBeLessThanOrEqual(6)
  })
  it('includes zero everywhere else, and negative grades below it', () => {
    expect(values(zeroAxis([118, null, 141]))).toEqual([0, 40, 80, 120, 160])
    expect(zeroAxis([-4, 8]).bottom).toBeLessThan(0)
    expect(closeAxis([null, null], 50)).toBeUndefined()
  })
})

describe('columns', () => {
  it('averages long rides, stretches short ones and keeps parts without a measurement empty', () => {
    const ride = (numbers: (number | null)[]) =>
      numbers.map((value, i) => ({ x: (i + 1) / numbers.length, value }))
    expect(columns(ride([100, 200, 0, 0, null, null, null, 50]), 4)).toEqual([150, 0, null, 50])
    expect(columns(ride([10, null]), 4)).toEqual([10, 10, null, null])
    expect(gaps([1, null, null, 2, null])).toEqual([
      { from: 0.2, to: 0.6 },
      { from: 0.8, to: 1 },
    ])
  })
  it('interpolates between neighbours but never across a gap', () => {
    expect(columnAt([0, 10], 0.5)).toBe(5)
    expect(columnAt([0, 10], 0)).toBe(0)
    expect(columnAt([4, null, 8], 0.5)).toBeNull()
  })
})

describe('target bands', () => {
  const span = (from: number, to: number, min: number, max: number) => ({
    from,
    to,
    target: { min, max },
  })
  it('ends every band with its own part and leaves parts without a target free', () => {
    const bands = targetBands(
      [span(0, 20, 120, 130), span(50, 70, 110, 118), span(70, 80, 140, 155)],
      100,
    )
    expect(bands).toEqual([
      { from: 0, to: 0.2, min: 120, max: 130 },
      { from: 0.5, to: 0.7, min: 110, max: 118 },
      { from: 0.7, to: 0.8, min: 140, max: 155 },
    ])
    expect(targetLimits(bands)).toEqual({ min: 110, max: 155 })
  })
  it('joins only the same target without a break', () => {
    const joined = targetBands([span(0, 20, 120, 130), span(20, 50, 120, 130)], 50)
    expect(joined).toEqual([{ from: 0, to: 1, min: 120, max: 130 }])
    const broken = [span(0, 20, 120, 130), span(21, 50, 120, 130)]
    expect(targetBands(broken, 50)).toHaveLength(2)
    expect(targetBands([span(0, 20, 120, 130), span(20, 50, 120, 131)], 50)).toHaveLength(2)
  })
  it('stays within the ride and draws nothing without a duration', () => {
    expect(targetBands([span(5, 12, 120, 130)], 10)).toEqual([{ from: 0.5, to: 1, min: 120, max: 130 }])
    expect(targetBands([span(0, 0, 120, 130), span(12, 15, 120, 130)], 10)).toEqual([])
    expect(targetLimits([])).toBeUndefined()
  })
  it('fits all targets on one axis, even where the pulse never came close', () => {
    const limits = targetLimits(targetBands([span(0, 5, 95, 105), span(5, 9, 165, 178)], 10))
    const axis = closeAxis([128, 131], 50, limits)!
    expect(axis.bottom).toBeLessThanOrEqual(95)
    expect(axis.bottom + axis.range).toBeGreaterThanOrEqual(178)
  })
})

describe('lanes', () => {
  it.each([
    [1600, 900],
    [390, 844],
  ])('gives the chosen lane the most room at %i × %i without leaving its frame', (width, height) => {
    const size = measure(width, height)
    for (const big of [0, 1, 2]) {
      const rows = laneRows(size, big, 300 * size.u, height - 200 * size.u)
      expect(rows.bases[2]).toBeCloseTo(rows.base)
      expect(rows.bases[0] - rows.heights[0]).toBeGreaterThanOrEqual(rows.top - 1)
      rows.heights.forEach((h, lane) => lane !== big && expect(h).toBeLessThan(rows.heights[big]))
    }
  })
  it('keeps the lower edge straight and raises only the ridden part', () => {
    const size = measure(1600, 900)
    const rows = laneRows(size, 0, 200, 700)
    const bars = [{ from: 600, to: 640 }]
    const [first] = dataBands(size, rows, (lane, x) => (lane ? 0 : barHeight(bars, [100], x, 4)))
    const ys = Array.from(first.left).filter((_, i) => i % 2)
    expect(Math.min(...ys)).toBeCloseTo(rows.bases[0] - 109)
    expect(Math.max(...ys)).toBeCloseTo(rows.bases[0] - 9)
    expect(new Set(Array.from(first.right).filter((_, i) => i % 2)).size).toBe(1)
  })
})
