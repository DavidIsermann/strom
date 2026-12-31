import { describe, it, expect } from 'vitest'
import { RideEngine, type RideFrame } from '../ride'
import type { Activity } from '../storage/journal'
import { circuits, type RouteId } from '../world/course'
import { climbs } from '../world/climbs'
import { completedAscents } from './ascents'
import { defaults } from './profile'

function ride(
  route: RouteId,
  startM: number,
  legs: [metres: number, powerW: number, duration?: number][],
): Activity {
  const engine = new RideEngine(defaults, () => 0)
  const samples: RideFrame[] = []
  for (const [distanceM, powerW, dt = 1] of legs) {
    engine.advance(dt, { powerW })
    if (dt === 1) samples.push({ ...engine.frame, distanceM })
  }
  const state = engine.snapshot(engine.samples.length)
  return {
    entry: {
      id: 'ascents',
      route,
      source: 'trainer',
      calibrated: true,
      startM,
      targetMinutes: 0,
      status: 'saved',
      startedAt: 1,
      updatedAt: 2,
      revision: 1,
      pauses: [{ at: 1, duration: 145 }],
      state: { ...state, frame: { ...state.frame, distanceM: legs.at(-1)?.[0] ?? 0 } },
    },
    samples,
  }
}

const course = circuits.havel
const willi = climbs(course)[1]
const span = willi.to - willi.from

describe('completed climbs', () => {
  it('uses the work and active time between crossings, including zero power, excluding pauses', () => {
    const saved = ride('havel', willi.from - 5, [
      [10, 300],
      [span - 5, 0],
      [span + 15, 150],
      [span + 30, 600],
    ])
    const before = JSON.stringify(saved)
    const [effort] = completedAscents(saved)
    expect(effort).toEqual({ climb: willi, metres: 5, seconds: 0.5, duration: 2, watts: 112.5 })
    expect(JSON.stringify(saved)).toBe(before)
  })
  it('includes a final partial second and selects the first arrival on a flat distance trace', () => {
    const saved = ride('havel', willi.from - 8, [
      [8, 420],
      [8, 0],
      [span + 4, 200],
      [span + 10, 180, 0.375],
    ])
    const [effort] = completedAscents(saved)
    expect(effort.seconds).toBe(1)
    expect(effort.duration).toBeCloseTo(2.25)
    expect(effort.watts).toBeCloseTo(245 / 2.25, 8)
    const [still] = completedAscents(
      ride('havel', willi.from, [
        [span, 100],
        [span, 125],
      ]),
    )
    expect(still.duration).toBe(1)
    expect(still.watts).toBeCloseTo(100)
  })
  it('omits incomplete ascents and does not turn a partial ascent into a full one at the lap seam', () => {
    expect(completedAscents(ride('havel', willi.from, []))).toEqual([])
    expect(completedAscents(ride('havel', willi.from, [[span - 0.01, 150]]))).toEqual([])
    expect(completedAscents(ride('havel', willi.from + 0.01, [[span, 150]]))).toEqual([])
    const both = completedAscents(ride('havel', willi.from + 2, [[course.length + span, 225]]))
    expect(both.filter((s) => s.climb === willi)).toHaveLength(1)
    expect(both.at(-1)?.metres).toBeCloseTo(course.length - 2)
  })
  it.each(Object.values(circuits))('orders repeated efforts from any start on $title', (circuit) => {
    const list = climbs(circuit)
    const legs: [number, number][] = []
    const length = 2 * circuit.length
    for (let m = 10; m < length; m += 10) legs.push([m, 178])
    legs.push([length, 178])
    if (circuit.id === 'seentour') {
      expect(completedAscents(ride(circuit.id, 1950, legs))).toEqual([])
      return
    }
    const saved = ride(circuit.id, list[1].from, legs)
    const efforts = completedAscents(saved)
    expect(efforts.map((s) => s.climb)).toEqual([...list.slice(1), ...list, list[0]])
    expect(efforts[0].seconds).toBe(0)
    for (const effort of efforts) {
      expect(effort.duration).toBeCloseTo((effort.climb.to - effort.climb.from) / 10, 6)
      expect(effort.watts).toBeCloseTo(178, 6)
    }
  })
})

it('credits the full Haxterberg from Rosentor but skips a partial start at the airfield', () => {
  const circuit = circuits.haxterberg
  const hill = climbs(circuit)[1]
  const airfield = circuit.splits.find((s) => s.name === 'Flugplatz Haxterberg')!.at
  const full = ride(circuit.id, hill.from, [[hill.to - hill.from, 200]])
  const partial = ride(circuit.id, airfield, [[hill.to - airfield, 200]])
  expect(completedAscents(full).map((a) => a.climb.name)).toEqual(['Haxterberg'])
  expect(completedAscents(partial)).toEqual([])
})
