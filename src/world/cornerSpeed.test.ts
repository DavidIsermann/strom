import { expect, it } from 'vitest'
import { RideEngine } from '../ride'
import { BRAKING } from '../ride/physics'
import { LATERAL } from './cornerSpeed'
import { circuits, limitFrom, type Circuit } from './course'
import { horizontal } from './path'

const config = { weightKg: 75, bikeKg: 9, ftp: 220 }
const loop = circuits.haxterberg

function sideways(loop: Circuit, at: number, speed: number) {
  const a = loop.position(at - 7),
    b = loop.position(at),
    c = loop.position(at + 7)
  const area = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2
  return area < 1e-6
    ? 0
    : (speed ** 2 * 4 * area) / (horizontal(a, b) * horizontal(b, c) * horizontal(a, c))
}

it.each([
  { id: 'haxterberg', startM: 0 },
  { id: 'haxterberg', startM: 6300 },
  { id: 'grafenberg', startM: 15900 },
] as const)(
  'brakes before tight bends on $id, starting at $startM m',
  ({ id, startM }) => {
    const loop = circuits[id]
    const ride = new RideEngine(config, (d) => loop.gradeAt(startM + d), limitFrom(loop, startM))
    let fastest = 0
    while (ride.frame.distanceM < loop.length + 200) {
      const before = ride.frame
      const now = ride.advance(0.25, { powerW: 250 })
      expect(before.speedMps - now.speedMps).toBeLessThan((BRAKING + 0.9) * 0.25)
      expect(sideways(loop, startM + now.distanceM, now.speedMps)).toBeLessThan(LATERAL * 1.08)
      fastest = Math.max(fastest, now.speedMps)
    }
    // The straight descent stays fast.
    if (id === 'haxterberg') expect(fastest * 3.6).toBeGreaterThan(60)
  },
  30_000,
)

it('leaves the four recorded loops alone', () => {
  for (const id of ['city', 'north', 'long', 'havel'] as const)
    expect(limitFrom(circuits[id], 0)).toBeUndefined()
})

it('slows a ride restored above the limit gradually and repeats exactly', () => {
  const free = new RideEngine(config, loop.gradeAt)
  while (free.frame.distanceM < 9030) free.advance(1, { powerW: 250 })
  const saved = JSON.parse(JSON.stringify(free.snapshot()))
  const rides = [0, 1].map(() => RideEngine.restore(saved, loop.gradeAt, [], loop.limitAt))
  const speed = rides[0].frame.speedMps
  for (const ride of rides) ride.advance(1, { powerW: 250 })
  expect(speed - rides[0].frame.speedMps).toBeGreaterThan(1)
  expect(speed - rides[0].frame.speedMps).toBeLessThan(BRAKING + 0.01)
  expect(rides[1].frame).toEqual(rides[0].frame)
  expect(rides[0].frame.workKj - free.frame.workKj).toBeCloseTo(0.25, 9)
})
