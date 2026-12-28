import { execFileSync } from 'node:child_process'
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { RideEngine } from '../ride'
import { Journal, type Activity, type Break, type Source } from '../storage/journal'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { toCsv, toTcx } from './index'

const start = '2026-03-28T23:59:58.125Z'
const ride = () => new RideEngine({ weightKg: 73, bikeKg: 9, ftp: 210 }, () => 3)

function activity(engine: RideEngine, pauses: Break[] = [], source: Source = 'trainer'): Activity {
  const { samples, ...state } = engine.snapshot()
  return {
    entry: {
      id: 'private-id',
      startedAt: Date.parse(start),
      route: 'north',
      startM: 12345,
      source,
      pauses,
      calibrated: true,
      targetMinutes: 45,
      updatedAt: Date.parse('2026-03-30T00:00:00Z'),
      status: 'saved',
      revision: 1,
      state: { ...state, samples: [] },
    },
    samples,
  }
}

function mixedRide() {
  const engine = ride()
  engine.advance(0.75, { powerW: 201, heartRateBpm: 120, cadenceRpm: 90 })
  engine.advance(0.25, { powerW: 0, heartRateBpm: 122, cadenceRpm: 0 })
  engine.advance(1, { powerW: 0, cadenceRpm: 0 })
  engine.advance(0.125, { powerW: 100 })
  engine.advance(0.125, { powerW: 201, cadenceRpm: 87, heartRateBpm: 123 })
  return activity(engine, [
    { at: 1, duration: 10.5 },
    { at: 1.75, duration: 2 },
    { at: 2, duration: 0 },
  ])
}

const header =
  'source,event,timestamp_utc,active_s,elapsed_s,duration_s,power_w,cadence_rpm,heart_rate_bpm,' +
  'virtual_distance_m,virtual_speed_mps,virtual_grade_pct,virtual_ascent_m,work_kj'

describe('CSV', () => {
  it('distinguishes missing readings, zeroes and pauses, and keeps interval means unrounded', () => {
    const data = mixedRide()
    const csv = toCsv(data)
    const [columns, ...lines] = csv.split('\r\n')
    expect(columns).toBe(header)
    expect(lines.pop()).toBe('')
    const rows = lines.map((line) => line.split(','))
    expect(rows.every((row) => row.length === columns.split(',').length)).toBe(true)
    expect(rows.map((row) => row.slice(0, 9))).toEqual([
      ['trainer', 'sample', '2026-03-28T23:59:59.125Z', '1', '1', '1', '150.75', '67.5', '120.5'],
      ['trainer', 'pause', '2026-03-28T23:59:59.125Z', '1', '1', '10.5', '', '', ''],
      ['trainer', 'pause', '2026-03-29T00:00:10.375Z', '1.75', '12.25', '2', '', '', ''],
      ['trainer', 'sample', '2026-03-29T00:00:12.625Z', '2', '14.5', '1', '0', '0', ''],
      ['trainer', 'sample', '2026-03-29T00:00:12.875Z', '2.25', '14.75', '0.25', '150.5', '', ''],
    ])
    expect(rows[1].slice(9)).toEqual(['', '', '', '', ''])
    const f = data.entry.state.frame
    expect(rows[4].slice(9).map(Number)).toEqual([f.distanceM, f.speedMps, 3, f.ascentM, f.workKj])
  })
})

const tracks = (tcx: string) => Array.from(tcx.matchAll(/<Track>([\s\S]*?)<\/Track>/g), (m) => m[1])
const times = (track: string) => Array.from(track.matchAll(/<Time>([^<]+)<\/Time>/g), (m) => m[1])

describe('TCX', () => {
  it('records active totals, starts a new track on resume and leaves fractional pause distances unknown', () => {
    const data = mixedRide()
    const tcx = toTcx(data)
    expect(tcx).toContain('xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"')
    expect(tcx).toContain('xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2"')
    expect(tcx).toContain('<Activity Sport="Biking">')
    expect(tcx).toContain(`<Id>${start}</Id>`)
    expect(tcx).toContain(`<Lap StartTime="${start}">`)
    expect(tcx).toContain('<TotalTimeSeconds>2.25</TotalTimeSeconds>')
    expect(tcx).toContain(`<DistanceMeters>${data.entry.state.frame.distanceM}</DistanceMeters>`)
    expect(tcx).toContain('<Calories>0</Calories>')
    const segments = tracks(tcx)
    expect(segments.map(times)).toEqual([
      [start, '2026-03-28T23:59:59.125Z'],
      ['2026-03-29T00:00:09.625Z', '2026-03-29T00:00:10.375Z'],
      ['2026-03-29T00:00:12.375Z', '2026-03-29T00:00:12.625Z', '2026-03-29T00:00:12.875Z'],
    ])
    expect(segments[0]).toContain('<DistanceMeters>0</DistanceMeters>')
    expect(segments[1]).toContain(`<DistanceMeters>${data.samples[0].distanceM}</DistanceMeters>`)
    expect(segments[1]).toContain('<Trackpoint><Time>2026-03-29T00:00:10.375Z</Time></Trackpoint>')
    expect(segments[2]).toContain('<Trackpoint><Time>2026-03-29T00:00:12.375Z</Time></Trackpoint>')
  })

  it('writes bike cadence, pulse and watts only for measured intervals, rounding to TCX integers', () => {
    const xml = toTcx(mixedRide())
    expect(xml.match(/<ns3:Watts>\d+<\/ns3:Watts>/g)).toEqual([
      '<ns3:Watts>151</ns3:Watts>',
      '<ns3:Watts>0</ns3:Watts>',
      '<ns3:Watts>151</ns3:Watts>',
    ])
    expect(xml.match(/<Cadence>\d+<\/Cadence>/g)).toEqual([
      '<Cadence>68</Cadence>',
      '<Cadence>0</Cadence>',
    ])
    expect(xml.match(/<HeartRateBpm>/g)).toHaveLength(1)
    expect(xml).toContain('<HeartRateBpm><Value>121</Value></HeartRateBpm>')
    expect(xml).toContain('<ns3:AvgWatts>84</ns3:AvgWatts>')
    expect(xml).toContain('<ns3:MaxWatts>201</ns3:MaxWatts>')
  })

  it('omits unrepresentable TCX values instead of saturating them or losing CSV data', () => {
    const engine = ride()
    engine.advance(1, { powerW: 65535, cadenceRpm: 254, heartRateBpm: 255 })
    engine.advance(1, { powerW: 65536, cadenceRpm: 255, heartRateBpm: 256 })
    const data = activity(engine)
    const tcx = toTcx(data)
    expect(tcx).toContain('<Cadence>254</Cadence>')
    expect(tcx).toContain('<Value>255</Value>')
    expect(tcx).toContain('<ns3:Watts>65535</ns3:Watts>')
    expect(tcx).not.toMatch(/<Cadence>255|<Value>256|>65536</)
    expect(toCsv(data)).toContain(',65536,255,256,')
  })
})

describe('both formats', () => {
  it('exports identical data before and after a paused workout is saved in separate journal chunks', async () => {
    let ms = 0
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => Date.parse(start) + ms)
    try {
      const journal = new Journal('strom-export-test')
      const workout = new Workout(journal, defaults, () => ms)
      workout.start('demo')
      workout.setDemoPower(200)
      ms = 1250
      workout.pause()
      await workout.checkpoint()
      ms += 4500
      workout.resume()
      workout.setDemoPower(0)
      ms += 1000
      workout.tick()
      const live = workout.currentActivity()!
      const saved = await workout.finish()
      const loaded = await journal.load(saved!.entry.id)
      expect(loaded.samples.map((s) => s.powerW)).toEqual([200, 50])
      expect(loaded.entry.pauses).toEqual([{ at: 1.25, duration: 4.5 }])
      expect(toCsv(loaded)).toEqual(toCsv(live))
      expect(toTcx(loaded)).toEqual(toTcx(live))
      expect(toCsv(loaded)).toContain('demo,sample,2026-03-29T00:00:04.875Z,2.25,6.75,0.25,0,0,,')
    } finally {
      clock.mockRestore()
    }
  })

  it('exports no measurements for an empty session, including no synthetic 0 W', () => {
    const empty = activity(ride())
    expect(toCsv(empty)).toBe(header + '\r\n')
    expect(toTcx(empty)).not.toMatch(/<Track|Watts|Cadence|HeartRate/)
    expect(toTcx(empty)).toContain('<TotalTimeSeconds>0</TotalTimeSeconds>')
  })

  it('preserves a demo shorter than one second, including submillisecond time', () => {
    const engine = ride()
    engine.advance(0.00025, { powerW: 0, cadenceRpm: 0 })
    const data = activity(engine, [], 'demo')
    const csv = toCsv(data)
    const tcx = toTcx(data)
    expect(csv).toContain('demo,sample,2026-03-28T23:59:58.125250Z,0.00025,0.00025,0.00025,0,0,,')
    expect(tcx).toContain('Demo')
    expect(tcx).toContain('<Time>2026-03-28T23:59:58.125250Z</Time>')
    expect(tcx).toContain('<ns3:Watts>0</ns3:Watts>')
  })

  it('does not expose the profile, route, identifier or coordinates, change inputs or consult the clock', () => {
    const data = mixedRide()
    const before = structuredClone(data)
    for (const serialize of [toCsv, toTcx]) {
      const file = serialize(data)
      expect(file).not.toMatch(
        /private-id|north|latitude|longitude|position|altitude|weight|ftp|NaN|undefined/i,
      )
      expect(serialize(data)).toBe(file)
    }
    expect(data).toEqual(before)
  })

  it('handles multi-hour recordings with many pauses and no duplicate final sample', () => {
    const engine = ride()
    const seconds = 3 * 3600
    engine.advance(seconds, { powerW: 0 })
    const pauses = Array.from({ length: seconds - 1 }, (_, i) => ({ at: i + 1, duration: 0.1 }))
    const data = activity(engine, pauses)
    const csv = toCsv(data)
    const tcx = toTcx(data)
    expect(csv.match(/,sample,/g)).toHaveLength(seconds)
    expect(tcx.match(/<ns3:Watts>/g)).toHaveLength(seconds)
    expect(tcx.match(/<Track>/g)).toHaveLength(seconds)
    expect(tcx).toContain('<TotalTimeSeconds>10800</TotalTimeSeconds>')
    expect(tcx).toContain('<Time>2026-03-29T03:17:58.025Z</Time>')
    expect(csv).toContain('2026-03-29T03:17:58.025Z,10800,11879.9,1,0,')
  })
})

// Optional local integration check. Neither the test suite nor the app fetches schemas.
const schema = process.env.STROM_TCX_SCHEMA
if (schema) {
  it('validates against both local Garmin schemas with libxml2', () => {
    const validate = (input: string) => {
      execFileSync('xmllint', ['--nonet', '--noout', '--schema', schema, '-'], {
        input,
        stdio: 'pipe',
      })
    }
    const xml = toTcx(mixedRide())
    const demo = ride()
    demo.advance(0.00025, { powerW: 0, cadenceRpm: 0 })
    validate(xml)
    validate(toTcx(activity(ride())))
    validate(toTcx(activity(demo, [], 'demo')))
    // The base schema alone silently accepts invalid ActivityExtension elements.
    expect(() => validate(xml.replace('<ns3:Watts>151', '<ns3:Watts>151.5'))).toThrow()
  })
}
