import { test, expect } from '@playwright/test'
import { RideEngine } from '../src/ride'
import type { Entry } from '../src/storage/journal'
import { circuits } from '../src/world/course'
import { insertRide, journal } from './journal'
import { enter } from './start'

test('reviews a second full lap and the shorter last split from a custom start', async ({ page }) => {
  test.setTimeout(80000)
  const { city } = circuits
  const startM = city.length - 320
  const engine = new RideEngine({ weightKg: 72, bikeKg: 8, ftp: 240 }, (s) => city.gradeAt(startM + s))
  for (let n = 0; n < 5000 && engine.frame.distanceM < 2 * city.length + 264; n++)
    engine.advance(1, { powerW: engine.frame.distanceM < city.length ? 128 : 212 })
  const second = engine.samples.find((sample) => sample.distanceM >= city.length)!.seconds
  const entry: Entry = {
    id: 'two-laps',
    route: 'city',
    startM,
    calibrated: true,
    source: 'trainer',
    startedAt: Date.now() - (engine.frame.seconds + 30) * 1000,
    updatedAt: Date.now(),
    targetMinutes: 0,
    pauses: [{ at: 50, duration: 25 }],
    status: 'saved',
    revision: 1,
    state: engine.snapshot(engine.samples.length),
  }
  await page.goto('/')
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'ready', { timeout: 40000 })
  await insertRide(page, entry, engine.samples)
  const before = await journal(page)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await enter(page)
  await click('Dashboard')
  await page.locator('.dash-row').first().click()
  const sections = page.locator('.ride-sections')
  const facts = sections.locator('.section-facts')
  const rows = sections.locator('li')
  const lit = rows.locator('[aria-pressed="true"]')
  await click('Zwischenzeiten')
  await expect(rows).toHaveCount(3)
  // The quickest one lights up at once.
  await expect(lit).toContainText('Runde 2')
  await expect(facts).toContainText('Schnellste Zeit')
  await expect(rows.nth(2)).toContainText('Rest')
  await rows.first().getByRole('button').click()
  await expect(facts).toContainText('Ø 128 W')
  await expect(facts).not.toContainText('Schnellste')
  await click('5 km')
  await expect(rows).toHaveCount(4)
  await click('1 km')
  await expect(rows).toHaveCount(19)
  await click('Runden')
  await expect(lit).toContainText('Runde 2')
  await click('3D-Rückblick · Runde 2')
  const scrub = page.getByRole('slider', { name: 'Zeit im Rückblick' })
  await expect(scrub).toBeVisible()
  expect(Number(await scrub.inputValue())).toBeGreaterThanOrEqual(second - 1.1)
  expect(Number(await scrub.inputValue())).toBeLessThan(second + 5)
  await click('Zur Auswertung')
  await expect(lit).toContainText('Runde 2')
  await click('Anstiege')
  await expect(facts).toContainText('Noch keine frühere Vergleichszeit.')
  await click('Zwischenzeiten')
  await expect(rows).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Runden' })).toHaveAttribute('aria-pressed', 'true')
  expect(await journal(page)).toEqual(before)
})
