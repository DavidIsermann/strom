import { describe, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { FADE_MS, Follow, gap, PREDICT_S, SILENT_MS, SNAP_M } from './follow'
import { courseLength, type Position } from './protocol'

const at = (distanceM: number, patch: Partial<Position> = {}): Position => ({
  v: 1,
  from: 'somebody',
  type: 'position',
  seq: 0,
  courseM: courseLength('city'),
  route: 'city',
  distanceM,
  speedMps: 8,
  phase: 'riding',
  leg: 1,
  ...patch,
})
const still = { speedMps: 0, phase: 'paused' } as const

describe('gap along the round', () => {
  it.each(Object.values(circuits))('crosses the seam of $title in both directions', ({ length }) => {
    expect(gap(7, length - 7.87, length)).toBeCloseTo(14.87)
    expect(gap(length - 7.87, 7, length)).toBeCloseTo(-14.87)
    expect(gap(3 * length + 40, 10, length)).toBeCloseTo(30)
    expect(gap(10, 2 * length + 40, length)).toBeCloseTo(-30)
    expect(Math.abs(gap(length / 2, 0, length))).toBeCloseTo(length / 2)
    expect(gap(length / 2 - 1, 0, length)).toBeCloseTo(length / 2 - 1)
    expect(gap(length / 2 + 1, 0, length)).toBeCloseTo(1 - length / 2)
  })

  it('ignores where and when somebody started', () => {
    expect(gap(1872 + 28, 0 + 1900, circuits.city.length)).toBeCloseTo(0)
  })
})

describe('the way between two messages', () => {
  it('rides on for two seconds and then waits', () => {
    const follow = new Follow()
    follow.place(at(100), 1000)
    expect(follow.distance(1500)).toBeCloseTo(104)
    expect(follow.figure(1500)).toMatchObject({ moving: true, speedMps: 8 })
    expect(follow.distance(1000 + PREDICT_S * 1000)).toBeCloseTo(116)
    expect(follow.distance(4500)).toBeCloseTo(116)
    expect(follow.figure(4500)).toMatchObject({ moving: false, speedMps: 0, opacity: 1 })
  })

  it('passes the seam without a jump', () => {
    const { length } = circuits.city
    const follow = new Follow()
    let before = length - 10
    follow.place(at(before), 0)
    for (let t = 50; t <= 3000; t += 50) {
      if (t % 250 === 0) follow.place(at(length - 10 + (8 * t) / 1000), t)
      const now = follow.distance(t)
      expect(now - before).toBeCloseTo(0.4)
      before = now
    }
    expect(before).toBeGreaterThan(length)
  })

  it.each([-20, -3, 3, 20])('settles an error of %d m without rolling backwards', (error) => {
    const follow = new Follow()
    follow.place(at(100), 0)
    let truth = 100 + error
    let before = 100
    for (let t = 0; t <= 12_000; t += 50) {
      if (t % 250 === 0) follow.place(at(truth), t)
      const now = follow.distance(t)
      expect(now).toBeGreaterThanOrEqual(before - 1e-9)
      if (t === 0) expect(now).toBeCloseTo(100)
      before = now
      truth += 0.4
    }
    expect(before).toBeCloseTo(truth - 0.4, 1)
  })

  it('does not depend on how often it is read', () => {
    const [often, once] = [new Follow(), new Follow()]
    for (const f of [often, once]) {
      f.place(at(100), 0)
      f.place(at(90), 400)
    }
    for (let t = 400; t < 1300; t += 7) often.figure(t)
    expect(often.figure(1300)).toEqual(once.figure(1300))
  })

  it('stops in place at a pause and keeps the rest until riding on', () => {
    const follow = new Follow()
    follow.place(at(100), 0)
    follow.place(at(101, still), 250)
    for (const t of [250, 400, 1000, 4000]) expect(follow.distance(t)).toBeCloseTo(102)
    expect(follow.figure(400)).toMatchObject({ moving: false, speedMps: 0 })
    follow.place(at(101), 4000)
    let before = 102
    for (let t = 4000; t < 6000; t += 50) {
      expect(follow.distance(t)).toBeGreaterThanOrEqual(before)
      before = follow.distance(t)
    }
    expect(before).toBeCloseTo(101 + 8 * 1.95, 1)
  })

  it('jumps from 25 m on, in both directions', () => {
    for (const side of [-1, 1]) {
      const follow = new Follow()
      follow.place(at(500, still), 0)
      follow.place(at(500 + side * (SNAP_M - 0.1), still), 1000)
      expect(follow.distance(1000)).toBeCloseTo(500)
      follow.place(at(500 + side * SNAP_M, still), 1000)
      expect(follow.distance(1000)).toBeCloseTo(500 + side * SNAP_M)
    }
  })

  it('follows a new starting point at once while nobody rides', () => {
    const follow = new Follow()
    follow.place(at(100, { ...still, phase: 'ready' }), 0)
    follow.place(at(90, { ...still, phase: 'ready' }), 1000)
    expect(follow.distance(1000)).toBe(90)
  })
})

describe('coming and going', () => {
  it('fades in, out after silence and in again', () => {
    const follow = new Follow()
    expect(follow.figure(0).opacity).toBe(0)
    follow.place(at(100), 0)
    expect(follow.figure(0).opacity).toBe(0)
    expect(follow.figure(FADE_MS / 2).opacity).toBeCloseTo(0.5)
    expect(follow.figure(SILENT_MS).opacity).toBe(1)
    expect(follow.silent(SILENT_MS - 1)).toBe(false)
    expect(follow.silent(SILENT_MS)).toBe(true)
    expect(follow.figure(SILENT_MS + FADE_MS / 2).opacity).toBeCloseTo(0.5)
    expect(follow.figure(SILENT_MS + FADE_MS).opacity).toBe(0)
    follow.place(at(180), 10_000)
    expect(follow.distance(10_000)).toBe(180)
    expect(follow.figure(10_000).opacity).toBe(0)
    expect(follow.figure(10_000 + FADE_MS).opacity).toBe(1)
  })

  it('turns round in the middle of fading out', () => {
    const follow = new Follow()
    follow.place(at(100), 0)
    const t = SILENT_MS + FADE_MS / 2
    follow.place(at(120), t)
    expect(follow.figure(t).opacity).toBeCloseTo(0.5)
    expect(follow.figure(t + FADE_MS).opacity).toBe(1)
  })

  it('fades out at the old place and in at the new one after a new leg', () => {
    const follow = new Follow()
    follow.place(at(5000, still), 0)
    follow.place(at(20, { ...still, phase: 'ready', leg: 2 }), 1000)
    expect(follow.distance(1000)).toBe(20)
    expect(follow.figure(1000)).toMatchObject({ distanceM: 5000, opacity: 1 })
    follow.place(at(20, { ...still, phase: 'ready', leg: 2 }), 1000 + FADE_MS / 2)
    expect(follow.figure(1000 + FADE_MS / 2)).toMatchObject({ distanceM: 5000, opacity: 0.5 })
    expect(follow.figure(1000 + FADE_MS)).toMatchObject({ distanceM: 20, opacity: 0 })
    expect(follow.figure(1000 + 2 * FADE_MS)).toMatchObject({ distanceM: 20, opacity: 1 })
  })

  it('starts a new leg exactly at its place, however near', () => {
    const follow = new Follow()
    follow.place(at(110, still), 0)
    follow.place(at(100, { ...still, leg: 2 }), 1000)
    expect(follow.distance(1000)).toBe(100)
  })

  it('never carries a place over to another course', () => {
    const follow = new Follow()
    follow.place(at(5000), 0)
    follow.place(at(5005, { route: 'havel', courseM: courseLength('havel') }), 1000)
    expect(follow.figure(1000)).toMatchObject({ distanceM: 5005, opacity: 0 })
  })
})
