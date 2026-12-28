import { expect, test, type Locator, type Page } from '@playwright/test'
import { recordedFinish, finishRoad } from '../src/training/finishPosition'
import { circuits } from '../src/world/course'
import { journal } from './journal'
import { enter } from './start'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const active = (page: Page) => page.locator('main')
const flag = (page: Page) => page.locator('.mini-map .map-finish')

async function rideFromQuay(page: Page, targetKm: number, targetMinutes = 0, startM = 440) {
  // Seed the same confirmed start and settings that the route planner persists.
  // Don't reseed on reload, so that a lost preference cannot hide behind this fixture.
  await page.addInitScript(
    ({ targetKm, targetMinutes, startM }) => {
      if (!localStorage.getItem('strom.starts.1')) {
        localStorage.setItem('strom.starts.1', JSON.stringify({ city: startM }))
        localStorage.setItem(
          'strom.settings.1',
          JSON.stringify({ route: 'city', light: 'day', targetKm, targetMinutes, sound: false }),
        )
      }
    },
    { targetKm, targetMinutes, startM },
  )
  await page.goto('/')
  await button(page, 'Probefahrt').click()
  await expect(active(page)).toHaveAttribute('data-world', 'ready', { timeout: 55_000 })
  await expect(active(page)).toHaveAttribute('data-phase', 'riding')
}

async function appearance(page: Page) {
  await button(page, 'Einstellungen').click()
  await button(page, 'Darstellung').click()
  return page.getByRole('switch', { name: 'Ziellinie und Publikum' })
}

async function map(page: Page, label?: string) {
  await button(page, 'Streckenkarte öffnen').click()
  const finish = page
    .getByRole('dialog', { name: 'Deine Runde' })
    .locator('.route-labels .route-finish b')
  if (label) await expect(finish).toHaveText(label)
  else await expect(finish).toHaveCount(0)
  await button(page, 'Zurück zur Fahrt').click()
}

test('show the same goal on both maps, cross it once and ride on', async ({ page }) => {
  test.setTimeout(125_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  await rideFromQuay(page, 0.1)
  await expect(flag(page)).toBeVisible()
  await button(page, 'Pause').click()
  const where = await flag(page).getAttribute('transform')
  await map(page, 'Ziel')
  const original = await page.locator('canvas.world').elementHandle()
  await (await appearance(page)).click()
  await button(page, 'Fertig').click()
  await expect(flag(page)).toHaveCount(0)
  await map(page)
  await (await appearance(page)).click()
  await button(page, 'Fertig').click()
  await expect(flag(page)).toHaveAttribute('transform', where!)
  expect(await original!.evaluate((el) => el.isConnected)).toBe(true)
  await button(page, 'Weiterfahren').click()
  const finish = page.locator('.goal-note').getByRole('status')
  await expect(finish).toContainText('Distanzziel erreicht', { timeout: 40_000 })
  await expect(finish.locator('b')).toHaveText('0,1 km')
  await expect(page.locator('.ride-top')).not.toContainText('Distanzziel erreicht')
  await expect(flag(page)).toHaveCount(0)
  await expect(active(page)).toHaveAttribute('data-phase', 'riding')
  await expect
    .poll(async () => (await journal(page))[0][0]?.state.frame.distanceM ?? 0, { timeout: 12_000 })
    .toBeGreaterThan(104)
  await button(page, 'Pause').click()
  await map(page)
  const record = (await journal(page))[0][0]
  expect(record).toMatchObject({ startM: 440, targetKm: 0.1 })
  await button(page, 'Rückblick').click()
  await expect(button(page, 'Zur Pause')).toBeVisible()
  await page.keyboard.press('End')
  await expect(button(page, 'Von vorn abspielen')).toBeVisible()
  await page.keyboard.press('Home')
  await expect(page.getByRole('slider', { name: 'Zeit im Rückblick' })).toHaveValue('0')
  await page.keyboard.press('Escape')
  await expect(active(page)).toHaveAttribute('data-phase', 'paused')
  await expect(flag(page)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('the first passage of a multi-lap goal stays free and disabling the finish persists', async ({
  page,
}) => {
  test.setTimeout(90_000)
  // 9.25 km will pass the line of the 9.15 km loop twice from this start.
  await rideFromQuay(page, 9.25)
  await expect(flag(page)).toHaveCount(0)
  await map(page)
  const toggle = await appearance(page)
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await button(page, 'Fertig').click()
  await button(page, 'Beenden').click()
  await button(page, 'Fahrt speichern').click()
  await expect(page.locator('.report-status')).toContainText('Fahrt gespeichert')
  await page.reload()
  await enter(page)
  await expect(await appearance(page)).toHaveAttribute('aria-checked', 'false')
})

test('keep the predicted finish at the same place after reopening a timed ride', async ({ page }) => {
  test.setTimeout(215_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  await rideFromQuay(page, 0, 1)
  await expect(flag(page)).toHaveCount(0)
  await map(page)
  // Run the real clock and renderer. The forecast must be based on the journal's
  // completed seconds, never on a frame following the pause or on wall time.
  await expect(flag(page)).toBeVisible({ timeout: 72_000 })
  await button(page, 'Pause').click()
  const marker = await flag(page).getAttribute('transform')
  await map(page, 'Ziel ≈')
  await expect
    .poll(async () => (await journal(page))[0][0]?.state.frame.seconds ?? 0)
    .toBeGreaterThanOrEqual(44)
  const [[entry], blocks] = await journal(page)
  const recorded = (chunks: typeof blocks) =>
    recordedFinish(
      { startM: entry.startM, targetKm: 0, targetMinutes: entry.targetMinutes },
      chunks.sort((a, b) => a.start - b.start).flatMap((b) => b.samples),
      finishRoad(circuits[entry.route], entry.state.config),
    )
  const finish = recorded(blocks)
  expect(finish).not.toBeNull()
  expect(finish!.since).toBeGreaterThanOrEqual(44)
  const point = circuits.city.at(finish!.line, 9)
  expect(marker).toContain(`translate(${point.x} ${point.z})`)
  await page.reload()
  await page.getByRole('button', { name: /Probefahrt fortsetzen/ }).click()
  await expect(active(page)).toHaveAttribute('data-phase', 'paused')
  await expect(active(page)).toHaveAttribute('data-world', 'ready', { timeout: 55_000 })
  await expect(flag(page)).toHaveAttribute('transform', marker!)
  await map(page, 'Ziel ≈')
  await button(page, 'Weiterfahren').click()
  const arrival = page.locator('.goal-note').getByRole('status')
  await expect(arrival).toContainText('Zeitziel erreicht', { timeout: 31_000 })
  await expect(arrival.locator('b')).toHaveText('1 min')
  await expect(page.locator('.ride-top')).not.toContainText('Zeitziel erreicht')
  await expect(flag(page)).toHaveCount(0, { timeout: 12_000 })
  await expect(active(page)).toHaveAttribute('data-phase', 'riding')
  await button(page, 'Beenden').click()
  await button(page, 'Fahrt speichern').click()
  await expect(page.locator('.report-status')).toContainText('Fahrt gespeichert')
  const [[saved], chunks] = await journal(page)
  expect(saved).toMatchObject({ id: entry.id, startM: 440, targetMinutes: 1 })
  expect(recorded(chunks)).toEqual(finish)
  expect(errors).toEqual([])
})

async function visibleMarker(view: Locator, selector: string, label: string) {
  const marker = view.locator(selector)
  await expect(marker).toHaveCount(1)
  await expect(marker).toBeInViewport({ ratio: 1 })
  await expect
    .poll(() =>
      marker.evaluate((svg, label) => {
        const icon = svg.getBoundingClientRect()
        const range = document.createRange()
        range.selectNodeContents(document.querySelector(label)!.firstChild!)
        const text = range.getBoundingClientRect()
        return (
          icon.width >= 12 &&
          icon.height >= 12 &&
          (icon.left >= text.right ||
            icon.right <= text.left ||
            icon.bottom <= text.top ||
            icon.top >= text.bottom)
        )
      }, label),
    )
    .toBe(true)
}

test('a lap still ahead keeps its flag beside the rider on the large map', async ({ page }) => {
  await rideFromQuay(page, circuits.city.length / 1000)
  await button(page, 'Pause').click()
  await expect(flag(page)).toBeVisible()
  await button(page, 'Streckenkarte öffnen').click()
  const view = page.getByRole('dialog', { name: 'Deine Runde' })
  await expect(view.locator('.route-labels .route-start:not(.route-finish) b')).toHaveText('Du')
  const start = view.locator('.route-labels .route-start:not(.route-finish) b')
  const finish = view.locator('.route-labels .route-finish b')
  await expect(finish).toBeVisible()
  await expect(finish).toHaveText('Ziel')
  await visibleMarker(view, '.route-captions svg:visible', '.route-from b')
  const a = (await start.boundingBox())!
  const b = (await finish.boundingBox())!
  expect(Math.min(a.y + a.height, b.y + b.height)).toBeLessThanOrEqual(Math.max(a.y, b.y))
})

test('the flag at Jachthafen is never hidden under the rider in portrait', async ({ page }) => {
  await rideFromQuay(page, circuits.city.length / 1000, 0, 1538)
  await button(page, 'Pause').click()
  await expect(flag(page)).toBeVisible()
  await button(page, 'Streckenkarte öffnen').click()
  const view = page.getByRole('dialog', { name: 'Deine Runde' })
  for (const [width, height] of [
    [390, 844],
    [375, 667],
    [768, 1024],
    [320, 568],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(view.locator('.route-labels .route-start:not(.route-finish) b')).toContainText('Du')
    await expect(view.locator('.route-labels .route-start:not(.route-finish) b')).not.toContainText(
      'Du · Ziel',
    )
    await visibleMarker(
      view,
      '.route-labels .route-start b svg:visible',
      '.route-labels .route-start:not(.route-finish) b',
    )
    await visibleMarker(view, '.route-captions svg:visible', '.route-from b')
    if (width < height) {
      const back = (await button(page, 'Zurück zur Fahrt').boundingBox())!
      const you = (await view.locator('.route-captions .route-from b').boundingBox())!
      expect(you.y - back.y - back.height).toBeGreaterThan(3)
    }
  }
})
