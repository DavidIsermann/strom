import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { captureError } from '../tools/rides/diagnostics.mjs'
import { journal } from './journal'
import { enter, startAt, tryRoute } from './start'

const title = 'Haxterberg und Almetal'

test('picks the airfield on the Paderborn map, climbs, saves and replays the ride', async ({ page }) => {
  test.setTimeout(135_000)
  const errors: string[] = []
  const model = 'paderborn/stadt.bin'
  const packaged = existsSync(join(process.env.STROM_DIST || 'dist', model))
  let requested = false
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/' + model) requested = true
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (item) => captureError(errors, item))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const main = page.locator('main')
  const ready = async () => {
    await expect(main).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
    await expect(page.locator('canvas.world')).toHaveAttribute('aria-label', '3D-Fahrt · ' + title)
  }
  await page.goto('/')
  await enter(page)
  await button(title).click()
  await expect(page).toHaveTitle('Strom — Paderborn')
  await expect(button(title)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.scene[data-current] img')).toHaveCSS('opacity', '1')
  await expect(main).toHaveAttribute('data-world', 'idle')
  await button('Strecke').click()
  const plan = page.getByRole('dialog', { name: 'Strecken' })
  await expect(plan.getByRole('img', { name: 'Streckenkarte · ' + title })).toBeVisible()
  await expect(plan.getByTestId('route-place')).toContainText('Maspernplatz')
  // Keep the new two-line title, the place picker and the elevation strip apart.
  const desktop = page.viewportSize()!
  for (const [width, height] of [
    [320, 568],
    [680, 320],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(button('Hier starten')).toBeInViewport({ ratio: 1 })
    await expect(button('Alle Orte')).toBeInViewport({ ratio: 1 })
    await expect
      .poll(() =>
        plan.evaluate((root) => {
          const box = (selector: string) => root.querySelector(selector)!.getBoundingClientRect()
          return box('.route-go').bottom <= box('.route-scrub').top
        }),
      )
      .toBe(true)
  }
  await startAt(page, /^Flugplatz Haxterberg /)
  await page.setViewportSize(desktop)
  await tryRoute(page)
  await ready()
  expect(requested).toBe(packaged)
  await expect(main).toHaveAttribute('data-phase', 'riding')
  await expect(page.locator('.location')).toContainText('Flugplatz Haxterberg')
  await expect(page.getByRole('img', { name: 'Anstieg · Haxterberg' })).toBeVisible()
  await expect(page.locator('.mini-map .map-art')).toHaveAttribute(
    'aria-label',
    'Streckenkarte · ' + title,
  )
  await expect.poll(async () => (await journal(page))[1].length, { timeout: 18_000 }).toBeGreaterThan(0)
  await button('Beenden').click()
  await button('Fahrt speichern').click()
  await expect(button('3D-Rückblick')).toBeVisible()
  const [[entry], chunks] = await journal(page)
  expect(entry).toMatchObject({ route: 'haxterberg', source: 'demo', status: 'saved' })
  expect(entry.startM).toBeCloseTo(4766.84, 1)
  expect(chunks[0].samples[0].gradePercent).toBeGreaterThan(0)
  await button('3D-Rückblick').click()
  await ready()
  await button('Zur Auswertung').click()
  await button('Fahren').click()
  await page.reload()
  await expect(page).toHaveTitle('Strom — Paderborn')
  await enter(page)
  await button('Strecke').click()
  // A finished demo consumes its planned start. A fresh choice survives a reload.
  await expect(plan.getByTestId('route-place')).toContainText('Maspernplatz')
  await startAt(page, /^Borchen /)
  await expect(button(title)).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await enter(page)
  await button('Strecke').click()
  await expect(plan.getByTestId('route-place')).toContainText('Borchen')
  expect((await journal(page))[0][0]).toMatchObject({ route: 'haxterberg', startM: entry.startM })
  expect(errors).toEqual([])
})

test('keeps the selected lake crossing distinct from the other Paderborn ride', async ({ page }) => {
  test.setTimeout(135_000)
  const errors: string[] = []
  const model = 'paderborn/seentour.bin'
  const packaged = existsSync(join(process.env.STROM_DIST || 'dist', model))
  let requested = false
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/' + model) requested = true
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (item) => captureError(errors, item))
  const lakes = 'Paderborner Seentour'
  const bridge = 'Franz Dirksmeyer-Brücke'
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const plan = page.getByRole('dialog', { name: 'Strecken' })
  const ready = async () => {
    await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
    await expect(page.locator('canvas.world')).toHaveAttribute('aria-label', '3D-Fahrt · ' + lakes)
  }
  await page.goto('/')
  await enter(page)
  await button(title).click()
  await button(lakes).click()
  await expect(button(title)).toHaveAttribute('aria-pressed', 'false')
  await expect(button(lakes)).toHaveAttribute('aria-pressed', 'true')
  await button('Strecke').click()
  await expect(plan.getByRole('img', { name: 'Streckenkarte · ' + lakes })).toBeVisible()
  await expect(plan.getByTestId('route-place')).toContainText('Maspernplatz')
  // The western tip used to cross the arrows and “All places”. The painted
  // route has its own transparent canvas above the background map.
  const desktop = page.viewportSize()!
  for (const [width, height] of [
    [1440, 900],
    [900, 1025],
    [520, 360],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(button('Alle Orte')).toBeInViewport({ ratio: 1 })
    await expect
      .poll(() =>
        plan.evaluate((root) => {
          const canvas = root.querySelector<HTMLCanvasElement>('.route-lanes')!
          if (canvas.clientWidth !== innerWidth) return false
          const first = root.querySelector('.route-go button[aria-label]')!.getBoundingClientRect()
          const last = root.querySelector('.route-go .quiet')!.getBoundingClientRect()
          const scale = canvas.width / canvas.clientWidth
          const { data } = canvas
            .getContext('2d')!
            .getImageData(
              first.left * scale,
              first.top * scale,
              (last.right - first.left) * scale,
              first.height * scale,
            )
          return !data.some((value, i) => i % 4 === 3 && value)
        }),
      )
      .toBe(true)
  }
  await page.setViewportSize(desktop)
  await startAt(page, /^Franz Dirksmeyer-Brücke /)

  await page.reload()
  await expect(page).toHaveTitle('Strom — Paderborn')
  await enter(page)
  await expect(button(lakes)).toHaveAttribute('aria-pressed', 'true')
  await tryRoute(page)
  await ready()
  expect(requested).toBe(packaged)
  await expect(page.locator('.location')).toContainText(bridge)
  await expect(page.getByRole('img', { name: /^Anstieg ·/ })).toHaveCount(0)
  await expect(page.locator('.mini-map .map-art')).toHaveAttribute(
    'aria-label',
    'Streckenkarte · ' + lakes,
  )
  await expect.poll(async () => (await journal(page))[1].length, { timeout: 18_000 }).toBeGreaterThan(0)
  await button('Beenden').click()
  await button('Fahrt speichern').click()
  await expect(button('3D-Rückblick')).toBeVisible()
  const [[entry]] = await journal(page)
  expect(entry).toMatchObject({ route: 'seentour', source: 'demo', status: 'saved' })
  expect(entry.startM).toBeGreaterThan(17090)
  expect(entry.startM).toBeLessThan(17100)
  await button('3D-Rückblick').click()
  await ready()
  await button('Zur Auswertung').click()
  await button('Fahren').click()
  await button('Strecke').click()
  await expect(plan.getByTestId('route-place')).toContainText('Maspernplatz')
  expect(errors).toEqual([])
})
