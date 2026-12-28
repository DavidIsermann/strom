import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { strip } from './dataLanes'
import { choiceTop, liveMeasure, liveRows, liveValues } from './liveLayout'

const css = ['data-page.css', 'live-ride.css']
  .map((file) => readFileSync(new URL('./' + file, import.meta.url), 'utf8'))
  .join('\n')
  .replace(/\/\*.*?\*\//gs, '')
/** Reads a length such as `max(12px, calc(var(--u) * 17))` from the last rule with this selector. */
function length(selector: string, property: string, u: number) {
  let found: string | undefined
  for (const [, names, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (names.trim() === selector)
      found = body.match(new RegExp(`(?:^|[\\s;])${property}:([^;]+)`))?.[1] ?? found
  if (!found) throw new Error(`${selector} has no ${property}`)
  const scaled = Number(found.match(/var\(--u\) \* ([\d.]+)/)?.[1] ?? 0) * u
  return Math.max(Number(found.match(/max\(\s*([\d.]+)px/)?.[1] ?? 0), scaled)
}

const low = [
  [667, 375],
  [844, 390],
  [932, 430],
  [1024, 500],
  [1366, 600],
] as const
const roomy = [
  [1280, 643],
  [1440, 830],
  [1600, 900],
  [1920, 1080],
  [1024, 690],
  [1024, 768],
  [1180, 740],
  [768, 1024],
  [820, 1180],
  [390, 844],
] as const
const cases = [...low, ...roomy].flatMap(([w, h]) =>
  [true, false].map((pulse) => [w, h, pulse] as const),
)

/** Line heights of the two fonts at `normal`. */
const geist = 1.3
const label = (u: number) => Math.max(13, 18 * u) * geist

/** Upper and lower end of the text of one lane, from the font sizes in the stylesheets. */
function value(width: number, height: number, pulse: boolean, lane: number) {
  const size = liveMeasure(width, height)
  const { u, narrow } = size
  const rows = liveRows(size, pulse)
  const box = liveValues(size, rows)[lane]
  const digits = length(
    narrow ? '.live-ride[data-narrow] .lane-value strong' : '.live-ride .lane-value strong',
    'font-size',
    u,
  )
  if (narrow) return { size, rows, top: box.top, bottom: box.top + Math.max(label(u), 1.2 * digits) }
  // Without a pulse its lane says so in one small line instead of a number.
  const number = lane === 1 && !pulse ? 0 : digits
  const note = (0.3 + geist) * length('.lane-value em', 'font-size', u)
  const bottom = box.top + box.height
  return { size, rows, top: bottom - label(u) - number - note, bottom }
}

describe('live ride', () => {
  it.each(low)('scrolls instead of shrinking at %i × %i', (width, height) => {
    const size = liveMeasure(width, height)
    expect(size.height).toBeGreaterThan(height)
    expect(size.u).toBeGreaterThanOrEqual(0.7)
    expect(size.height / size.u).toBeGreaterThanOrEqual(899.9)
  })
  it.each(roomy)('fits without scrolling at %i × %i', (width, height) => {
    expect(liveMeasure(width, height).height).toBe(height)
  })
  it('never scrolls by a rounding error', () => {
    for (let height = 630; height < 2200; height++)
      expect(liveMeasure(Math.ceil(height * 1.8), height).height).toBe(height)
  })

  it.each(cases)('keeps every value clear of its neighbours at %i × %i, pulse %s', (w, h, pulse) => {
    for (const lane of [0, 1, 2]) {
      const { size, rows, top, bottom } = value(w, h, pulse, lane)
      const { u, narrow } = size
      const upper = rows.bases[lane] - rows.heights[lane],
        foot = rows.bases[lane] - strip(rows, lane, u)
      // Above the highest curve, or else above the strip that runs below the value.
      expect((narrow ? upper : foot) - bottom).toBeGreaterThan(2)
      if (!lane) continue
      expect(top - rows.bases[lane - 1]).toBeGreaterThan(2)
      expect(top - value(w, h, pulse, lane - 1).bottom).toBeGreaterThan(8)
    }
  })

  it.each(cases)('ends the heading above lanes and choice at %i × %i, pulse %s', (w, h, pulse) => {
    const { size, rows, top } = value(w, h, pulse, 0)
    const { u, narrow } = size
    const own = (rest: string) => (narrow ? '.live-ride[data-narrow] ' : '') + rest
    const px = (selector: string, property: string) => length(selector, property, u)
    const text = Math.max(13, 18 * u)
    const line = px(own('.live-title p'), narrow ? 'margin-top' : 'margin') + 1.35 * text
    const small = px(own('.live-main .live-note'), narrow ? 'font-size' : 'font')
    // Paused with a reason, and the note of the pulse zone on two lines.
    const title =
      px(own('.live-head'), 'top') + 0.95 * px(narrow ? own('h1') : '.live-head h1', 'font-size')
    const button = narrow ? 0 : px('.live-head', 'top') + Math.max(46, 62 * u)
    const values = Math.max(title + 2 * line, button) + px(own('.live-head'), 'gap')
    const main = values + label(u) + 0.98 * px(own('.live-main dd'), 'font-size') + 2 * geist * small
    expect(main).toBeLessThan(top)
    const more = narrow
      ? main + px(own('.live-head'), 'gap') + label(u)
      : values + px('.live-more', 'padding-top') + label(u) + 1.05 * px('.live-head dd', 'font')
    // The buttons are 34 px high and centre their line.
    const choice = choiceTop(size, rows) + (34 - 1.25 * text) / 2
    expect(more).toBeLessThan(choice)
    if (narrow) expect(choice + 1.25 * text).toBeLessThan(top + 0.45 * text + 8)
  })

  it.each(cases)('leaves room for the time below the lanes at %i × %i, pulse %s', (w, h, pulse) => {
    const size = liveMeasure(w, h)
    const { base } = liveRows(size, pulse)
    const time = base + 12 * size.u + geist * length('.lane-marks > span', 'font-size', size.u)
    expect(size.height - time).toBeGreaterThan(4)
  })
})
