import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { Journal, type Activity } from '../storage/journal'
import { exportArchive, previewArchive } from '../storage/archive'
import { activitySensors, buildTrends } from '../trends'
import { activitySeries, recordedPulseZone, sensorSummary } from './analysis'
import { defaults } from './profile'
import { Workout } from './session'

// Entirely synthetic. A trainer without pulse and a separate, deliberately sparse strap.
// The reference below shares no code with the app: it works on whole tenths of a
// millisecond and knows only the packets that were sent and the two documented lifetimes.
const epoch = Date.parse('2026-06-17T16:00:00.000Z')
const second = 10_000
const pulseLife = 7 * second
const target = { min: 120, max: 140 }
afterEach(() => vi.restoreAllMocks())

type Span = { from: number; to: number; bpm: number }

function reference(spans: readonly Span[], total: number) {
  const inTarget = ({ bpm }: Span) => bpm >= target.min && bpm <= target.max
  const time = (list: readonly Span[]) => list.reduce((sum, s) => sum + s.to - s.from, 0) / second
  // A second has a mean only if the pulse covers it completely, as documented.
  const covered = new Map<number, { ticks: number; area: number }>()
  for (const { from, to, bpm } of spans) {
    for (let at = from; at < to;) {
      const slot = Math.floor(at / second)
      const end = Math.min(to, (slot + 1) * second)
      const cell = covered.get(slot) ?? { ticks: 0, area: 0 }
      covered.set(slot, { ticks: cell.ticks + end - at, area: cell.area + bpm * (end - at) })
      at = end
    }
  }
  let ticks = 0
  let area = 0
  const means = new Map<number, number>()
  for (const [slot, cell] of covered) {
    if (cell.ticks !== Math.min(second, total - slot * second)) continue
    means.set(slot, cell.area / cell.ticks)
    ticks += cell.ticks
    area += cell.area
  }
  return {
    measured: time(spans),
    inZone: time(spans.filter(inTarget)),
    seconds: ticks / second,
    mean: ticks ? area / ticks : undefined,
    means,
  }
}

type Ending = 'covered' | 'late'
async function simulate(
  minutes: number,
  limits: typeof target | undefined,
  seed: number,
  ending: Ending,
) {
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  // An origin like performance.now() late in a session, inexact as a binary fraction.
  const origin = 12_345_677
  let now = origin
  vi.spyOn(Date, 'now').mockImplementation(() => epoch + Math.floor((now - origin) / 10))
  const journal = new Journal('thin-pulse-' + crypto.randomUUID())
  const attach = () => {
    const ride = new Workout(journal, { ...defaults, pulseTarget: limits }, () => now / 10)
    ride.devices.trainer = { name: 'Synthetisch', protocol: 'FTMS', disconnect: async () => {} }
    return ride
  }
  let ride = attach()
  let send: (bpm: number) => void = () => {}
  let drop = () => {}
  const strap = async () => {
    const paired = await ride.pair('heart', async (data, lost) => {
      send = (heartRateBpm) => data({ heartRateBpm })
      drop = lost
      return { name: 'Gurt', protocol: 'HRS', disconnect: async () => {} }
    })
    expect(paired).toBe(true)
  }
  await strap()

  const spans: Span[] = []
  let active = 0
  let last: { bpm: number; until: number } | undefined
  let watts = now
  const beat = (bpm: number) => {
    send(bpm)
    last = { bpm, until: now + pulseLife }
  }
  const lose = () => {
    drop()
    last = undefined
  }
  /** Let the clock run while riding. `gap` is the time between two pulse packets. */
  const go = (seconds: number, gap?: () => number, bpm = () => 105 + Math.floor(50 * random())) => {
    const end = now + Math.round(seconds * second)
    let next = gap ? now : Infinity
    while (now < end) {
      if (now >= watts) {
        ride.receive('trainer', { powerW: 120 + Math.floor(90 * random()) })
        watts = now + second
      }
      if (now >= next) {
        beat(bpm())
        next = now + Math.round(gap!() * second)
      }
      const to = Math.min(end, watts, next, now + 1000 + Math.floor(1500 * random()))
      const until = Math.min(to, last?.until ?? 0)
      if (last && until > now) spans.push({ from: active, to: active + until - now, bpm: last.bpm })
      active += to - now
      now = to
      ride.tick()
      expect(ride.phase).toBe('riding')
      expect(ride.pulse).toBe(last && last.until > now ? last.bpm : undefined)
    }
  }
  /** A single packet at the start, live throughout. */
  const hold = (seconds: number, bpm: number) =>
    go(
      seconds,
      () => 60,
      () => bpm,
    )
  const rest = (seconds: number) => {
    ride.pause()
    now += Math.round(seconds * second)
    ride.tick()
  }
  const resume = () => {
    ride.receive('trainer', { powerW: 140 })
    watts = now + second
    ride.resume()
    expect(ride.phase).toBe('riding')
  }

  ride.receive('trainer', { powerW: 130 })
  watts = now + second
  ride.start('trainer')
  // The strap wakes up late.
  go(47.3)
  expect(recordedPulseZone(ride.currentActivity()!.entry)).toBeUndefined()
  // Both limits and their neighbours, with a short gap inside the lifetime.
  for (const bpm of [119, 120, 140, 141]) hold(2.35, bpm)
  // The strap sends exactly at its expiry, just before and just after.
  go(70, () => 7)
  go(70, () => 6.9999)
  go(70, () => 7.0001)
  hold(2.5, 1)
  hold(2.5, 255)

  const part = (minutes * 60 - active / second) / 5
  go(part, () => 1)
  // A pause with a live strap must not count, neither its time nor its packets.
  ride.pause()
  for (let i = 0; i < 40; i++) {
    now += second
    beat(130)
    ride.tick()
  }
  resume()
  go(part, () => 4 + 12 * random())
  // The rider climbs off. Only the 4.5 seconds of the last power reading still count,
  // even though the strap stays live and the throttled tab wakes up much later.
  ride.receive('trainer', { powerW: 90 })
  beat(133)
  spans.push({ from: active, to: active + 4.5 * second, bpm: 133 })
  active += 4.5 * second
  now += 6 * second
  ride.tick()
  expect(ride.phase).toBe('paused')
  expect(ride.pulse).toBe(133)
  now += 20 * second
  resume()
  last = undefined
  // A long dropout with a lost connection, then the strap returns.
  beat(131)
  lose()
  go(part * 0.6)
  await strap()
  go(part * 0.4, () => 9 + 3 * random())

  // The tab is reloaded in a pause.
  rest(33.7)
  await ride.checkpoint()
  const before = ride.currentActivity()!
  const [open] = await journal.list()
  ride = attach()
  ride.recover(await journal.load(open.id))
  expect(recordedPulseZone(ride.currentActivity()!.entry)).toEqual(recordedPulseZone(before.entry))
  last = undefined
  await strap()
  resume()
  go(part, () => 1 + 8 * random())
  go(part, () => 25)
  // Stop within a second. Either the pulse covers its recorded part completely, or it
  // only returns in the middle, so the live reading has a pulse but the interval has none.
  lose()
  await strap()
  go(1.3 - (active % second) / second)
  hold(ending === 'covered' ? 1.1321 : 0.2321, 128)
  expect(ride.frame.heartRateBpm).toBe(128)
  const saved = (await ride.finish())!
  return { journal, saved, active, reference: reference(spans, active) }
}

function check(activity: Activity, expected: ReturnType<typeof reference>, active: number) {
  const { frame } = activity.entry.state
  expect(frame.seconds).toBeCloseTo(active / second, 6)
  const series = activitySeries(activity)
  const wrong = series.filter((row, slot) => {
    const mean = expected.means.get(slot)
    return mean === undefined
      ? row.heartRateBpm !== undefined
      : !(Math.abs(row.heartRateBpm! - mean) < 1e-6)
  })
  expect(wrong.map((row) => row.seconds)).toEqual([])
  const report = sensorSummary(series, 'heartRateBpm')
  const trend = activitySensors(activity)
  expect(report.seconds).toBeCloseTo(expected.seconds, 6)
  expect(report.mean).toBeCloseTo(expected.mean!, 6)
  expect(trend.heartRateSeconds).toBeCloseTo(expected.seconds, 6)
  expect(trend.avgHeartRateBpm).toBeCloseTo(expected.mean!, 6)
}

it.each([
  [60, 11, 'covered'],
  [85, 23, 'late'],
  [110, 37, 'covered'],
] as const)('matches an independent reference over %i minutes', async (minutes, seed, ending) => {
  const { journal, saved, active, reference } = await simulate(minutes, target, seed, ending)
  const loaded = await journal.load(saved.entry.id)
  // The same ride again from a backup file, in another browser.
  const copy = new Journal('thin-pulse-' + crypto.randomUUID())
  const { blob } = await exportArchive(journal)
  await (await previewArchive(copy, blob)).apply()
  const [backup] = await copy.list()
  expect(backup.sensorSummary).toEqual(saved.entry.sensorSummary)
  for (const activity of [saved, loaded, await copy.load(backup.id)]) {
    check(activity, reference, active)
    const zone = recordedPulseZone(activity.entry)!
    expect(zone.target).toEqual(target)
    expect(zone.measuredSeconds).toBeCloseTo(reference.measured, 6)
    expect(zone.inZoneSeconds).toBeCloseTo(reference.inZone, 6)
  }
  const { totals } = buildTrends(await journal.list(), { source: 'trainer', days: 7 }).current
  expect(totals.heartRateSeconds).toBeCloseTo(reference.seconds, 6)
  expect(totals.avgHeartRateBpm).toBeCloseTo(reference.mean!, 6)
  expect(totals.zone2Seconds).toBeCloseTo(reference.inZone, 6)
  expect(totals.zoneMeasuredSeconds).toBeCloseTo(reference.measured, 6)
})

it('keeps the pulse average and leaves time in target blank without limits', async () => {
  const { journal, saved, active, reference } = await simulate(60, undefined, 11, 'late')
  check(await journal.load(saved.entry.id), reference, active)
  expect(recordedPulseZone(saved.entry)).toBeUndefined()
  const { totals } = buildTrends(await journal.list(), { source: 'trainer', days: 7 }).current
  expect(totals.avgHeartRateBpm).toBeCloseTo(reference.mean!, 6)
  expect(totals.zone2Seconds).toBeNull()
  expect(totals.zoneMeasuredSeconds).toBe(0)
})
