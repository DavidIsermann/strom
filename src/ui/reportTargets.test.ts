import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RideEngine } from '../ride'
import type { Activity } from '../storage/journal'
import { activitySeries } from '../training/analysis'
import type { PulseSession } from '../training/pulse'
import { rideTargets } from '../training/sectionTargets'
import type { Section, StoredWorkout } from '../workout'
import { free, watts, zone } from '../workout/testing'
import { leaning } from './dataLanes'
import { measure } from './lanes'
import { reportLayout, reportSize } from './reportLayout'
import { targetText } from './reportTargets'
import { RideReport } from './RideReport'

const tab = vi.hoisted(() => ({ kind: 'heartRateBpm' }))
// Static markup has no clicks. Open the report on the requested chart instead.
vi.mock('react', async (load) => {
  const react = await load<typeof import('react')>()
  return {
    ...react,
    useState: (init: unknown) => react.useState(init === 'powerW' ? tab.kind : init),
  }
})
vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)
beforeEach(() => {
  tab.kind = 'heartRateBpm'
})

// Entirely synthetic numbers, no training advice.
const global = { target: { min: 90, max: 200 }, measuredSeconds: 10, inZoneSeconds: 9 }
const pulse = (min: number, max: number) => ({ ...zone, min, max })
type Part = [goal: Section['goal'], seconds: number, bpm?: number]

function activityOf(parts: Part[], more: Partial<PulseSession> = {}): Activity {
  const engine = new RideEngine({ weightKg: 70, bikeKg: 8, ftp: 200 }, () => 0)
  let clock = 0
  const sections = parts.map(([goal, seconds, heartRateBpm], i): Section => {
    engine.advance(seconds, { powerW: 100, heartRateBpm })
    const from = clock
    clock += seconds
    const begunBy = i ? 'change' : 'plan'
    return { phase: 'main', goal, begunBy, from, ...(i < parts.length - 1 && { to: clock }) }
  })
  const workout: StoredWorkout = {
    version: 2,
    sections,
    requests: [],
    clock,
    ceilingWatts: null,
    heldWatts: null,
  }
  const { samples, ...rest } = engine.snapshot()
  return {
    entry: {
      id: 'ride',
      source: 'trainer',
      route: 'city',
      startM: 0,
      startedAt: Date.UTC(2026, 0, 2),
      pauses: [],
      calibrated: false,
      targetMinutes: 0,
      workout,
      ...more,
      updatedAt: 0,
      status: 'saved',
      revision: 1,
      state: { ...rest, samples: [] },
    },
    samples: [...samples],
  }
}
const nothing = () => {}
const report = (activity: Activity, onWorkout?: () => void) =>
  renderToStaticMarkup(
    createElement(RideReport, {
      journal: undefined as never,
      activity,
      saved: true,
      sample: false,
      overview: nothing,
      close: nothing,
      remove: async () => {},
      error: null,
      busy: false,
      inRide: false,
      review: nothing,
      onWorkout,
    }),
  )
/** Left, top, width and height of every band. */
const bandsOf = (html: string) =>
  [...html.matchAll(/class="lane-band" style="([^"]*)"/g)].map(([, style]) => {
    const px = (name: string) => Number(style.match(new RegExp(`(?:^|;)${name}:([-\\d.]+)`))![1])
    return { left: px('left'), top: px('top'), width: px('width'), height: px('height') }
  })
const pulseMetric = (html: string) =>
  html
    .match(/<div class="report-pulse">(.*?)<\/div>/)?.[1]
    .replace(/<[^>]+>/g, ' ')
    .replace(/ +/g, ' ')
    .trim()
const legend = (html: string) => html.match(/<span class="report-target">([^<]*)</)?.[1]

const changing = () =>
  activityOf(
    [
      [zone, 100, 125],
      [watts(150), 100, 128],
      [pulse(110, 118), 50.5, 125],
      [pulse(140, 155), 149.5, 145],
    ],
    { pulseZone: global },
  )

describe('target bands in the ride report', () => {
  it('draws each target over its own section only', () => {
    const html = report(changing())
    const bands = bandsOf(html)
    const { rows } = reportLayout(reportSize(measure(1600, 900)), 2)
    const wide = rows.to - rows.from
    const seconds = bands.map(({ left, top, width, height }) => {
      // The band leans around its middle, so there it lies at its unslanted position.
      const from = (left - leaning(rows, rows.from, top + height / 2)) / wide
      return [from * 400, (from + width / wide) * 400].map((n) => Number(n.toFixed(4)))
    })
    expect(seconds).toEqual([
      [0, 100],
      [200, 250.5],
      [250.5, 400],
    ])
    // Same scale for all: 10, 8 and 15 bpm high, the last one on top.
    const bpm = bands[0].height / 10
    expect(bands[1].height / bpm).toBeCloseTo(8)
    expect(bands[2].height / bpm).toBeCloseTo(15)
    expect((bands[0].top - bands[2].top) / bpm).toBeCloseTo(25)
    expect((bands[1].top - bands[0].top) / bpm).toBeCloseTo(12)
    for (const { top, height } of bands) {
      expect(top).toBeGreaterThanOrEqual(rows.bases[2] - rows.heights[2] - 1e-6)
      expect(top + height).toBeLessThanOrEqual(rows.bases[2])
    }
  })

  it('counts the time in every own target and never names the global zone', () => {
    const html = report(changing())
    // The second shared by two targets belongs to neither.
    expect(pulseMetric(html)).toBe('Im Pulsziel , mit Puls und Ziel 04:59 04:09')
    expect(legend(html)).toBe('Pulsziel je Abschnitt')
    expect(html).not.toMatch(/Zone 2|90–200/)
  })

  it.each(['powerW', 'speedMps', 'gradePercent'])('draws none on %s', (kind) => {
    tab.kind = kind
    const html = report(changing())
    expect(bandsOf(html)).toEqual([])
    expect(legend(html)).toBeUndefined()
    expect(pulseMetric(html)).toContain('Im Pulsziel')
  })

  it('draws none for a workout without a pulse goal, although a global zone is stored', () => {
    const html = report(
      activityOf(
        [
          [watts(150), 60, 125],
          [free, 60, 125],
        ],
        { pulseZone: global },
      ),
    )
    expect(html).toContain('aria-label="Puls im Verlauf"')
    expect(bandsOf(html)).toEqual([])
    expect(html).not.toMatch(/Pulsziel|Zone 2/)
  })

  it('keeps the target of a section without a pulse, but claims no time in it', () => {
    const html = report(
      activityOf([
        [zone, 60],
        [watts(150), 60, 125],
      ]),
    )
    expect(bandsOf(html)).toHaveLength(1)
    expect(legend(html)).toBe('Pulsziel · 120–130 bpm')
    expect(pulseMetric(html)).toBeUndefined()
  })

  it('says that a damaged target is unreadable instead of drawing another one', () => {
    const damaged = { version: 3 } as unknown as StoredWorkout
    const html = report(activityOf([[zone, 60, 125]], { workout: damaged, pulseZone: global }))
    expect(bandsOf(html)).toEqual([])
    expect(pulseMetric(html)).toBe('Pulsziel nicht lesbar –')
    expect(legend(html)).toBe('Pulsziel nicht lesbar')
  })

  it('leaves a ride without a workout as it was', () => {
    const old = { workout: undefined, pulseZone: global }
    const html = report(activityOf([[free, 60, 125]], old))
    const { rows } = reportLayout(reportSize(measure(1600, 900)), 2)
    const [band, ...others] = bandsOf(html)
    expect(others).toEqual([])
    expect(band.width).toBeCloseTo(rows.to - rows.from, 3)
    expect(legend(html)).toBe('Deine Zone 2 · 90–200 bpm')
    expect(pulseMetric(html)).toBe('Zone 2 · 90–200 bpm , Puls gemessen 00:10 00:09')

    const unmeasured = { ...global, measuredSeconds: 0, inZoneSeconds: 0 }
    for (const pulseZone of [undefined, unmeasured]) {
      const html = report(activityOf([[free, 60, 125]], { ...old, pulseZone }))
      expect(bandsOf(html)).toEqual([])
      expect(html).not.toMatch(/Pulsziel|Zone 2/)
    }
  })
})

it('names the target of the second under the pointer', () => {
  const activity = changing()
  const samples = activitySeries(activity)
  const targets = rideTargets(activity, samples)
  const at = (second: number) => targetText(targets, samples[second - 1])
  expect([1, 100].map(at)).toEqual(Array(2).fill('Pulsziel · 120–130 bpm'))
  expect([101, 200].map(at)).toEqual(Array(2).fill('Hier ohne Pulsziel'))
  expect([201, 250].map(at)).toEqual(Array(2).fill('Pulsziel · 110–118 bpm'))
  expect(at(251)).toBe('Abschnittswechsel')
  expect([252, 400].map(at)).toEqual(Array(2).fill('Pulsziel · 140–155 bpm'))
})

it('offers the workout only with both a dialog to open and a stored plan', () => {
  const button = />Trainingsabschnitte<\/button>/
  const activity = changing()
  expect(report(activity, nothing)).toMatch(button)
  expect(report(activity)).not.toMatch(button)
  expect(report(activityOf([[free, 60, 125]], { workout: undefined }), nothing)).not.toMatch(button)
  // Too short for any other section of the ride.
  expect(report(activityOf([[zone, 3, 125]]), nothing)).toMatch(button)
})
