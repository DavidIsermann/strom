import { describe, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { horizontal, offset } from '../world/path'
import { shared } from '../long-course'
import { createTraffic } from './traffic'

const ground = () => -1

for (const course of Object.values(circuits)) {
  describe(course.title, () => {
    it('sends occasional riders from the middle distance, staying left and off bridges', () => {
      const sample = createTraffic(course, ground)
      let encounters = 0,
        pairs = 0,
        previous = 0,
        lastGate = -500
      let minGap = Infinity,
        maxGap = 0,
        heading = 1,
        entry = Infinity,
        following = Infinity
      for (let s = 0; s < course.length; s += 2) {
        const p = course.at(s)
        const riders = sample(p.x, p.z, s / 7)
        if (!riders.length) {
          previous = 0
          continue
        }
        if (!previous) {
          entry = Math.min(entry, horizontal(p, riders[0]))
          expect(s - lastGate).toBeGreaterThan(220)
          lastGate = s
          encounters++
        }
        previous = riders.length
        if (riders.length === 2) {
          pairs++
          following = Math.min(following, horizontal(riders[0], riders[1]))
        }
        if (riders.length > 2 || course.viaduct(s)) throw Error('Crowded pass at ' + s)
        for (const rider of riders) {
          const line = course.at(rider.station)
          const gap = (rider.x - line.x) * line.dz - (rider.z - line.z) * line.dx
          minGap = Math.min(minGap, gap)
          maxGap = Math.max(maxGap, gap)
          heading = Math.min(heading, Math.sin(rider.yaw) * line.dx + Math.cos(rider.yaw) * line.dz)
          if (course.viaduct(rider.station)) throw Error('Entered bridge at ' + rider.station)
          const common =
            course.id === 'long' &&
            shared.some(({ from, to }) => from <= rider.station && rider.station <= to)
          const g = course.geography
          const avenue =
            'sections' in g &&
            g.sections.some(
              (r) => r.kind === 'chaussee' && r.from < rider.station && r.to > rider.station,
            )
          if (common || avenue) {
            if (gap < 3.2 || gap > 3.65) throw Error('Wrong half of shared path at ' + s)
          } else if (gap > (course.id === 'long' ? 1.21 : 1.54)) {
            throw Error('Outside asphalt at ' + s)
          }
        }
      }
      expect(encounters).toBeGreaterThan(course.length / 1200)
      expect(encounters).toBeLessThan(course.length / 340)
      expect(entry).toBeGreaterThan(70)
      expect(minGap).toBeGreaterThan(1.02)
      expect(maxGap).toBeLessThan(3.65)
      expect(heading).toBeGreaterThan(0.98)
      expect(pairs).toBeGreaterThan(0)
      expect(following).toBeGreaterThan(4)
    })

    it('allows the first rider to pass a stationary viewer and leave without respawning', () => {
      const sample = createTraffic(course, ground)
      const { x, z } = course.at(0)
      const first = sample(x, z, 150)[0]
      expect(first).toBeDefined()
      const before = first.station
      const next = sample(x, z, 151)[0]
      expect(before - next.station).toBeGreaterThan(3)
      expect(before - next.station).toBeLessThan(10)
      expect(sample(x, z, 210)).toHaveLength(0)
      expect(sample(x, z, 600)).toHaveLength(0)
    })
  })
}

it('rides in the outer half of the opposite lane on both legs in Golzheim at road height', () => {
  const course = circuits.long
  for (const [i, pass] of shared.entries()) {
    const sample = createTraffic(course, ground)
    let checks = 0
    for (let s = pass.from + 250; s < pass.to - 180; s += 5) {
      const p = course.at(s)
      const rider = sample(p.x, p.z, s / 6)[0]
      if (!rider || ++checks % 12) continue
      const nearest = course.project(rider)
      const opposite = shared[1 - i]
      expect(nearest.distance).toBeGreaterThan(opposite.from)
      expect(nearest.distance).toBeLessThan(opposite.to)
      expect(nearest.separation).toBeGreaterThan(0.5)
      expect(nearest.separation).toBeLessThan(0.74)
      expect(Math.abs(course.position(nearest.distance).y - rider.y)).toBeLessThan(0.025)
    }
    expect(checks).toBeGreaterThan(30)
  }
})

it('rejects a blocked scene as a whole before sending anyone down it', () => {
  const course = circuits.city
  const p = course.at(0)
  const wall = offset(course.at(45), -1.3)
  const sample = createTraffic(course, (x, z) => (Math.hypot(x - wall.x, z - wall.z) < 4 ? 25 : -1))
  expect(sample(p.x, p.z, 0)).toHaveLength(0)
})

it('continues past the shared start into the closing bend without a lane jump', () => {
  const course = circuits.long
  const p = course.at(0)
  const sample = createTraffic(course, ground)
  let prev = sample(p.x, p.z, 0)[0]
  let closest = Infinity,
    step = 0
  for (let i = 1; i <= 220; i++) {
    const actor = sample(p.x, p.z, i / 10)[0]
    if (!actor) break
    closest = Math.min(closest, horizontal(p, actor))
    step = Math.max(step, horizontal(prev, actor))
    prev = actor
  }
  expect(closest).toBeGreaterThan(2.4)
  expect(step).toBeLessThan(0.7)
})

it('keeps the side camera clear when it runs above the opposite lane in Golzheim', () => {
  const course = circuits.long
  for (const leg of shared) {
    const sample = createTraffic(course, ground)
    let closest = Infinity
    for (let d = leg.from; d < leg.to; d += 0.4) {
      const p = course.at(d)
      const bikes = sample(p.x, p.z, d / 7)
      if (!bikes.length) continue
      const eye = offset(course.at(d - 3.85, 5), -2.8, 1.38)
      for (const bike of bikes) closest = Math.min(closest, horizontal(eye, bike))
    }
    expect(closest).toBeGreaterThan(0.48)
  }
})
