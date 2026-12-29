import { describe, expect, it } from 'vitest'
import { RideEngine, type RideFrame } from '../ride'
import { circuits, limitFrom, type Circuit } from '../world/course'
import {
  FinishPosition,
  finishRoad,
  fixing,
  recordedFinish,
  type FinishFrame,
  type FinishPlace,
  type FinishPlan,
} from './finishPosition'

const time = (targetMinutes: number, startM = 0): FinishPlan => ({ startM, targetKm: 0, targetMinutes })

interface Seen extends FinishFrame {
  place: FinishPlace | null
}

/** Rides at the given speeds, one per second. */
function speeds(plan: FinishPlan, seconds: number, speed: (t: number) => number) {
  const finish = new FinishPosition(plan)
  const seen: Seen[] = []
  let distanceM = 0
  for (let t = 1; t <= seconds; t++) {
    const speedMps = speed(t)
    distanceM += speedMps
    const frame = { seconds: t, distanceM, speedMps }
    finish.update(frame)
    seen.push({ ...frame, place: finish.place })
  }
  return { finish, seen }
}

/** The real physics on a real course. Every picture shows the state after the last completed second. */
function ride(
  course: Circuit,
  plan: FinishPlan,
  seconds: number,
  hz: number,
  watts: (t: number, place: FinishPlace | null) => number,
  crashAt?: number,
) {
  const gradeAt = (d: number) => course.gradeAt(plan.startM + d)
  let engine = new RideEngine({ ftp: 220, weightKg: 75, bikeKg: 9 }, gradeAt)
  const road = { gradeAt: course.gradeAt, massKg: 84 }
  let finish = new FinishPosition(plan, road)
  const seen: Seen[] = []
  let read = 0
  for (let i = 0; i < seconds * hz; i++) {
    if (i === crashAt! * hz) {
      // As recovered from the journal: new objects, only the recorded data are left.
      engine = RideEngine.restore(JSON.parse(JSON.stringify(engine.snapshot())), gradeAt)
      finish = new FinishPosition(plan, road)
      read = 0
      while (read < engine.samples.length) finish.update(engine.samples[read++])
    }
    const powerW = Math.max(0, watts(i / hz, finish.place))
    const { seconds: at, distanceM, speedMps } = engine.advance(1 / hz, { powerW })
    while (read < engine.samples.length) finish.update(engine.samples[read++])
    seen.push({ seconds: at, distanceM, speedMps, place: finish.place })
  }
  return { finish, seen, road, samples: engine.samples as readonly RideFrame[] }
}

/** The line appears once, within its window and ahead of the rider, and never moves or vanishes. */
function expectCalm(plan: FinishPlan, seen: readonly Seen[]) {
  const first = seen.find((s) => s.place)
  if (!first) return
  const { line, since } = first.place!
  const left = plan.targetMinutes * 60 - since
  expect(left).toBeGreaterThanOrEqual(fixing.seconds.min)
  expect(left).toBeLessThanOrEqual(fixing.seconds.max)
  const metres = line - plan.startM - first.distanceM
  // The picture can be a few centimetres past the completed second.
  expect(metres).toBeGreaterThan(fixing.metres.min - 1)
  expect(metres).toBeLessThanOrEqual(fixing.metres.max)
  for (const s of seen) expect(s.place).toBe(s.seconds < first.seconds ? null : first.place)
}

/** Seconds between the end of the time and the crossing of the line, negative if it is crossed early. */
function delay(plan: FinishPlan, seen: readonly Seen[], line: number) {
  const crossed = seen.find((s) => plan.startM + s.distanceM >= line)
  return crossed ? crossed.seconds - plan.targetMinutes * 60 : Infinity
}

/** Repeatable numbers from 0 to 1. */
function random(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647
}

describe('distance goal', () => {
  it('has its exact place from the start, over several laps and whatever the speed', () => {
    const plan = { startM: 4200, targetKm: 31.5, targetMinutes: 0 }
    expect(31.5).toBeGreaterThan((3 * circuits.city.length) / 1000)
    const { finish, seen } = speeds(plan, 5000, (t) => (t % 300 < 60 ? 0 : 9))
    expect(finish.place).toEqual({ line: 35_700, since: 0 })
    expect(new Set(seen.map((s) => s.place)).size).toBe(1)
    finish.update({ seconds: 0, distanceM: 0, speedMps: 0 })
    expect(finish.place).toBe(seen[0].place)
    expect(recordedFinish(plan, seen)).toEqual({ line: 35_700, since: 0 })
  })
  it('outranks a time goal, and without any goal there is nothing', () => {
    expect(new FinishPosition({ ...time(5), targetKm: 1 }).place).toEqual({ line: 1000, since: 0 })
    expect(speeds(time(0), 100, () => 7).finish.place).toBeNull()
  })
})

describe('time goal', () => {
  it('is met to the metre at a constant speed, after one minute and after several laps', () => {
    for (const minutes of [1, 2, 5, 20, 90])
      for (const speed of [3, 5, 7, 11, 16]) {
        const plan = time(minutes, 8000)
        const { finish, seen } = speeds(plan, minutes * 60 + 5, () => speed)
        expectCalm(plan, seen)
        expect(finish.place!.line).toBeCloseTo(8000 + minutes * 60 * speed, 6)
      }
    expect(speeds(time(90, 8000), 5400, () => 11).finish.place!.line).toBeGreaterThan(
      8000 + 3 * circuits.city.length,
    )
  })

  it('waits for the metres when fast and for the seconds when slow', () => {
    const left = (speed: number) =>
      600 - speeds(time(10), 600, () => speed).seen.find((s) => s.place)!.seconds
    expect(left(5)).toBe(fixing.seconds.max)
    expect(left(12)).toBe(fixing.metres.max / 12)
  })

  it('offers no line at rest, at walking pace, while setting off or while the speed jumps', () => {
    const none = (speed: (t: number) => number) =>
      expect(speeds(time(5), 400, speed).finish.place).toBeNull()
    none(() => 0)
    none(() => 1.5)
    // Stops half a minute before the end and stays there.
    none((t) => (t < 270 ? 7 : 0))
    // Sets off too late to say anything about the end.
    none((t) => (t < 292 ? 0 : Math.min(7, t - 291)))
    none((t) => (t % 4 < 2 ? 3 : 11))
  })

  it('waits until the speed is calm again after a stop', () => {
    const plan = time(10)
    const { seen, finish } = speeds(plan, 640, (t) => (t > 550 && t < 580 ? 0 : 7))
    expectCalm(plan, seen)
    expect(finish.place!.since).toBeGreaterThanOrEqual(586)
    expect(Math.abs(delay(plan, seen, finish.place!.line))).toBeLessThanOrEqual(2)
  })

  it('leaves the line in place when the rider stops, sprints or runs out of time', () => {
    const plan = time(10)
    const { place } = speeds(plan, 600, () => 7).finish
    for (const later of [0, 3, 16]) {
      const { seen } = speeds(plan, 900, (t) => (t <= place!.since ? 7 : later))
      expectCalm(plan, seen)
      expect(seen.at(-1)!.place).toEqual(place)
    }
  })

  it('never fixes a line at, after or right before the end of the time', () => {
    for (const from of [595, 599, 600, 601, 700]) {
      const finish = new FinishPosition(time(10))
      for (let t = from - 6; t < from + 60; t++)
        finish.update({ seconds: t, distanceM: 7 * t, speedMps: 7 })
      expect(finish.place).toBeNull()
    }
  })

  it('ignores pauses, repeated or broken frames and parts of a second', () => {
    const plan = time(10)
    const { seen, finish: plain } = speeds(plan, 600, () => 7)
    const finish = new FinishPosition(plan)
    for (const s of seen) {
      finish.update({ seconds: NaN, distanceM: 0, speedMps: 0 })
      for (let i = 0; i < 3; i++) finish.update(s)
      finish.update({ seconds: s.seconds + 0.4, distanceM: s.distanceM + 99, speedMps: 0 })
      expect(finish.place).toEqual(s.place)
    }
    expect(finish.place).toEqual(plain.place)
  })

  it('starts afresh after a rewind and keeps rides apart', () => {
    const plan = time(1)
    const { finish, seen } = speeds(plan, 60, () => 7)
    // Still the same ride after the moment of fixing.
    const { place } = finish
    finish.update(seen[place!.since])
    expect(finish.place).toBe(place)
    for (const seconds of [0, 1 / 60, 0.25, 1, 30]) {
      for (const s of seen) finish.update(s)
      finish.update({ seconds, distanceM: 5 * seconds, speedMps: 5 })
      expect(finish.place).toBeNull()
    }
    // Also if the ride before ended without a line.
    const next = new FinishPosition(plan)
    for (const s of seen.slice(0, 40)) next.update(s)
    for (const s of speeds(plan, 60, () => 5).seen) next.update(s)
    expect(next.place!.line).toBeCloseTo(300, 6)
  })
})

describe('with the physics of the ride', () => {
  /** Watts from second to second for a ride of `end` seconds, as in the independent review. */
  type Effort = (end: number, between: (a: number, b: number) => number) => (t: number) => number
  const efforts: Record<string, Effort> = {
    steady: (_, between) => {
      const base = between(120, 230)
      return () => base
    },
    intervals: (_, between) => {
      const length = between(30, 120)
      const shift = between(0, 200)
      return (t) => (Math.floor((t + shift) / length) % 2 ? 270 : 110)
    },
    'final sprint': (end, between) => {
      const at = end - between(30, 90)
      return (t) => (t > at ? 375 : 165)
    },
    'easing off': (end, between) => {
      const at = end - between(20, 150)
      return (t) => (t > at ? 80 : 195)
    },
    'drink break': (end, between) => {
      const at = end - between(10, 150)
      const length = between(10, 40)
      return (t) => (t > at && t < at + length ? 0 : 175)
    },
    stopping: (end, between) => {
      const at = end - between(5, 120)
      return (t) => (t > at ? 0 : 175)
    },
  }

  it.each(Object.entries(efforts))('meets the end of the time: %s', (name, effort) => {
    const next = random(11)
    const between = (a: number, b: number) => a + (b - a) * next()
    const metres: number[] = []
    let inTime = 0
    const rides = 60
    for (let k = 0; k < rides; k++) {
      const course = Object.values(circuits)[k % 4]
      const minutes = [1, 2, 5][k % 3]
      const plan = time(minutes, next() * course.length)
      const watts = effort(minutes * 60, between)
      let noise = 0
      const { finish, seen, road, samples } = ride(course, plan, minutes * 60 + 60, 1, (t) => {
        noise = 0.9 * noise + between(-9, 9)
        return watts(t) && watts(t) + noise
      })
      expectCalm(plan, seen)
      expect(recordedFinish(plan, samples, road)).toEqual(finish.place)
      if (!finish.place) continue
      metres.push(Math.abs(finish.place.line - plan.startM - seen[minutes * 60 - 1].distanceM))
      if (Math.abs(delay(plan, seen, finish.place.line)) <= 5) inTime++
    }
    metres.sort((a, b) => a - b)
    // Who stops may go without a line. Everyone else gets one, up to a rare climb at walking pace.
    expect(metres.length / rides).toBeGreaterThan(name === 'stopping' ? 0.3 : 0.85)
    expect(inTime / metres.length).toBeGreaterThan(0.93)
    expect(metres[metres.length >> 1]).toBeLessThan(5)
    if (name === 'steady') {
      expect(inTime).toBe(metres.length)
      expect(metres.at(-1)).toBeLessThan(20)
    }
  })

  it('misses by little more than a hundred metres if the power jumps as soon as the line shows', () => {
    for (const course of Object.values(circuits))
      for (const before of [120, 200])
        for (const after of [0, 450, 1000])
          for (let k = 0; k < 4; k++) {
            const plan = time(3, (k / 4) * course.length)
            const { finish, seen } = ride(course, plan, 180, 1, (_, place) => (place ? after : before))
            expectCalm(plan, seen)
            if (!finish.place) continue
            const off = finish.place.line - plan.startM - seen.at(-1)!.distanceM
            expect(Math.abs(off)).toBeLessThan(125)
          }
  })

  it('gives the same line at 4, 30 and 60 Hz, after a recovery and in the replay', () => {
    const plan = time(2, 7000)
    const watts = (t: number) => (Math.floor(t / 40) % 2 ? 230 : 150)
    const places = [4, 30, 60].map((hz) => {
      const { finish, seen, road, samples } = ride(circuits.city, plan, 130, hz, watts)
      expectCalm(plan, seen)
      const { since } = finish.place!
      for (const crash of [10, since - 2, since - 0.5, since, since + 1, 125])
        expect(ride(circuits.city, plan, 130, hz, watts, crash).finish.place).toEqual(finish.place)
      expect(recordedFinish(plan, samples, road)).toEqual(finish.place)
      return finish.place!
    })
    // The physics itself differs by a few centimetres between the frame rates.
    const lines = places.map((p) => p.line)
    expect(new Set(places.map((p) => p.since)).size).toBe(1)
    expect(Math.max(...lines) - Math.min(...lines)).toBeLessThan(1)
  })

  it('has no line for a ride abandoned before it was fixed', () => {
    const plan = time(10)
    const { samples } = ride(circuits.city, plan, 580, 1, () => 170)
    expect(recordedFinish(plan, samples)).toBeNull()
    expect(recordedFinish(plan, [])).toBeNull()
  })
})

describe('the last climb of a timed ride', () => {
  for (const [id, startM, powerW, massKg] of [
    ['havel', 15800, 130, 83],
    ['havel', 16260, 210, 98],
    ['city', 8500, 115, 67],
    ['long', 20475, 170, 75],
    ['north', 12929, 225, 95],
  ] as const) {
    it(`follows the grade on ${id} from metre ${startM} and restores the same line`, () => {
      const plan = time(1, startM)
      const { gradeAt } = circuits[id]
      const road = { massKg, gradeAt }
      const engine = new RideEngine({ ftp: 220, weightKg: massKg - 8, bikeKg: 8 }, (d) =>
        gradeAt(startM + d),
      )
      const marker = new FinishPosition(plan, road)
      const placed = []
      for (let t = 0; t < 60 * 30; t++) {
        engine.advance(1 / 30, { powerW })
        if (marker.consume(engine.samples)) placed.push(marker.place!)
      }
      expect(placed).toHaveLength(1)
      const [finish] = placed
      expect(finish.since).toBeGreaterThanOrEqual(44)
      expect(finish.since).toBeLessThanOrEqual(54)
      expect(Math.abs(finish.line - startM - engine.frame.distanceM)).toBeLessThan(0.5)
      const before = JSON.parse(JSON.stringify(engine.samples.slice(0, finish.since)))
      expect(recordedFinish(plan, before, road)).toEqual(finish)
      expect(recordedFinish(plan, engine.samples, road)).toEqual(finish)
    })
  }
})

it('expects the rider to brake before the bends of the Haxterberg', () => {
  const course = circuits.haxterberg
  const road = finishRoad(course, { weightKg: 75, bikeKg: 9 })
  // Starts spread over the descents, where the forecast used to run up to 40 m too far.
  for (const startM of [5700, 6000, 6300, 8300, 8500, 8700]) {
    const engine = new RideEngine(
      { ftp: 220, weightKg: 75, bikeKg: 9 },
      (d) => course.gradeAt(startM + d),
      limitFrom(course, startM),
    )
    for (const targetMinutes of [1, 1.5, 2]) {
      while (engine.samples.length < targetMinutes * 60) engine.advance(1, { powerW: 177 })
      const samples = engine.samples.slice(0, targetMinutes * 60)
      const place = recordedFinish({ startM, targetKm: 0, targetMinutes }, samples, road)
      if (place) expect(Math.abs(place.line - startM - samples.at(-1)!.distanceM)).toBeLessThan(0.5)
    }
  }
})
