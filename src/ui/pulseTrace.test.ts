import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { recordedPulseZone } from '../training/analysis'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { RideReport } from './RideReport'

const tab = vi.hoisted(() => ({ kind: 'powerW' }))
// Static markup has no clicks. Open the report on the requested chart instead.
vi.mock('react', async (load) => {
  const react = await load<typeof import('react')>()
  return {
    ...react,
    useState: (init: unknown) =>
      react.useState(
        init === 'powerW' || (init === 'heartRateBpm' && !/power|speed/.test(tab.kind))
          ? tab.kind
          : init,
      ),
  }
})
vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)
beforeEach(() => {
  tab.kind = 'heartRateBpm'
})

const target = { min: 121, max: 139 }
const nothing = () => {}

function report({ zone = true, pulse = true, demo = false } = {}) {
  let ms = 0
  const ride = new Workout(undefined, { ...defaults, pulseTarget: zone ? target : undefined }, () => ms)
  const advance = (seconds: number, bpm?: number) => {
    for (let i = 0; i < seconds * 2; i++) {
      if (!demo) ride.receive('trainer', { powerW: 130, cadenceRpm: 80 })
      if (bpm) ride.receive('heart', { heartRateBpm: bpm })
      ms += 500
      ride.tick()
    }
  }
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  if (!demo) ride.receive('trainer', { powerW: 130, cadenceRpm: 80 })
  ride.start(demo ? 'demo' : 'trainer')
  advance(4, pulse ? 118 : undefined)
  advance(12)
  advance(4, pulse ? 130 : undefined)
  const activity = ride.currentActivity()!
  const html = renderToStaticMarkup(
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
    }),
  )
  return { html, zone: recordedPulseZone(activity.entry) }
}
const hint = /lane-band|Deine Zone/

it('names the recorded limits beside the pulse curve and keeps the measured time visible', () => {
  const { html, zone } = report()
  expect(zone!.target).toEqual(target)
  expect(html).toContain('aria-label="Puls im Verlauf"')
  expect(html).toContain('lane-band')
  expect(html).toContain('Deine Zone 2 · 121–139 bpm')
  expect(html).toContain('mit Pulswert')
  // The part without a pulse is marked on its lane.
  expect(html.match(/lane-gap/g)).toHaveLength(1)
})

it.each(['powerW', 'speedMps', 'gradePercent', 'cadenceRpm'])('shows no target on %s', (kind) => {
  tab.kind = kind
  const { html, zone } = report()
  expect(zone).toBeDefined()
  expect(html).toContain('lane-slider')
  expect(html).not.toMatch(hint)
})

it('shows no target without limits, without a measurement or in a demo', () => {
  const free = report({ zone: false }).html
  expect(free).toContain('mit Pulswert')
  expect(free).not.toMatch(hint)
  expect(report({ pulse: false }).html).not.toMatch(hint)
  expect(report({ demo: true }).html).not.toMatch(hint)
})
