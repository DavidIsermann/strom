import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PowerControl, PowerSession, SensorReading } from '../sensors'
import { Journal } from '../storage/journal'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { JointRide, workoutPosition, type RideView } from './index'
import { bench } from './testing'

const epoch = Date.UTC(2026, 0, 10, 8)
const settle = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve()
}

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Lets everything through that is read and fails on any write or call. */
function readOnly(ride: Workout, seen: Set<string>): RideView {
  const forbid = () => {
    throw new Error('A joint ride must not change the workout')
  }
  return new Proxy(ride, {
    get(target, key) {
      seen.add(String(key))
      const value = Reflect.get(target, key, target)
      return typeof value === 'function' ? forbid : value
    },
    set: forbid,
    defineProperty: forbid,
    deleteProperty: forbid,
  })
}

async function training(accompanied: boolean) {
  const b = bench()
  vi.spyOn(Date, 'now').mockImplementation(() => epoch + b.now())
  const profile = { ...defaults, targetMinutes: 1, targetKm: 0.3, pulseTarget: { min: 110, max: 130 } }
  const ride = new Workout(new Journal('ausfahrt-' + crypto.randomUUID()), profile, b.now)
  const commands: unknown[] = []
  const range = { minW: 5, maxW: 1000, stepW: 5 }
  const powerControl: PowerControl = {
    inspect: async () => ({ supported: true, range }),
    activate: async ({ targetW }): Promise<PowerSession> => {
      commands.push([b.now(), 'activate', targetW])
      return {
        range,
        status: { phase: 'active', confirmedW: targetW },
        release: async () => {
          commands.push([b.now(), 'release'])
          return 'reset'
        },
        setTargetPower: async (watts) => {
          commands.push([b.now(), watts])
          return { result: 'confirmed', targetW: watts }
        },
      }
    },
  }
  let notify!: (data: SensorReading) => void
  await ride.pair('trainer', async (data) => {
    notify = data
    return { name: 'KICKR GEHEIM', protocol: 'FTMS', disconnect: async () => {}, powerControl }
  })
  const watts = (w: number, seconds?: number) => ({
    goal: { kind: 'power' as const, watts: w },
    seconds,
  })
  expect(ride.plan({ warmup: watts(95, 10), main: watts(135) })).toBe(true)

  const seen = new Set<string>()
  const joint = new JointRide(workoutPosition(readOnly(ride, seen)), b.now)
  const other = b.rider('MILAN 11', { distanceM: 40, speedMps: 7, phase: 'riding' })
  let link!: Parameters<Parameters<typeof joint.host>[0]>[0]
  const texts: string[] = []
  const host = () => {
    joint.host(
      (on) => {
        link = on
        return { send: (text) => void (texts.push(text), other.end.on?.message(text)), close() {} }
      },
      { alias: 'EISVOGEL 27', rider: { ...profile.rider } },
    )
    link.open()
  }
  /** What the other window says reaches this one. */
  let heard = 0
  const deliver = () => {
    for (; heard < other.end.texts.length; heard++) link.message(other.end.texts[heard])
  }

  const motions: unknown[] = []
  const pedal = (seconds: number, powerW: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      b.pass(100, other)
      if (i % 5 === 0) {
        notify({ powerW, cadenceRpm: 83 })
        ride.receive('heart', { heartRateBpm: 121 })
      }
      ride.tick()
      if (accompanied) {
        deliver()
        joint.motion()
        joint.marker()
      }
      motions.push([ride.phase, ride.motion, ride.highlight?.title, ride.pauseReason])
    }
  }

  notify({ powerW: 95 })
  if (accompanied) {
    host()
    other.join()
    deliver()
  }
  ride.start('trainer')
  await ride.drive.inspect()
  expect(ride.takeControl(new Event('click'), ride.drive.view!.section, 160, 95)).toBeUndefined()
  await settle()
  pedal(15, 130)
  await settle()
  if (accompanied) {
    expect(joint.getState()).toMatchObject({ status: 'together', companion: { course: 'same' } })
    expect(joint.motion()).toMatchObject({ moving: true })
    other.joint.leave()
    deliver()
    expect(joint.getState().status).toBe('waiting')
  }
  pedal(10, 150)
  ride.pause()
  if (accompanied) {
    other.join()
    deliver()
  }
  pedal(3, 150)
  ride.resume()
  pedal(8, 150)
  if (accompanied) {
    link.lost()
    expect(joint.getState().status).toBe('interrupted')
    pedal(7, 120)
    link.open()
  } else pedal(7, 120)
  pedal(30, 120)
  await settle()
  if (accompanied) {
    expect(joint.getState().status).toBe('together')
    joint.leave()
  }
  const activity = ride.currentActivity()!
  const { id: _, ...entry } = activity.entry
  const measured = {
    entry: { ...entry, revision: 0, updatedAt: 0 },
    samples: activity.samples,
    finish: ride.finishPlace,
    frame: ride.frame,
    motions,
    commands,
  }
  ride.dispose()
  vi.useRealTimers()
  return { measured, texts, seen }
}

it('rides, records and drives the trainer exactly as without a companion', async () => {
  const alone = await training(false)
  const { measured, texts, seen } = await training(true)
  expect(alone.measured.samples.length).toBeGreaterThan(60)
  expect(alone.measured.commands.length).toBeGreaterThan(1)
  expect(measured).toEqual(alone.measured)
  expect(alone.texts).toEqual([])
  expect(texts.length).toBeGreaterThan(200)
  expect([...seen].sort()).toEqual(['course', 'distance', 'frame', 'phase', 'session'])
  const keys = new Set(texts.flatMap((text) => Object.keys(JSON.parse(text))))
  expect([...keys].sort()).toEqual([
    'alias',
    'courseM',
    'distanceM',
    'from',
    'leg',
    'phase',
    'rider',
    'route',
    'seq',
    'speedMps',
    'to',
    'type',
    'v',
  ])
  for (const text of texts) expect(text).not.toMatch(/KICKR|bpm|watt|power|cadence|ftp|weight/i)
})

it('maps every phase and counts starts, recoveries and ends as legs', () => {
  const ride = {
    course: { id: 'city' as const },
    distance: 1872,
    frame: { speedMps: 7, seconds: 0 },
    phase: 'ready' as RideView['phase'],
    session: null as object | null,
  }
  const read = workoutPosition(ride)
  expect(read()).toEqual({ route: 'city', distanceM: 1872, speedMps: 0, phase: 'ready', leg: 0 })
  Object.assign(ride, { phase: 'waiting', session: {} })
  expect(read()).toMatchObject({ phase: 'ready', speedMps: 0, leg: 1 })
  Object.assign(ride, { phase: 'riding', frame: { speedMps: 7, seconds: 12 } })
  expect(read()).toMatchObject({ phase: 'riding', speedMps: 7, leg: 1 })
  for (const phase of ['paused', 'waiting', 'saving'] as const) {
    ride.phase = phase
    expect(read()).toMatchObject({ phase: 'paused', speedMps: 0, leg: 1 })
  }
  Object.assign(ride, { phase: 'ready', session: null })
  expect(read()).toMatchObject({ phase: 'ready', leg: 2 })
})
