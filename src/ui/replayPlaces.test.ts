import { expect, it } from 'vitest'
import { RideEngine } from '../ride'
import type { Activity } from '../storage/journal'
import { defaults } from '../training/profile'
import { review } from '../training/replay'
import { circuits } from '../world/course'
import { replayLaps, replayPlaces } from './replayPlaces'
import { routeStops } from './routeModel'

function play(route: keyof typeof circuits, startM: number, seconds: number) {
  const engine = new RideEngine(defaults, () => 0)
  engine.advance(seconds, { powerW: 160 })
  const activity: Activity = {
    entry: {
      id: 'spots',
      source: 'trainer',
      revision: 1,
      startedAt: 1,
      updatedAt: 2,
      route,
      startM,
      status: 'saved',
      targetMinutes: 0,
      calibrated: true,
      pauses: [{ at: 0.1, duration: 124 }],
      state: engine.snapshot(engine.samples.length),
    },
    samples: engine.samples.slice(),
  }
  return review(activity, defaults).playback
}

it('keeps the riding order across kilometre zero on every course', () => {
  for (const course of Object.values(circuits)) {
    const playback = play(course.id, course.length - 100, 50.7)
    const spots = replayPlaces(course, playback, 0)
    expect(spots[0]).toMatchObject({ along: 0, seconds: 0 })
    expect(spots[1].name).toBe(routeStops(course)[0].name)
    expect(spots[1].along).toBeCloseTo(100, 6)
    for (const [i, point] of spots.entries()) {
      if (i) expect(point.seconds).toBeGreaterThan(spots[i - 1].seconds)
      playback.seek(point.seconds)
      expect(playback.point().along).toBeCloseTo(point.along, 6)
    }
  }
})

it('offers only reached places in a partial lap, including a split reached after a manual start', () => {
  const { long } = circuits
  const marker = routeStops(long).find((s) => s.name === 'Rheinkilometer 759')!
  const here = play('long', marker.at - 20, 14.2)
  const spots = replayPlaces(long, here, 0)
  expect(spots).toHaveLength(2)
  expect(spots[1].name).toBe(marker.name)
  const early = play('long', marker.at - 20, 0.35)
  expect(replayPlaces(long, early, 0)).toHaveLength(1)
  expect(replayPlaces(long, early, 1)).toEqual([])
})

it('separates repeated visits when the ride begins exactly at a nonzero place', () => {
  const { city } = circuits
  const playback = play('city', 1538, 1450.3)
  expect(replayLaps(city, playback)).toBe(2)
  const first = replayPlaces(city, playback, 0)
  const last = replayPlaces(city, playback, 1)
  expect(first).toHaveLength(routeStops(city).length)
  expect(first[0]).toEqual({ name: 'Jachthafen', seconds: 0, along: 0 })
  expect(last[0].name).toBe('Jachthafen')
  expect(last[0].along).toBeCloseTo(city.length, 7)
  expect(last[0].seconds).toBeGreaterThan(first.at(-1)!.seconds)
  expect(last.length).toBeLessThan(first.length)
  expect(replayPlaces(city, playback, -1)).toEqual([])
})
