import { it, expect } from 'vitest'
import type { RideFrame } from '../ride'
import { distanceSplits, bestSplit } from './splits'
import { circuits } from '../world/course'

function track(...points: [number, number, number][]): RideFrame[] {
  return points.map(([seconds, distanceM, workKj]) => ({ seconds, distanceM, workKj }) as RideFrame)
}

it('splits the boundary second and conserves active time and work, including a partial end', () => {
  const samples = track([99, 990, 19.8], [100, 1010, 20.2], [160, 2000, 29.8], [160.3, 2003, 29.83])
  const prior = JSON.stringify(samples)
  const sections = distanceSplits(samples, 1000)
  expect(sections).toHaveLength(3)
  expect(sections[0]).toMatchObject({ duration: 99.5, complete: true, startSeconds: 0, distanceM: 1000 })
  expect(sections[0].watts).toBeCloseTo(20000 / 99.5)
  expect(sections[0].speedKmh).toBeCloseTo(3600 / 99.5)
  expect(sections[1].duration).toBeCloseTo(60.5)
  expect(sections[1].watts).toBeCloseTo(9800 / 60.5)
  expect(sections[2]).toMatchObject({ complete: false, fromM: 2000, startSeconds: 160, distanceM: 3 })
  expect(sections[2].watts).toBeCloseTo(100)
  expect(sections.reduce((sum, s) => sum + s.duration, 0)).toBeCloseTo(160.3)
  expect(sections.reduce((sum, s) => sum + s.duration * s.watts, 0)).toBeCloseTo(29830)
  expect(bestSplit(sections)).toBe(1)
  expect(JSON.stringify(samples)).toBe(prior)
})

it('counts whole circuits from the personal start and uses first arrival when the bike stops', () => {
  const length = circuits.long.length
  const samples = track(
    [3920, length, 666.4],
    [3960, length, 666.4],
    [7850, length * 2, 1347.15],
    [7864, length * 2, 1347.15],
  )
  const sections = distanceSplits(samples, length)
  expect(sections).toHaveLength(2)
  expect(sections.map((s) => s.duration)).toEqual([3920, 3930])
  expect(sections[1].fromM).toBe(length)
  expect(bestSplit(sections)).toBe(0)
})

it('does not present a short end, a single full interval or a rounded tie as fastest', () => {
  const laps = distanceSplits(track([125, 1000, 25], [250.4, 2000, 43], [270, 2250, 43]), 1000)
  expect(bestSplit(laps)).toBe(-1)
  expect(bestSplit(laps.slice(1))).toBe(-1)
  expect(laps.at(-1)?.watts).toBe(0)
  expect(bestSplit(distanceSplits(track([1, 0, 0], [12, 120, 1.9]), 1000))).toBe(-1)
})

it('handles custom starts, a crossing during the last fractional second and exact finishes', () => {
  const length = circuits.havel.length
  const split = distanceSplits(track([1821, length - 1, 300], [1821.2, length, 300.04]), length)
  expect(split).toHaveLength(1)
  expect(split[0]).toMatchObject({ duration: 1821.2, complete: true })
  const exact = distanceSplits(track([200, length, 10], [400, 2 * length + 1e-8, 20]), length)
  expect(exact).toHaveLength(2)
})

it('returns no made-up times for invalid or empty measurements', () => {
  expect(distanceSplits([], 1000)).toEqual([])
  expect(distanceSplits(track([5, 0, 0]), 1000)).toEqual([])
  for (const step of [NaN, 0, -1, Infinity, Number.MIN_VALUE])
    expect(distanceSplits(track([52, 700, 17]), step)).toEqual([])
})
