import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { Journal, type Session } from './journal'
import { RideEngine } from '../ride'
import { activitySensors, buildTrends } from '../trends'
import { Workout } from '../training/session'
import { defaults } from '../training/profile'

const journal = () => new Journal('sample-test-' + crypto.randomUUID())

it('summarises full persisted seconds and a final partial once, after a checkpoint', async () => {
  const db = journal()
  let ms = 0
  const ride = new Workout(db, defaults, () => ms)
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  ride.receive('trainer', { powerW: 172, cadenceRpm: 90 })
  ride.receive('heart', { heartRateBpm: 120 })
  ride.start('trainer')
  ms = 2000
  ride.tick()
  await ride.checkpoint()
  expect((await db.list())[0].sensorSummary).toBeUndefined()
  ride.receive('trainer', { powerW: 152, cadenceRpm: 70 })
  ride.receive('heart', { heartRateBpm: 150 })
  ms += 1500
  const result = (await ride.finish())!
  const [entry] = await db.list()
  expect(entry.sensorSummary).toEqual(activitySensors(await db.load(result.entry.id)))
  expect(entry.sensorSummary?.heartRateSeconds).toBe(3.5)
  const { current } = buildTrends([entry], { days: 28, source: 'trainer' })
  expect(current.totals.avgHeartRateBpm).toBeCloseTo((120 * 2 + 150 * 1.5) / 3.5)
  expect(current.totals.avgCadenceRpm).toBeCloseTo((90 * 2 + 70 * 1.5) / 3.5)
})

it('keeps old entries readable, with revision checks for measurements and deletion', async () => {
  const db = journal()
  const session: Session = {
    source: 'trainer',
    route: 'city',
    startM: 0,
    startedAt: Date.now(),
    id: 'old',
    pauses: [],
    calibrated: false,
    targetMinutes: 0,
  }
  const engine = new RideEngine({ ftp: 220, bikeKg: 8, weightKg: 77 }, () => 0)
  engine.advance(2.5, { powerW: 130, heartRateBpm: 128 })
  const entry = await db.append(session, engine.snapshot(), 'saved', 0)
  expect(entry.sensorSummary).toBeUndefined()
  const summary = activitySensors(await db.load(entry.id))
  const options = { days: 'all', source: 'trainer' } as const
  const stale = { ...entry, sensorSummary: { ...summary, revision: entry.revision + 1 } }
  expect(buildTrends([stale], options).current.totals.avgHeartRateBpm).toBeNull()
  expect(
    buildTrends([entry], { ...options, sensors: new Map([[entry.id, summary]]) }).current.totals
      .avgHeartRateBpm,
  ).toBe(128)
  await expect(db.remove(entry.id, 0)).rejects.toThrow()
  expect(await db.list()).toHaveLength(1)
  await db.remove(entry.id, entry.revision)
  expect(await db.list()).toEqual([])
})
