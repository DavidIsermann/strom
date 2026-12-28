import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SensorConnection } from '../sensors'
import { Journal, restoreEngine } from '../storage/journal'
import { defaults, normalize, readProfile } from './profile'
import { Workout } from './session'
import { review } from './replay'
import { Telemetry } from './telemetry'
import { activitySeries, average, calendar, recordedPulseZone, sensorSummary, total } from './analysis'
import { toCsv, toTcx } from '../exports'
import { circuits, wittlaer759 } from '../world/course'

function rig(journal = new Journal('test-' + crypto.randomUUID())) {
  let ms = 0
  const ride = new Workout(journal, defaults, () => ms)
  const step = (dt: number) => {
    ms += dt
    ride.tick()
  }
  const trainer = (watts = 134) => {
    ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
    ride.receive('trainer', { powerW: watts, cadenceRpm: 81 })
    ride.start('trainer')
  }
  return { ride, step, journal, trainer }
}
it('distinguishes starting with one foot down, coasting, pausing and losing the trainer', () => {
  const { ride, trainer, step } = rig()
  expect(ride.motion.stance).toEqual({ ready: true, powerW: undefined })
  trainer(0)
  expect(ride.phase).toBe('waiting')
  expect(ride.motion.stance?.ready).toBe(true)
  ride.receive('trainer', { powerW: 60 })
  step(550)
  expect(ride.motion.stance).toEqual({ ready: false, powerW: 60 })
  ride.receive('trainer', { powerW: 0 })
  expect(ride.motion.stance).toEqual({ ready: false, powerW: 0 })
  ride.pause()
  expect(ride.motion.stance).toEqual({ ready: false, powerW: undefined })
  ride.receive('trainer', { powerW: 35 })
  ride.resume()
  step(4550)
  expect(ride.phase).toBe('paused')
  expect(ride.motion.stance).toEqual({ ready: false, powerW: undefined })
})

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('persists only edits when two windows plan a joint start and different workouts', () => {
  const { ride: host } = rig()
  const { ride: guest } = rig()
  const equipment = { ...host.profile.rider, athlete: 'woman' as const }
  host.updateProfile({ route: 'havel', targetMinutes: 52, rider: equipment })
  guest.updateProfile({ route: 'havel' }) // meet at the host's spot, not with the host's goal
  expect(guest.profile.targetMinutes).toBe(0)
  expect(readProfile()).toMatchObject({ route: 'havel', targetMinutes: 52, rider: equipment })
  guest.updateProfile({ ...guest.profile, ftp: 232, calibrated: true })
  expect(readProfile()).toMatchObject({
    targetMinutes: 52,
    ftp: 232,
    calibrated: true,
    rider: equipment,
  })
  guest.updateProfile({ targetMinutes: 28 })
  host.start('demo')
  host.updateProfile({ sound: false })
  expect(host.profile.targetMinutes).toBe(52)
  expect(readProfile()).toMatchObject({ targetMinutes: 28, ftp: 232, sound: false })
})

it('remembers an explicit switch from distance to time after a stale window set a different goal', () => {
  const { ride: host } = rig()
  const { ride: guest } = rig()
  host.updateProfile({ targetKm: 30, targetMinutes: 0 })
  guest.updateProfile({ targetMinutes: 28, targetKm: 0 })
  expect(readProfile()).toMatchObject({ targetMinutes: 28, targetKm: 0 })
})

it('replays hand turns and coasting from the trainer, exporting only genuine cadence', async () => {
  const { ride, step, journal } = rig()
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  ride.receive('trainer', { powerW: 3, speedKmh: 2.03 })
  ride.start('trainer')
  step(1000)
  ride.receive('trainer', { powerW: 7, speedKmh: 5.23 })
  step(1000)
  ride.receive('trainer', { powerW: 0, speedKmh: 0 })
  step(1000)
  ride.receive('trainer', { powerW: 7, speedKmh: 5.23 })
  step(250)
  const saved = (await ride.finish())!
  const activity = await journal.load(saved.entry.id)
  const series = activitySeries(activity)
  expect(series.map((s) => s.trainerSpeedKmh)).toEqual([2.03, 5.23, 0, 5.23])
  expect(average(series, 'trainerSpeedKmh')).toBeCloseTo((2.03 + 5.23 * 1.25) / 3.25)
  expect(average(series, 'cadenceRpm')).toBeUndefined()
  const { playback } = review(activity, defaults)
  for (const [seconds, rpm] of [
    [0.5, 5.46],
    [1.5, 14.08],
    [2.5, 0],
    [3.1, 14.08],
  ]) {
    playback.seek(seconds)
    // The bike has barely started, so its wheel holds the 14 rpm back.
    const possible = (60 * series[Math.floor(seconds)].speedMps) / 2.6
    expect(playback.point().motion.cadenceRpm).toBeCloseTo(Math.min(rpm, possible), 1)
  }
  const lines = toCsv(activity)
    .trimEnd()
    .split(/\r?\n/)
    .map((line) => line.split(','))
  expect(lines.map((line) => line.at(-1))).toEqual(['trainer_speed_kmh', '2.03', '5.23', '0', '5.23'])
  expect(lines.slice(1).every((line) => line[7] === '')).toBe(true)
  expect(toTcx(activity)).not.toContain('<Cadence>')
})

it('shows how much of a ride contributes to each sensor average without a pulse target', async () => {
  const { ride, trainer, step, journal } = rig()
  trainer()
  step(600)
  ride.receive('heart', { heartRateBpm: 120 })
  step(1400)
  ride.receive('heart', { heartRateBpm: 150 })
  ride.receive('trainer', { powerW: 130, cadenceRpm: 0 })
  step(500)
  const { entry } = (await ride.finish())!
  const saved = await journal.load(entry.id)
  const samples = activitySeries(saved)
  expect(recordedPulseZone(entry)).toBeUndefined()
  // Only the second full interval and the half-second tail are in the pulse plot.
  expect(sensorSummary(samples, 'heartRateBpm')).toEqual({ mean: 130, seconds: 1.5 })
  // Zero is a real cadence. The first interval counts even though it has no pulse.
  expect(sensorSummary(samples, 'cadenceRpm')).toEqual({ mean: 64.8, seconds: 2.5 })
  expect(sensorSummary(samples, 'trainerSpeedKmh')).toEqual({ mean: undefined, seconds: 0 })
})

it('gives a real sensor priority in replay and leaves gaps in the expired trainer signal', async () => {
  const { ride, step } = rig()
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  ride.receive('trainer', { powerW: 50, cadenceRpm: 67, speedKmh: 5 })
  ride.start('trainer')
  step(3000)
  ride.receive('trainer', { powerW: 50 })
  step(2100)
  ride.receive('trainer', { powerW: 50, speedKmh: 0 })
  step(100)
  const saved = (await ride.finish())!
  const { playback } = review(saved, defaults, 1.2)
  expect(playback.point().motion.cadenceRpm).toBe(67)
  expect(activitySeries(saved).map((row) => row.trainerSpeedKmh)).toEqual([
    5,
    5,
    5,
    5,
    undefined,
    undefined,
  ])
  expect(saved.entry.state.frame.trainerSpeedKmh).toBe(0)
  expect(
    toCsv(saved)
      .trimEnd()
      .split(/\r?\n/)
      .slice(-2)
      .every((line) => line.endsWith(',')),
  ).toBe(true)
})

it('remembers a starting point per course and clears it with a demo that was ridden', async () => {
  const { ride, step } = rig()
  ride.previewAt(1538)
  ride.updateProfile({ route: 'havel' })
  expect(ride.startM).toEqual(0)
  ride.previewAt(11184)
  ride.updateProfile({ route: 'city' })
  expect(ride.startM).toEqual(1538)
  ride.updateProfile({ route: 'havel' })
  expect(ride.startM).toEqual(11184)
  expect(ride.frame.gradePercent).toBeGreaterThan(4)
  ride.start('demo')
  step(600)
  ride.previewAt(99)
  ride.updateProfile({ route: 'long' })
  expect(ride.startM).toEqual(11184)
  expect(ride.course).toBe(circuits.havel)
  await ride.discard()
  expect(ride.plannedStart('havel')).toEqual(0)
  expect(ride.plannedStart('city')).toEqual(1538)
  const { ride: reopened } = rig()
  expect(reopened.plannedStart('havel')).toEqual(0)
  expect(reopened.plannedStart('city')).toEqual(1538)
})

describe('trainer timing', () => {
  it('recognises the marker by route position when starting a few metres before it', () => {
    const { ride, step } = rig()
    ride.updateProfile({ route: 'long' })
    ride.previewAt(wittlaer759 - 1.7)
    ride.start('demo')
    step(4000)
    expect(ride.highlight?.title).toBe('Rheinkilometer 759')
    const id = ride.highlight?.id
    step(2000)
    expect(ride.highlight?.id).toBe(id)
  })
  it('uses the crank reading, including zero, and resumes the trainer feed precisely after expiry', () => {
    const data = new Telemetry()
    data.cadence.ingest({ cadenceRpm: 0, powerW: 250 }, 0)
    data.trainer.ingest({ powerW: 98, cadenceRpm: 73 }, 1600)
    const parts: [number, number, number | undefined][] = []
    expect(data.integrate(2000, 5000, (s, r) => parts.push([s, r.powerW, r.cadenceRpm]))).toBe(true)
    expect(parts).toEqual([
      [2.5, 98, 0],
      [0.5, 98, 73],
    ])
    data.cadence.ingest({ cadenceRpm: 82 }, 5300)
    expect(data.read(6100).powerW).toBeUndefined()
    expect(data.read(6100).cadenceRpm).toBe(82)
  })
  it('keeps individual device data distinct and continues the ride on crank disconnection', async () => {
    const { ride, trainer, step } = rig()
    trainer()
    const disconnect = vi.fn(async () => {})
    await ride.pair('cadence', async (send) => {
      send({ cadenceRpm: 47 })
      return { name: 'Kurbel', protocol: 'CSC', disconnect }
    })
    step(1200)
    expect(ride.deviceReading('trainer').cadenceRpm).toBe(81)
    expect(ride.deviceReading('cadence').cadenceRpm).toBe(47)
    expect(ride.motion.cadenceRpm).toBe(47)
    await ride.unpair('cadence')
    step(2000)
    expect(disconnect).toHaveBeenCalledOnce()
    expect(ride.motion.cadenceRpm).toBe(81)
    expect(ride.running).toBe(true)
    const saved = await ride.finish()
    expect(saved?.samples.at(0)?.cadenceRpm).toBe(47)
    expect(saved?.samples.at(1)?.cadenceRpm).toBeCloseTo(0.2 * 47 + 0.8 * 81)
    expect(saved?.samples.at(-1)?.cadenceRpm).toBe(81)
  })
  it('keeps the river clock continuous through menus and pauses, without adding workout time', () => {
    const { ride, step } = rig()
    step(6000)
    ride.start('demo')
    step(1000)
    ride.pause()
    step(11000)
    expect(ride.motion.worldSeconds).toBe(18)
    expect(ride.worldSeconds).toBe(ride.motion.worldSeconds)
    expect(ride.frame.seconds).toBeCloseTo(1)
  })
  it('moves slowly by hand, stops pedalling on the first zero and never records estimated cadence', async () => {
    const { ride, step } = rig()
    ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
    ride.receive('trainer', { powerW: 3, speedKmh: 2 })
    ride.start('trainer')
    step(1900)
    expect(ride.motion.cadenceRpm).toBeCloseTo(5.38)
    expect(ride.cadence).toBeUndefined()
    ride.receive('trainer', { powerW: 0, speedKmh: 1.8 })
    expect(ride.motion.cadenceRpm).toBe(0)
    expect(ride.motion.speedMps).toBeGreaterThan(0)
    step(300)
    const result = await ride.finish()
    expect(result?.samples).toHaveLength(2)
    for (const sample of result!.samples) expect(sample.cadenceRpm).toBeUndefined()
  })
  it('starts on power, coasts at zero and pauses exactly when the power channel expires', async () => {
    const { ride, step, journal, trainer } = rig()
    trainer(0)
    expect(ride.phase).toBe('waiting')
    step(1700)
    expect(ride.frame.seconds).toBe(0)
    ride.receive('trainer', { powerW: 210 })
    step(2500)
    const speed = ride.frame.speedMps
    ride.receive('trainer', { powerW: 0 })
    step(2100)
    expect(ride.running).toBe(true)
    expect(ride.frame.speedMps).toBeLessThan(speed)
    expect(ride.frame.speedMps).toBeGreaterThan(0)
    ride.receive('trainer', { cadenceRpm: 31 })
    step(4200)
    expect(ride.phase).toBe('paused')
    expect(ride.frame.seconds).toBeCloseTo(7)
    expect(ride.frame.zoneSeconds[0]).toBeCloseTo(4.5)
    expect(ride.frame.workKj).toBeCloseTo(0.525)
    expect(ride.watts).toBeUndefined()
    expect(ride.cadence).toBe(31)
    ride.resume()
    expect(ride.phase).toBe('waiting')
    ride.receive('trainer', { powerW: 120 })
    step(500)
    expect(ride.phase).toBe('riding')
    const result = (await ride.finish())!
    expect(result.entry.state.frame.seconds).toBeCloseTo(7.5)
    expect(result.entry.state.frame.cadenceRpm).toBeUndefined()
    expect(result.entry.source).toBe('trainer')
    expect(await journal.load(result.entry.id)).toEqual(result)
  })
  it('will not start a recording without a trainer, and cancels an empty one', async () => {
    const { ride, trainer, journal } = rig()
    ride.start('trainer')
    expect(ride.phase).toBe('ready')
    trainer(0)
    ride.pause()
    expect(ride.phase).toBe('ready')
    expect(await journal.list()).toEqual([])
  })
  it('never counts a long gap as training and does not inject heart data into demos', async () => {
    const { ride, step } = rig()
    ride.receive('heart', { heartRateBpm: 120 })
    ride.start('demo')
    step(2000)
    expect(ride.frame.heartRateBpm).toBeUndefined()
    expect(ride.pulse).toBeUndefined()
    step(22000)
    expect(ride.phase).toBe('paused')
    expect(ride.frame.seconds).toBe(2)
    await ride.discard()
  })
  it('expires cadence and heart rate separately and never revives a stale channel', () => {
    const f = new Telemetry()
    f.heart.ingest({ heartRateBpm: 108 }, 0)
    f.trainer.ingest({ powerW: 0, cadenceRpm: 0, heartRateBpm: 129 }, 500)
    f.trainer.ingest({ powerW: 175 }, 4250)
    expect(f.read(4800)).toMatchObject({ heartRateBpm: 108, powerW: 175, cadenceRpm: 0 })
    expect(f.read(5300).cadenceRpm).toBeUndefined()
    const result: number[][] = []
    expect(f.integrate(4800, 7850, (dt, s) => result.push([dt, s.heartRateBpm ?? 0]))).toBe(true)
    expect(result).toEqual([
      [0.2, 108],
      [2, 108],
      [0.5, 129],
      [0.35, 0],
    ])
    expect(f.read(7750).heartRateBpm).toBeUndefined()
    f.trainer.ingest({ powerW: Infinity, cadenceRpm: 999, heartRateBpm: 0 }, 8250)
    expect(f.read(8820).powerW).toBeUndefined()
  })
})
describe('personal heart rate target', () => {
  const target = { min: 120, max: 140 }

  it('only accepts complete, ordered bpm limits and lets the rider clear both', () => {
    const { ride } = rig()
    expect(ride.profile.pulseTarget).toBeUndefined()
    expect(normalize({ ftp: 300, calibrated: true, zoneGuide: true }).pulseTarget).toBeUndefined()
    for (const pulseTarget of [
      { min: 0, max: 140 },
      { min: 120.5, max: 140 },
      { min: 150, max: 140 },
      { min: 140, max: 140 },
      { min: 120, max: 256 },
      { min: 120, max: NaN },
    ]) {
      expect(normalize({ pulseTarget }).pulseTarget).toBeUndefined()
    }
    ride.updateProfile({ pulseTarget: target })
    expect(readProfile().pulseTarget).toEqual(target)
    ride.updateProfile({ pulseTarget: undefined })
    expect(readProfile().pulseTarget).toBeUndefined()
  })

  it('never derives a target, a recorded time or a milestone from power alone', async () => {
    const { ride, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer(130)
    for (let i = 0; i < 150; i++) {
      step(4000)
      ride.receive('trainer', { powerW: 130 })
    }
    expect(ride.pulseTarget).toBeUndefined()
    expect(ride.currentHighlight?.title ?? '').not.toMatch(/Zone/)
    const { entry } = (await ride.finish())!
    expect(entry.state.frame.zoneSeconds[2]).toBe(600)
    expect(total([entry]).zone2).toBeUndefined()
  })

  it('keeps already measured bpm separate from the optional target and ignores all pulse in demos', async () => {
    const { ride, step, trainer } = rig()
    ride.receive('heart', { heartRateBpm: 124 })
    trainer()
    expect(ride.pulse).toBe(124)
    expect(ride.pulseTarget).toBeUndefined()
    step(1000)
    const first = (await ride.finish())!
    ride.updateProfile({ pulseTarget: target })
    ride.start('demo')
    step(1000)
    expect(ride.pulse).toBeUndefined()
    expect(ride.pulseTarget).toBeUndefined()
    const demo = (await ride.finish())!
    expect(total([first.entry, demo.entry]).zone2).toBeUndefined()
  })

  it('integrates inclusive bounds from individual packets, never from one-second averages', async () => {
    const { ride, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer(300)
    ride.receive('heart', { heartRateBpm: 110 })
    expect(ride.pulseTarget).toEqual(target)
    step(500)
    ride.receive('heart', { heartRateBpm: 150 })
    step(500)
    expect(ride.currentActivity()!.samples[0].heartRateBpm).toBe(130)
    expect(total([ride.currentActivity()!.entry]).zone2).toBe(0)
    ride.receive('heart', { heartRateBpm: 120 })
    step(250)
    ride.receive('heart', { heartRateBpm: 140 })
    step(500)
    const { entry } = (await ride.finish())!
    expect(entry.state.frame.zoneSeconds[2]).toBe(0)
    expect(recordedPulseZone(entry)).toEqual({ target, measuredSeconds: 1.75, inZoneSeconds: 0.75 })
    expect(calendar([entry], entry.startedAt, 2).map((day) => day.zone2)).toEqual([undefined, 0.75])
  })

  it('stops at the actual expiry of each channel, including across long ticks, pauses and waiting', async () => {
    const { ride, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer(0)
    ride.receive('heart', { heartRateBpm: 126 })
    step(500)
    ride.receive('trainer', { powerW: 225 })
    step(4000)
    ride.receive('trainer', { powerW: 225 })
    step(3500)
    expect(ride.pulse).toBeUndefined()
    expect(ride.pulseTarget).toBeUndefined()
    ride.pause()
    step(18000)
    ride.resume()
    expect(ride.phase).toBe('waiting')
    ride.receive('trainer', { powerW: 225 })
    step(750)
    ride.receive('trainer', { heartRateBpm: 140 })
    expect(ride.pulseTarget).toEqual(target)
    step(50000)
    expect(ride.phase).toBe('paused')
    expect(ride.pulse).toBeUndefined()
    const { entry } = (await ride.finish())!
    expect(entry.state.frame.seconds).toBe(12)
    expect(recordedPulseZone(entry)).toEqual({ target, measuredSeconds: 10.25, inZoneSeconds: 10.25 })
  })

  it('forgets a disconnected sensor immediately, even when it sends a late event', async () => {
    const { ride, step, trainer } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer()
    let send!: (data: { heartRateBpm: number }) => void
    await ride.pair('heart', async (data, lost) => {
      send = data
      return { name: 'Chest strap', protocol: 'HRS', disconnect: async () => lost() }
    })
    send({ heartRateBpm: 130 })
    step(1250)
    await ride.unpair('heart')
    expect(ride.errors.heart).toBeFalsy()
    send({ heartRateBpm: 135 })
    expect(ride.pulse).toBeUndefined()
    expect(ride.pulseTarget).toBeUndefined()
    step(2000)
    expect(total([(await ride.finish())!.entry]).zone2).toBe(1.25)
  })

  it('reuses only a dropped device, keeps retry explicit and waits for fresh power', async () => {
    const { ride, step } = rig()
    let drop!: () => void
    let restored!: (reading: { powerW: number }) => void
    let lostAgain!: () => void
    const reconnect = vi.fn(
      async (data: typeof restored, lost: () => void): Promise<SensorConnection> => {
        restored = data
        lostAgain = lost
        return { name: 'My trainer', protocol: 'FTMS', reconnect, disconnect: async () => lost() }
      },
    )
    await ride.pair('trainer', async (send, lost) => {
      drop = lost
      send({ powerW: 190 })
      return { name: 'My trainer', protocol: 'FTMS', reconnect, disconnect: async () => lost() }
    })
    ride.start('trainer')
    step(1000)
    drop()
    expect(ride.phase).toBe('paused')
    expect(ride.previousDevice('trainer')).toBe('My trainer')
    step(10000)
    expect(reconnect).not.toHaveBeenCalled()
    const first = ride.reconnect('trainer')
    expect(await ride.reconnect('trainer')).toBe(false)
    expect(await first).toBe(true)
    expect(reconnect).toHaveBeenCalledTimes(1)
    drop()
    ride.resume()
    expect(ride.phase).toBe('waiting')
    step(5000)
    expect(ride.frame.seconds).toBe(1)
    restored({ powerW: 115 })
    step(1000)
    expect(ride.frame.workKj).toBeCloseTo(0.305)
    lostAgain()
    reconnect.mockRejectedValueOnce(new Error('Außer Reichweite'))
    expect(await ride.reconnect('trainer')).toBe(false)
    expect(ride.phase).toBe('paused')
    expect(ride.errors.trainer).toContain('Reichweite')
    expect(ride.previousDevice('trainer')).toBe('My trainer')
    expect(await ride.reconnect('trainer')).toBe(true)
    await ride.unpair('trainer')
    expect(ride.previousDevice('trainer')).toBeUndefined()
    expect(await ride.reconnect('trainer')).toBe(false)
    expect(reconnect).toHaveBeenCalledTimes(3)
  })

  it.each([true, false])(
    'waits for a pedal stroke even if zero watts arrives early: %s',
    async (early) => {
      const { ride, step, trainer } = rig()
      trainer(200)
      step(1000)
      ride.pause()
      step(5000)
      if (early) ride.receive('trainer', { powerW: 0 })
      ride.resume()
      if (!early) ride.receive('trainer', { powerW: 0 })
      expect(ride.phase).toBe('waiting')
      step(1300)
      expect(ride.frame.seconds).toBeCloseTo(1)
      ride.receive('trainer', { powerW: 3 })
      expect(ride.phase).toBe('riding')
      step(1000)
      expect(ride.frame.workKj).toBeCloseTo(0.203)
      ride.receive('trainer', { powerW: 0 })
      step(1000)
      expect(ride.frame.seconds).toBeCloseTo(3)
      expect(ride.running).toBe(true)
    },
  )

  it('clears the previous device on an explicit replacement, even for a native picker', async () => {
    const { ride } = rig()
    let drop!: () => void
    const reconnect = vi.fn()
    await ride.pair('heart', async (_, lost) => {
      drop = lost
      return { name: 'Strap', protocol: 'HRS', reconnect, disconnect: async () => lost() }
    })
    drop()
    expect(ride.previousDevice('heart')).toBe('Strap')
    let end!: () => void
    await ride.pair('heart', async (_, lost) => {
      end = lost
      return { name: 'Native', protocol: 'HRS', disconnect: async () => lost() }
    })
    end()
    expect(ride.previousDevice('heart')).toBeUndefined()
    expect(await ride.reconnect('heart')).toBe(false)
    expect(reconnect).not.toHaveBeenCalled()
  })

  it('shows a dropped pulse link only until the next pairing, even when the sensor sheet was closed', async () => {
    const { ride } = rig()
    let drop!: () => void
    await ride.pair('heart', async (send, lost) => {
      drop = lost
      send({ heartRateBpm: 120 })
      return { name: 'Band', protocol: 'HRS', disconnect: async () => lost() }
    })
    drop()
    expect(ride.errors.heart).toContain('Verbindung zu „Band“ abgebrochen')
    expect(ride.deviceReading('heart').heartRateBpm).toBeUndefined()
    await ride.pair('heart', async (_, lost) => ({
      name: 'Other',
      protocol: 'HRS',
      disconnect: async () => lost(),
    }))
    drop()
    expect(ride.errors.heart).toBeFalsy()
    expect(ride.devices.heart?.name).toBe('Other')
    await ride.unpair('heart')
    expect(ride.errors.heart).toBeFalsy()
  })

  it('stops using trainer pulse when disconnect resolves without a separate notification', async () => {
    const { ride, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer()
    ride.receive('trainer', { heartRateBpm: 130 })
    step(500)
    await ride.unpair('trainer')
    expect(ride.pulse).toBeUndefined()
    expect(ride.phase).toBe('paused')
    step(1000)
    expect(total([(await ride.finish())!.entry]).zone2).toBe(0.5)
  })

  it('discards readings left by an interrupted connection attempt', async () => {
    const { ride } = rig()
    ride.updateProfile({ pulseTarget: target })
    await ride.pair('heart', async (send) => {
      send({ heartRateBpm: 130 })
      throw new Error('Connection interrupted')
    })
    expect(ride.pulse).toBeUndefined()
    expect(ride.pulseTarget).toBeUndefined()
  })

  it('excludes a pause with fresh readings and keeps recording with the display switched off', async () => {
    const { ride, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer()
    ride.receive('heart', { heartRateBpm: 120 })
    step(750)
    ride.pause()
    const paused = ride.currentActivity()!
    ride.updateProfile({ zoneGuide: false, pulseTarget: { min: 145, max: 155 } })
    step(1000)
    ride.receive('heart', { heartRateBpm: 138 })
    ride.resume()
    step(500)
    expect(ride.pulse).toBe(138)
    expect(ride.pulseTarget).toBeUndefined()
    expect(paused.samples).toHaveLength(0)
    expect(paused.entry.pauses).toHaveLength(0)
    expect(total([paused.entry]).zone2).toBe(0.75)
    const { entry } = (await ride.finish())!
    expect(entry.pauses).toHaveLength(1)
    expect(total([entry]).zone2).toBe(1.25)
  })

  it('only announces a measured milestone while the heart rate signal is live', async () => {
    const { ride, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer(175)
    for (let i = 0; i < 150; i++) {
      ride.receive('trainer', { powerW: 175, heartRateBpm: 128 })
      step(4000)
    }
    expect(ride.currentHighlight?.title).toMatch(/Zone 2/)
    step(3000)
    expect(ride.currentHighlight).toBeNull()
    await ride.finish()
  })

  it('never applies new settings to a recovered ride without bounds', async () => {
    const { ride, trainer, step, journal } = rig()
    trainer()
    ride.receive('trainer', { heartRateBpm: 122 })
    step(1500)
    await ride.checkpoint()
    const next = rig(journal)
    next.ride.updateProfile({ pulseTarget: target })
    next.ride.recover(await journal.load((await journal.list())[0].id))
    next.trainer()
    next.ride.receive('heart', { heartRateBpm: 122 })
    next.ride.resume()
    next.step(1000)
    expect(next.ride.pulseTarget).toBeUndefined()
    const { entry } = (await next.ride.finish())!
    expect(total([entry]).zone2).toBeUndefined()
  })

  it('restores the original limits and partial time without changing the next ride’s profile', async () => {
    const { ride, journal, trainer, step } = rig()
    ride.updateProfile({ pulseTarget: target })
    trainer()
    ride.receive('heart', { heartRateBpm: 130 })
    step(1250)
    await ride.checkpoint()
    const [open] = await journal.list()
    const next = rig(journal)
    const changed = { min: 150, max: 160 }
    next.ride.updateProfile({ pulseTarget: changed })
    const checkpoint = await journal.load(open.id)
    next.ride.recover(checkpoint)
    expect(next.ride.pulseTarget).toBeUndefined()
    next.trainer()
    next.ride.resume()
    next.step(500)
    next.ride.receive('heart', { heartRateBpm: 130 })
    expect(next.ride.pulseTarget).toEqual(target)
    next.step(500)
    const saved = (await next.ride.finish())!
    expect(saved).toEqual(await journal.load(open.id))
    expect(checkpoint.entry.pauses).toHaveLength(0)
    expect(total([checkpoint.entry]).zone2).toBe(1.25)
    expect(recordedPulseZone(saved.entry)).toEqual({
      target,
      measuredSeconds: 1.75,
      inZoneSeconds: 1.75,
    })
    expect(next.ride.profile.pulseTarget).toEqual(changed)
  })
})

describe('incremental local journal', () => {
  it.each(['finish', 'discard'] as const)(
    'borrows the original workout settings only until %s, even when changing gear during recovery',
    async (finish) => {
      const first = rig()
      const original = {
        route: 'long' as const,
        ftp: 280,
        weightKg: 84,
        bikeKg: 10,
        calibrated: true,
        targetMinutes: 45,
        targetKm: 30,
      }
      first.ride.updateProfile(original)
      first.ride.previewAt(23500)
      first.ride.start('demo')
      first.step(2400)
      await first.ride.checkpoint()
      const { ride, journal } = rig(first.journal)
      ride.previewAt(815)
      ride.updateProfile({
        route: 'north',
        ftp: 195,
        weightKg: 69,
        bikeKg: 8,
        calibrated: false,
        targetMinutes: 20,
        targetKm: 10,
        pulseTarget: { min: 120, max: 134 },
      })
      ride.previewAt(1047)
      const before = ride.profile
      ride.recover(await journal.load(first.ride.session!.session.id))
      expect(ride.profile).toMatchObject(original)
      expect(ride.startM).toBe(23500)
      const equipment = { light: 'dusk' as const, rider: { ...before.rider, athlete: 'woman' as const } }
      ride.updateProfile({ ...ride.profile, ...equipment })
      expect(ride.profile).toMatchObject({ ...original, ...equipment })
      expect(readProfile()).toEqual({ ...before, ...equipment })
      await ride[finish]()
      expect(ride.profile).toEqual({ ...before, ...equipment })
      expect(ride.startM).toBe(1047)
      expect(ride.plannedStart('city')).toBe(815)
      ride.start('demo')
      const next = ride.currentActivity()!.entry
      expect(next).toMatchObject({ route: 'north', startM: 1047, targetKm: 10, targetMinutes: 20 })
      expect(next.state.config).toEqual({ weightKg: 69, bikeKg: 8, ftp: 195 })
    },
  )
  it.each([
    ['long', 28634],
    ['havel', 10638],
  ] as const)('shows an exact full lap in %s even before the first pedal stroke', (route, startM) => {
    for (const extra of [0, 0.01]) {
      const { ride, trainer } = rig()
      ride.updateProfile({ route, targetKm: (circuits[route].length + extra) / 1000 })
      ride.previewAt(startM)
      trainer(0)
      expect(ride.phase).toBe('waiting')
      expect(ride.finishPlace).toBeTruthy()
      if (extra) expect(ride.upcomingFinish).toBeUndefined()
      else expect(ride.upcomingFinish).toEqual(ride.finishPlace)
    }
  })
  it('keeps the absolute finish in the last lap, in a resumed ride and in the replay', async () => {
    const { ride, step, journal } = rig()
    const { length } = circuits.city
    const startM = length - 40
    ride.updateProfile({ route: 'city', targetKm: (2 * length + 100) / 1000, targetMinutes: 1 })
    ride.previewAt(startM)
    const expected = { line: startM + ride.profile.targetKm * 1000, since: 0 }
    expect(ride.finishPlace).toBeNull()
    ride.start('demo')
    step(1000)
    expect(ride.finishPlace).toEqual(expected)
    expect(ride.motion.finish).toEqual(expected)
    await ride.checkpoint()
    const saved = await journal.load(ride.session!.session.id)
    const { ride: restored } = rig(journal)
    restored.recover(saved)
    expect(restored.finishPlace).toEqual(expected)
    expect(review(saved, defaults).playback.point().motion.finish).toEqual(expected)
    restored.updateProfile({ showFinish: false })
    expect(restored.profile.showFinish).toBe(false)
    expect(readProfile().showFinish).toBe(false)
    expect(restored.finishPlace).toBeNull()
    restored.updateProfile({ showFinish: true })
    expect(restored.finishPlace).toEqual(expected)
    await restored.discard()
    expect(restored.finishPlace).toBeNull()
  })
  it('restores a time finish from complete seconds, even after jumping behind it in the replay', async () => {
    const { ride, step, journal } = rig()
    ride.updateProfile({ route: 'city', targetMinutes: 1, targetKm: 0 })
    ride.previewAt(235)
    ride.start('demo')
    for (let i = 0; i < 43; i++) step(1000)
    expect(ride.finishPlace).toBeNull()
    while (!ride.finishPlace && ride.frame.seconds < 60) step(250)
    const fixed = ride.finishPlace!
    expect(fixed.since).toBeGreaterThanOrEqual(44)
    expect(fixed.since).toBeLessThanOrEqual(54)
    expect(fixed.line - ride.distance).toBeGreaterThan(35)
    // The newly visible line has its own checkpoint.
    await vi.waitFor(async () => {
      const [entry] = await journal.list()
      expect(entry.state.frame.seconds).toBeGreaterThanOrEqual(fixed.since)
    })
    const saved = await journal.load(ride.session!.session.id)
    const { ride: restored, step: advance } = rig(journal)
    restored.recover(saved)
    expect(restored.finishPlace).toEqual(fixed)
    restored.resume()
    for (let i = 0; i < 17; i++) advance(1000)
    expect(restored.motion.finish).toEqual(fixed)
    const { playback } = review((await restored.finish())!, defaults)
    expect(playback.point().motion.finish).toBeNull()
    playback.seek(fixed.since + 1.5)
    expect(playback.point().motion.finish).toEqual(fixed)
    playback.seek(fixed.since - 0.1)
    expect(playback.point().motion.finish).toBeNull()
    playback.seek(fixed.since)
    expect(playback.point().motion.finish).toEqual(fixed)
  })
  it('keeps a free ride free of finish furniture even when the profile later has a target', async () => {
    const { ride, step } = rig()
    ride.start('demo')
    step(1000)
    expect(ride.finishPlace).toBeNull()
    expect(ride.motion.finish).toBeNull()
    const saved = (await ride.finish())!
    const replay = review(saved, { ...defaults, targetKm: 4 })
    expect(replay.playback.point().motion.finish).toBeNull()
  })
  it('announces distance and time in one notification if they land on the same step', async () => {
    const { ride, step } = rig()
    ride.updateProfile({ route: 'city', targetMinutes: 6, targetKm: 2.5 })
    ride.start('demo')
    for (let i = 0; i < 360; i++) step(1000)
    expect(ride.frame.distanceM).toBeGreaterThanOrEqual(2500)
    expect(ride.currentHighlight?.title).toBe('Beide Ziele erreicht')
    expect(ride.currentHighlight?.subtitle).toBe('2,5 km · 6 min')
    expect(ride.running).toBe(true)
    await ride.discard()
  })
  it('ends a lap goal on the line and keeps it exact through a reload', async () => {
    const { ride, step, journal } = rig()
    const targetKm = circuits.city.length / 1000
    ride.updateProfile({ route: 'city', targetKm })
    expect(readProfile().targetKm).toBe(targetKm)
    ride.start('demo')
    step(1000)
    await ride.checkpoint()
    const { ride: recovered, step: on } = rig(journal)
    recovered.recover(await journal.load(ride.session!.session.id))
    expect(recovered.profile.targetKm).toBe(targetKm)
    recovered.resume()
    let before = 0
    while (recovered.currentHighlight?.title !== 'Distanzziel erreicht') {
      before = recovered.frame.distanceM
      expect(before).toBeLessThan(circuits.city.length)
      on(1000)
    }
    expect(recovered.currentHighlight?.subtitle).toBe('1 Runde · 9,15 km')
    expect(recovered.frame.distanceM).toBeGreaterThanOrEqual(circuits.city.length)
    expect(recovered.frame.distanceM - before).toBeLessThan(20)
    const { entry } = (await recovered.finish())!
    expect(entry.targetKm).toBe(targetKm)
  })
  it('recovers across reloads, restores fractional seconds, records pauses and retains the original course', async () => {
    const { ride, step, journal } = rig()
    ride.updateProfile({ route: 'north', targetKm: 40, ftp: 244, weightKg: 70 })
    ride.previewAt(2420)
    ride.start('demo')
    for (let i = 0; i < 345; i++) step(16.66)
    await ride.checkpoint()
    const [entry] = await journal.list()
    expect(entry.status).toBe('open')
    const data = await journal.load(entry.id)
    expect(data.samples.length).toBe(5)
    expect(data.entry.state.samples.length).toBe(0)
    const recovered = rig(journal)
    recovered.ride.recover(data)
    expect(recovered.ride.frame).toEqual(ride.frame)
    expect(recovered.ride.distance).toBeCloseTo(2420 + ride.frame.distanceM)
    expect(recovered.ride.profile.targetKm).toBe(40)
    expect(recovered.ride.course.id).toBe('north')
    expect(recovered.ride.phase).toBe('paused')
    recovered.ride.updateProfile({ ftp: 155, route: 'city', weightKg: 90, targetKm: 80 })
    expect(recovered.ride.profile).toMatchObject({
      ftp: 244,
      route: 'north',
      weightKg: 70,
      targetKm: 40,
    })
    recovered.ride.resume()
    recovered.step(2240)
    recovered.ride.setDemoPower(0)
    recovered.step(1200)
    recovered.ride.pause()
    const result = (await recovered.ride.finish())!
    expect(result.entry.pauses.length).toBe(1)
    expect(result.samples).toHaveLength(9)
    expect(result.entry.state.frame.seconds).toBeCloseTo(9.1877, 4)
    expect((await journal.list()).length).toBe(1)
    const saved = await journal.load(entry.id)
    expect(saved).toEqual(result)
    expect(restoreEngine(saved).frame).toEqual(result.entry.state.frame)
    expect(toCsv(saved)).toContain('demo,sample,')
    expect(activitySeries(saved)).toHaveLength(10)
    await journal.remove(entry.id, saved.entry.revision)
    expect(await journal.list()).toEqual([])
    await expect(journal.load(entry.id)).rejects.toThrow('nicht gefunden')
  })
  it('serialises overlapping checkpoints and prevents stale tabs from overwriting or deleting a ride', async () => {
    const { ride, step, journal } = rig()
    ride.start('demo')
    step(5502)
    const jobs = [ride.checkpoint(), ride.checkpoint(), ride.checkpoint()]
    step(6184)
    await Promise.all(jobs)
    const [older] = await journal.list()
    const other = rig(journal)
    other.ride.recover(await journal.load(older.id))
    step(796)
    const result = (await ride.finish())!
    expect(result.samples.length).toBe(12)
    await expect(journal.remove(older.id, older.revision)).rejects.toThrow('zwischenzeitlich')
    await other.ride.finish()
    expect(other.ride.phase).toBe('paused')
    expect(other.ride.warning).toContain('Fenster')
    expect(other.ride.currentActivity()?.samples.length).toBe(11)
    expect(await journal.load(older.id)).toEqual(result)
  })
  it('pauses a stale tab once, keeps its own export and releases only that local copy', async () => {
    const { ride, step, journal } = rig()
    ride.start('demo')
    step(1700)
    await ride.checkpoint()
    const active = (await journal.list())[0]
    const writer = rig(journal)
    writer.ride.recover(await journal.load(active.id))
    writer.ride.resume()
    writer.step(800)
    const saved = await writer.ride.finish()
    const calls = vi.spyOn(journal, 'append')
    const remove = vi.spyOn(journal, 'remove')
    step(2500)
    await ride.checkpoint()
    expect(ride.phase).toBe('paused')
    expect(ride.session?.conflict).toBe(true)
    expect(ride.pauseReason).toContain('Fenster')
    ride.resume()
    step(30_000)
    expect(ride.phase).toBe('paused')
    await ride.checkpoint()
    const own = ride.currentActivity()!
    expect(own.entry.state.frame.seconds).toBeCloseTo(4.2)
    expect(toCsv(own)).toContain('demo,sample,')
    expect(toTcx(own)).toContain('TrainingCenterDatabase')
    expect(calls).toHaveBeenCalledTimes(1)
    ride.leaveConflict()
    expect(ride.phase).toBe('ready')
    expect(ride.session).toBeNull()
    expect(remove).not.toHaveBeenCalled()
    expect(await journal.load(active.id)).toEqual(saved)
    ride.start('demo')
    step(200)
    ride.leaveConflict()
    expect(ride.phase).toBe('riding')
  })

  it('protects another tab when a paused ride was modified just before removal', async () => {
    const { ride, step, journal } = rig()
    ride.start('demo')
    step(2400)
    ride.pause()
    await ride.checkpoint()
    const id = ride.session!.session.id
    const writer = rig(journal)
    writer.ride.recover(await journal.load(id))
    const saved = await writer.ride.finish()
    await expect(ride.discard()).rejects.toThrow('zwischenzeitlich')
    expect(ride.session?.conflict).toBe(true)
    ride.leaveConflict()
    expect(ride.phase).toBe('ready')
    expect(await journal.load(id)).toEqual(saved)
  })

  it('deletes saved checkpoints on explicit discard', async () => {
    const { ride, step, journal } = rig()
    ride.start('demo')
    step(6300)
    await ride.discard()
    expect(ride.phase).toBe('ready')
    expect(await journal.list()).toEqual([])
  })
  it('keeps unsaved data after a storage exception and supports retry', async () => {
    const { ride, step, journal } = rig()
    ride.start('demo')
    step(1600)
    ride.pause()
    await ride.checkpoint()
    vi.spyOn(journal, 'append').mockRejectedValueOnce(new Error('quota'))
    expect(await ride.finish()).toBeUndefined()
    expect(ride.phase).toBe('paused')
    expect(ride.currentActivity()?.samples.length).toBe(1)
    expect((await ride.finish())?.entry.status).toBe('saved')
  })
  it('accepts a fraction of a second and restores a completed second without duplicating it', async () => {
    const { ride, step, journal } = rig()
    for (const interval of [53, 1000, 2000, 3888]) {
      ride.start('demo')
      step(interval)
      const result = (await ride.finish())!
      expect(restoreEngine(await journal.load(result.entry.id)).frame.seconds).toBeCloseTo(
        interval / 1000,
      )
    }
  })
})
describe('profile, milestones and reports', () => {
  it('validates stored options and saves only a stable training configuration', () => {
    const { ride } = rig()
    expect(normalize({ scenicCamera: false }).scenicCamera).toBe(false)
    expect(normalize({}).scenicCamera).toBe(true)
    expect(normalize({ weightKg: 999, bikeKg: -1, ftp: NaN })).toEqual(defaults)
    ride.updateProfile({ ftp: 238, targetKm: 40, rider: { ...defaults.rider, kit: 'leader' } })
    expect(readProfile()).toEqual(ride.profile)
    expect(readProfile().rider.bike).toBe('#f5efdf')
  })
  it('triggers an absolute distance goal even when the ride started in the middle of a lap', async () => {
    const { ride, step } = rig()
    ride.updateProfile({ targetKm: 0.1 })
    ride.previewAt(circuits.city.length - 40)
    ride.start('demo')
    while (ride.frame.distanceM < 100) step(600)
    expect(ride.currentHighlight?.title).toBe('Distanzziel erreicht')
    expect(ride.running).toBe(true)
    await ride.finish()
  })
  it('weights the power of rides by time, respects partial seconds and leaves missing data blank', async () => {
    const { ride, step, trainer } = rig()
    trainer(100)
    step(1000)
    const first = (await ride.finish())!
    trainer(150)
    ride.receive('heart', { heartRateBpm: 120 })
    step(2000)
    ride.receive('heart', { heartRateBpm: 140 })
    step(500)
    const second = (await ride.finish())!
    expect(average(activitySeries(first), 'heartRateBpm')).toBeUndefined()
    expect(average(activitySeries(second), 'heartRateBpm')).toBeCloseTo(124)
    expect(total([first.entry, second.entry]).watts).toBeCloseTo(475 / 3.5)
    const days = calendar([first.entry, second.entry], Date.now())
    expect(days).toHaveLength(28)
    expect(days.at(-1)?.count).toBe(2)
  })
})

describe('rider appearance and sound', () => {
  it('keeps prior mute decisions, the figure and the two independent mix levels', () => {
    const { ride } = rig()
    expect(normalize({ sound: false })).toMatchObject({
      sound: false,
      bikeVolume: 0.55,
      ambientVolume: 0.4,
    })
    expect(normalize({ sound: true, bikeVolume: NaN, ambientVolume: 2 })).toEqual(defaults)
    ride.updateProfile({
      rider: { ...ride.profile.rider, athlete: 'woman' },
      bikeVolume: 0,
      ambientVolume: 0.25,
    })
    expect(readProfile()).toMatchObject({
      rider: { athlete: 'woman' },
      sound: true,
      bikeVolume: 0,
      ambientVolume: 0.25,
    })
  })
  it('suspends a drink with its ride and keeps it out of saved samples', async () => {
    const { ride, step } = rig()
    expect(ride.drinkNow()).toBe(false)
    ride.start('demo')
    step(4000)
    expect(ride.drinkNow()).toBe(true)
    step(2600)
    const phase = ride.motion.drinkPhase
    expect(phase).toBeCloseTo(2.6 / 6.6)
    ride.pause()
    step(10000)
    expect(ride.drinkNow()).toBe(false)
    expect(ride.motion.drinkPhase).toBe(phase)
    ride.resume()
    step(4400)
    expect(ride.motion.drinkPhase).toBe(0)
    const result = await ride.finish()
    expect(result!.samples).toHaveLength(11)
    expect(result!.entry.bottleMovesMs).toEqual([4000])
    expect(JSON.stringify(result)).not.toContain('drinkPhase')
    const { playback } = review(result!, defaults)
    playback.seek(6.6)
    expect(playback.point().motion.drinkPhase).toBeCloseTo(phase!)
    playback.seek(0)
    expect(playback.point().motion.drinkPhase).toBe(0)
    playback.seek(10.98)
    expect(playback.point().motion.drinkPhase).toBe(0)
    expect(toCsv(result!)).not.toMatch(/bottle|drink|trink/i)
  })
  it('resumes a bottle movement after recovery and records later cues once without changing old snapshots', async () => {
    const { ride, step, journal } = rig()
    ride.start('demo')
    step(2800)
    expect(ride.drinkNow()).toBe(true)
    step(1700)
    ride.pause()
    await ride.checkpoint()
    const item = await journal.load(ride.currentActivity()!.entry.id)
    const restored = rig(journal)
    restored.ride.recover(item)
    expect(restored.ride.motion.drinkPhase).toBeCloseTo(ride.motion.drinkPhase!)
    restored.ride.resume()
    restored.step(1800)
    expect(restored.ride.drinkNow()).toBe(false)
    restored.step(5300)
    expect(restored.ride.drinkNow()).toBe(true)
    restored.step(4610)
    const result = (await restored.ride.finish())!
    expect(result.entry.bottleMovesMs).toEqual([2800, 11600])
    expect(item.entry.bottleMovesMs).toEqual([2800])
    const { playback: p } = review(await journal.load(result.entry.id), defaults)
    p.seek(3.1)
    p.nextBottle()
    expect(p.orbit?.yaw).toBeGreaterThan(1.5)
    expect(p.seconds).toBeCloseTo(10.9)
    p.nextBottle()
    expect(p.seconds).toBeCloseTo(2.1)
    p.seek(14.9)
    expect(p.point().motion.drinkPhase).toBeCloseTo(0.5)
    const legacy = { ...result, entry: { ...result.entry, bottleMovesMs: undefined } }
    const { playback: old } = review(legacy, defaults, 14.9)
    old.nextBottle()
    expect(old.seconds).toBeCloseTo(14.9)
    expect(old.point().motion.drinkPhase).toBe(0)
  })
  it('preserves automatic bottle timing without storing per-frame animation state', async () => {
    const { ride, step } = rig()
    ride.start('demo')
    for (let i = 0; i < 60; i++) step(1000)
    const result = (await ride.finish())!
    expect(result.entry.bottleMovesMs).toHaveLength(1)
    expect(result.entry.bottleMovesMs![0]).toBeGreaterThanOrEqual(24000)
  })
})
