import { test, expect } from '@playwright/test'
import { RideEngine } from '../src/ride'
import type { Entry } from '../src/storage/journal'
import { circuits } from '../src/world/course'
import { climbs } from '../src/world/climbs'
import { journal, insertRide } from './journal'
import { enter } from './start'

test('opens a completed bridge climb at its recorded time and keeps the original ride', async ({
  page,
}) => {
  const { city } = circuits
  const climb = climbs(city)[0]
  const startM = climb.from - 250
  const engine = new RideEngine({ weightKg: 73, bikeKg: 8, ftp: 240 }, (s) => city.gradeAt(startM + s))
  engine.advance(190.5, { powerW: 211 })
  expect(engine.frame.distanceM + startM).toBeGreaterThan(climb.to)
  const crossing = engine.samples.find((sample) => sample.distanceM >= 250)!.seconds
  const entry: Entry = {
    id: 'bridge-effort',
    route: 'city',
    startM,
    calibrated: true,
    source: 'trainer',
    startedAt: Date.now() - 230_000,
    updatedAt: Date.now(),
    targetMinutes: 0,
    pauses: [{ at: 33, duration: 35 }],
    status: 'saved',
    revision: 1,
    state: engine.snapshot(engine.samples.length),
  }
  await page.goto('/')
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'ready', { timeout: 40_000 })
  await insertRide(page, entry, engine.samples)
  for (const [days, powerW, weightKg] of [
    [1, 295, 77],
    [2, 164, 73],
    [4, 240, 73],
  ]) {
    const earlier = new RideEngine({ weightKg, bikeKg: 8, ftp: 240 }, (s) => city.gradeAt(startM + s))
    earlier.advance(250, { powerW })
    expect(earlier.frame.distanceM + startM).toBeGreaterThan(climb.to)
    const startedAt = entry.startedAt - days * 86_400_000
    await insertRide(
      page,
      {
        ...entry,
        id: 'earlier-' + days,
        startedAt,
        updatedAt: startedAt + 250_000,
        pauses: [],
        state: earlier.snapshot(earlier.samples.length),
      },
      earlier.samples,
    )
  }
  const before = await journal(page)
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await enter(page)
  await click('Dashboard')
  await page.locator('.dash-row').first().click()
  const climbsPanel = page.locator('.ride-sections')
  await click('Anstiege')
  await expect(climbsPanel.locator('li')).toHaveCount(1)
  await expect(climbsPanel).toContainText('Ø 211 W')
  await expect(climbsPanel).toContainText('Rheinkniebrücke')
  const comparisons = climbsPanel.locator('.effort-reference')
  await expect(comparisons).toHaveCount(2)
  await expect(comparisons.first()).toContainText(/Zuletzt.*164 W.*schneller/)
  await expect(comparisons.last()).toContainText(/Bisherige Bestzeit.*240 W.*langsamer/)
  await expect(climbsPanel).toContainText('Anderes Gesamtgewicht · 1 Fahrt ausgelassen')
  await expect(climbsPanel).not.toContainText('295 W')
  await click('3D-Rückblick · Rheinkniebrücke ab km 0,25')
  const scrub = page.getByRole('slider', { name: 'Zeit im Rückblick' })
  await expect(scrub).toBeVisible()
  const at = Number(await scrub.inputValue())
  expect(at).toBeGreaterThanOrEqual(crossing - 2.6)
  expect(at).toBeLessThan(crossing + 3)
  // Crossing times are in active seconds even though the recorded pause
  // precedes the bridge. Places outside the ridden section stay hidden.
  await page.keyboard.press('m')
  const places = page.getByRole('dialog', { name: 'Orte der Fahrt' })
  await expect(places).toBeVisible()
  await expect(places.getByRole('button', { name: /Burgplatz|Rheinturm/ })).toHaveCount(0)
  await places.getByRole('button', { name: /Rheinkniebrücke/ }).click()
  await expect(places).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Wiedergabe starten' })).toBeVisible()
  const bridgeM = city.splits.find((s) => s.name === 'Rheinkniebrücke')!.at - startM
  const seen = engine.samples.find((sample) => sample.distanceM >= bridgeM)!.seconds
  const chosen = Number(await scrub.inputValue())
  expect(chosen).toBeGreaterThan(seen - 1)
  expect(chosen).toBeLessThanOrEqual(seen)
  await click('Orte der Fahrt')
  const here = places.locator('[aria-current="location"]')
  await expect(here).toContainText('Rheinkniebrücke')
  const original = page.viewportSize()!
  await page.setViewportSize({ width: 320, height: 568 })
  await expect(here).toBeInViewport({ ratio: 0.99 })
  await page.setViewportSize(original)
  await expect(here).toBeInViewport({ ratio: 0.99 })
  await page.keyboard.press('Escape')
  await expect(places).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Orte der Fahrt' })).toBeFocused()
  await expect(scrub).toHaveValue(String(chosen))
  await click('Zur Auswertung')
  await expect(climbsPanel).toBeVisible()
  await expect(comparisons).toHaveCount(2)
  await page.setViewportSize({ width: 320, height: 568 })
  expect(await climbsPanel.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(
    1,
  )
  expect(await journal(page)).toEqual(before)
})
