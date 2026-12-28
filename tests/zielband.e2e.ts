import { test, expect, type Page } from '@playwright/test'
import { RideEngine } from '../src/ride'
import type { Entry } from '../src/storage/journal'
import type { PulseSession } from '../src/training/pulse'
import { slowPacing, type Section, type StoredWorkout } from '../src/workout'
import { circuits } from '../src/world/course'
import { insertRide } from './journal'
import { enter } from './start'

const lean = Math.tan((14.574 * Math.PI) / 180)
const pulse = (min: number, max: number): Section['goal'] => ({
  kind: 'pulse',
  min,
  max,
  startWatts: 120,
  pacing: slowPacing,
})
/** Synthetic: a target, fixed watts and two more targets that meet inside a second. */
const plan: [Section['goal'], number][] = [
  [pulse(120, 130), 180],
  [{ kind: 'power', watts: 150 }, 180],
  [pulse(110, 118), 180.5],
  [pulse(140, 155), 359.5],
]
const sizes = [
  [1440, 830],
  [1366, 600],
  [1024, 768],
  [390, 844],
] as const

async function openRide(page: Page, withWorkout: boolean) {
  const { city } = circuits
  const engine = new RideEngine({ weightKg: 75, bikeKg: 8, ftp: 240 }, (s) => city.gradeAt(s))
  for (let n = 0; n < 900; n++)
    engine.advance(1, { powerW: 150, cadenceRpm: 84, heartRateBpm: 118 + (n % 24) })
  let clock = 0
  const sections = plan.map(([goal, seconds], i): Section => {
    const from = clock
    clock += seconds
    const begunBy = i ? 'change' : 'plan'
    return { phase: 'main', goal, begunBy, from, ...(i < plan.length - 1 && { to: clock }) }
  })
  const workout: StoredWorkout = {
    version: 2,
    sections,
    requests: [],
    clock,
    ceilingWatts: null,
    heldWatts: null,
  }
  const now = Date.now()
  const entry: Entry & PulseSession = {
    id: 'targets',
    route: 'city',
    startM: 0,
    calibrated: true,
    source: 'trainer',
    startedAt: now - 960_000,
    updatedAt: now,
    targetMinutes: 0,
    pauses: [],
    pulseZone: { target: { min: 100, max: 160 }, measuredSeconds: 900, inZoneSeconds: 900 },
    ...(withWorkout && { workout }),
    status: 'saved',
    revision: 1,
    state: engine.snapshot(engine.samples.length),
  }
  await page.goto('/')
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'ready', { timeout: 40_000 })
  await insertRide(page, entry, engine.samples)
  await enter(page)
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await page.locator('.dash-row').first().click()
  await lane(page, 'Puls')
}
const lane = (page: Page, name: string) =>
  page.locator('.dash-lanes').getByRole('button', { name, exact: true }).click()

/** Both ends of each band and the pointer, moved along the lean to the lowest edge of the lanes. */
const positions = (page: Page) =>
  page.evaluate((lean) => {
    const report = document.querySelector<HTMLElement>('dialog.report[open]')!
    const u = parseFloat(report.style.getPropertyValue('--u'))
    const px = (node: HTMLElement, name: 'left' | 'top' | 'width' | 'height') =>
      parseFloat(node.style[name])
    const cursor = report.querySelector<HTMLElement>('.lane-cursor')!
    const base = px(cursor, 'top') + px(cursor, 'height') - 6 * u
    const bands = [...report.querySelectorAll<HTMLElement>('.lane-band')].map((band) => {
      const from = px(band, 'left') - (base - px(band, 'top') - px(band, 'height') / 2) * lean
      return [from, from + px(band, 'width')]
    })
    return { bands, cursor: px(cursor, 'left') }
  }, lean)

test('ends every pulse target with its own section', async ({ page }) => {
  test.setTimeout(90_000)
  await openRide(page, true)
  const bands = page.locator('.lane-band')
  const legend = page.locator('.report-target')
  const slider = page.locator('.lane-slider')
  await expect(page.locator('.report-pulse')).toContainText('Im Pulsziel')
  await expect(page.locator('.report')).not.toContainText('Zone 2')
  // Resizing must not leave the pointer on the curve.
  await page.mouse.move(1, 1)
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await expect(bands).toHaveCount(3)
    await expect(legend).toHaveText('Pulsziel je Abschnitt')
    // The keyboard reaches exact seconds: a page is 90 of them.
    await slider.focus()
    await page.keyboard.press('Home')
    await page.keyboard.press('PageUp')
    await page.keyboard.press('PageUp')
    await expect(legend).toHaveText('Hier ohne Pulsziel')
    await page.keyboard.press('ArrowLeft')
    await expect(legend).toHaveText('Pulsziel · 120–130 bpm')
    await expect(slider).toHaveAttribute('aria-valuetext', /^03:00 · .* · Pulsziel · 120–130 bpm$/)
    const end = await positions(page)
    expect(Math.abs(end.bands[0][1] - end.cursor)).toBeLessThan(0.5)
    await page.keyboard.press('PageUp')
    await page.keyboard.press('PageUp')
    await expect(legend).toHaveText('Hier ohne Pulsziel')
    const begin = await positions(page)
    expect(Math.abs(begin.bands[1][0] - begin.cursor)).toBeLessThan(0.5)
    expect(begin.bands[2][0]).toBeCloseTo(begin.bands[1][1], 0)
    await page.keyboard.press('PageUp')
    await page.keyboard.press('PageUp')
    await expect(legend).toHaveText('Pulsziel · 110–118 bpm')
    await page.keyboard.press('ArrowRight')
    await expect(legend).toHaveText('Abschnittswechsel')
    await page.keyboard.press('ArrowRight')
    await expect(legend).toHaveText('Pulsziel · 140–155 bpm')
    await slider.blur()
  }
  await lane(page, 'Tempo')
  await expect(bands).toHaveCount(0)
  await expect(legend).toHaveCount(0)
})

test('keeps the single zone over a whole ride without a workout', async ({ page }) => {
  await openRide(page, false)
  await expect(page.locator('.lane-band')).toHaveCount(1)
  await expect(page.locator('.report-target')).toHaveText('Deine Zone 2 · 100–160 bpm')
  await expect(page.locator('.report-pulse')).toContainText('Zone 2 · 100–160 bpm')
  await page.locator('.lane-slider').focus()
  await page.keyboard.press('End')
  const { bands, cursor } = await positions(page)
  expect(Math.abs(bands[0][1] - cursor)).toBeLessThan(0.5)
})
