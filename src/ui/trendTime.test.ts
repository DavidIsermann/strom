import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { buildTrends } from '../trends'
import { activity, engine } from '../trends/fixtures.test-helper'
import { TrendView } from './TrendView'

// Entirely synthetic numbers.
beforeEach(() => {
  vi.stubGlobal('innerWidth', 1440)
  vi.stubGlobal('innerHeight', 900)
})
afterEach(() => vi.unstubAllGlobals())

const nothing = () => {}
function page(seconds: number) {
  const { entry } = activity(engine())
  const state = { ...entry.state, frame: { ...entry.state.frame, seconds, distanceM: 0 } }
  const now = new Date(2025, 0, 3, 15).getTime()
  const trends = buildTrends([{ ...entry, state }], { source: 'trainer', days: 7, now })
  return renderToStaticMarkup(
    createElement(TrendView, {
      source: 'trainer',
      setSource: nothing,
      days: 7,
      setDays: nothing,
      trends,
      filter: nothing,
      resetFilter: nothing,
      openRides: [],
      hasActivity: true,
      loading: false,
      busy: false,
      sample: false,
      toggleSample: nothing,
      show: nothing,
      close: nothing,
      notes: null,
    }),
  )
}
/** The same riding time on its lane, as "1 min", and on the card of the ride, as "0:01 h". */
function times(seconds: number) {
  const html = page(seconds)
  const lane = html.match(/<span>Fahrzeit<\/span><strong>(.*?)<\/strong>/)![1]
  const card = html.match(/<small>[^<]* · ([^<]*(?:&lt; )?[^<]*)<\/small>/)![1]
  const plain = (text: string) =>
    text
      .replace(/<[^>]*>/g, '')
      .replace('&lt;', '<')
      .replace(/\s+/g, ' ')
      .trim()
  return [plain(lane), plain(card)]
}

it('cuts the riding time to the same full minute on the lane and on the card', () => {
  expect([60, 90, 119, 120, 3599, 3600, 5430].map(times)).toEqual([
    ['1 min', '0:01 h'],
    ['1 min', '0:01 h'],
    ['1 min', '0:01 h'],
    ['2 min', '0:02 h'],
    ['59 min', '0:59 h'],
    ['1 h 0 min', '1:00 h'],
    ['1 h 30 min', '1:30 h'],
  ])
})

it('keeps the seconds of rides below one minute', () => {
  expect([0.4, 1, 45.7, 59.9].map(times)).toEqual([
    ['< 1 s', '< 1 s'],
    ['1 s', '1 s'],
    ['45 s', '45 s'],
    ['59 s', '59 s'],
  ])
})

it('does not lose a minute to the fractions of a sum', () => {
  expect(times(60 - 1e-9)).toEqual(['1 min', '0:01 h'])
  expect(times(120 - 1e-9)).toEqual(['2 min', '0:02 h'])
})
