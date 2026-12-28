import { test, expect, type Page } from '@playwright/test'
import { RideEngine } from '../src/ride'
import type { Entry } from '../src/storage/journal'
import { circuits, type RouteId } from '../src/world/course'
import { insertRide } from './journal'
import { enter } from './start'

const sizes = [
  [1440, 760],
  [1440, 830],
  [1280, 643],
  [1170, 660],
  [390, 844],
  [1024, 768],
  [1366, 600],
  [768, 1024],
  [844, 390],
] as const

/** A synthetic ride with a pause. It contains no recorded training. */
async function openRide(page: Page, route: RouteId, powerW: number, pulse: boolean) {
  const course = circuits[route]
  const engine = new RideEngine({ weightKg: 75, bikeKg: 8, ftp: 240 }, (s) => course.gradeAt(s))
  for (let n = 0; n < 900; n++)
    engine.advance(1, { powerW, cadenceRpm: 84, ...(pulse && { heartRateBpm: 118 + (n % 24) }) })
  const now = Date.now()
  const entry: Entry = {
    id: 'spacing',
    route,
    startM: 0,
    calibrated: true,
    source: 'trainer',
    startedAt: now - 960_000,
    updatedAt: now,
    targetMinutes: 0,
    pauses: [{ at: 300, duration: 45 }],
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
  await expect(page.locator('.report h1')).toHaveText(course.title)
  await page.evaluate(() => document.fonts.ready)
}

/** Everything that touches although it should not. Reads real text boxes and the painted canvas. */
const collisions = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    const report = document.querySelector<HTMLElement>('dialog.report[open]')!
    const box = (node: Node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return range.getBoundingClientRect()
    }
    const one = (selector: string) => report.querySelector(selector)
    const canvas = report.querySelector<HTMLCanvasElement>('canvas.data-lanes')!
    const frame = canvas.getBoundingClientRect()
    const sheet = one('.report-sheet')!.getBoundingClientRect()
    if (
      Math.abs(frame.width - innerWidth) > 1 ||
      Math.abs(frame.height - sheet.height) > 1 ||
      frame.height < innerHeight - 1
    )
      found.push('canvas does not fill the report')
    if (frame.height > innerHeight + 1 && report.scrollHeight < frame.height - 1)
      found.push('short window cannot scroll to the last row')
    if (+getComputedStyle(one('.dash-lanes')!).opacity < 0.99) found.push('still moving')
    const scale = canvas.width / frame.width
    if (Math.abs(canvas.height / frame.height - scale) > 0.01) found.push('canvas is stretched')
    // The painted lanes must leave the values free. In upright windows the data runs beside them.
    const pen = canvas.getContext('2d')!
    if (!report.hasAttribute('data-narrow'))
      for (const node of report.querySelectorAll('.lane-value :is(span, strong, em)')) {
        const { left, top, width, height } = box(node)
        const { data } = pen.getImageData(
          (left - frame.left) * scale,
          (top - frame.top) * scale,
          width * scale,
          height * scale,
        )
        if (data.some((value, i) => i % 4 === 3 && value > 8))
          found.push('lane through ' + node.textContent)
      }
    const apart = (a: Element | null, b: Element | null, gap = 0) => {
      if (!a || !b) return
      const p = box(a),
        q = box(b)
      if (!p.width || !q.width) return
      if (p.left < q.right && q.left < p.right && p.top < q.bottom + gap && q.top < p.bottom + gap)
        found.push(a.textContent + ' touches ' + b.textContent)
    }
    for (const button of report.querySelectorAll('.lane-legend :is(button, span)'))
      apart(one('.report-map .osm'), button)
    for (const value of report.querySelectorAll('.lane-value > *')) {
      for (const fact of report.querySelectorAll('.section-facts p')) apart(fact, value)
    }
    const up = box(one('.report-up')!)
    const title = box(one('h1')!)
    if (title.top - up.bottom < 8) found.push('title too close to the way back')
    if (title.right > innerWidth) found.push('title leaves the window')
    return found
  })

for (const [name, route, powerW, pulse] of [
  ['two digits without pulse', 'city', 85, false],
  ['three digits, pulse and the longest name', 'long', 245, true],
] as const)
  test('keeps values, map credit and title apart: ' + name, async ({ page }) => {
    test.setTimeout(90_000)
    await openRide(page, route, powerW, pulse)
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      for (const lane of ['Leistung', 'Tempo', pulse ? 'Puls' : 'Steigung']) {
        await page.locator('.dash-lanes').getByRole('button', { name: lane, exact: true }).click()
        await expect
          .poll(() => collisions(page), { message: `${width} × ${height}, ${lane}` })
          .toEqual([])
      }
    }
  })

test('fits the lanes to a window that was resized during the 3D review', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1440, height: 830 })
  await openRide(page, 'city', 205, true)
  await expect.poll(() => collisions(page)).toEqual([])
  await page.getByRole('button', { name: '3D-Rückblick', exact: true }).click()
  await expect(page.getByRole('slider', { name: 'Zeit im Rückblick' })).toBeVisible()
  await page.setViewportSize({ width: 1440, height: 760 })
  await page.getByRole('button', { name: 'Zur Auswertung', exact: true }).click()
  await expect(page.locator('.report')).toBeVisible()
  await expect.poll(() => collisions(page)).toEqual([])
})

test('keeps the numbers clear even in the middle of changing measurement and on return', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 643 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  // Sample the **presented** positions while the lines travel. Do not retry until
  // a good frame erases evidence of a bad one.
  await page.addInitScript(() => {
    const samples = { moving: 0, readable: 0, overlap: 0 }
    Object.assign(window, { measuredMotion: samples })
    const inspect = () => {
      const canvas = document.querySelector<HTMLCanvasElement>('.report canvas.data-lanes')
      const numbers = document.querySelector('.report .dash-lanes')
      if (canvas && numbers) {
        const moving = canvas.hasAttribute('data-morphing')
        const readable = Number(getComputedStyle(numbers).opacity) > 0.01
        if (moving) samples.moving++
        if (readable) samples.readable++
        if (moving && readable) samples.overlap++
      }
      requestAnimationFrame(inspect)
    }
    requestAnimationFrame(inspect)
  })
  await openRide(page, 'north', 175, true)
  const stats = () =>
    page.evaluate(
      () =>
        (window as Window & { measuredMotion?: { moving: number; readable: number; overlap: number } })
          .measuredMotion!,
    )
  await expect.poll(() => collisions(page)).toEqual([])
  expect((await stats()).moving).toBeGreaterThan(0)
  for (const name of ['Tempo', 'Puls', 'Leistung']) {
    const before = await stats()
    await page.locator('.dash-lanes').getByRole('button', { name, exact: true }).click()
    await expect.poll(() => collisions(page)).toEqual([])
    const after = await stats()
    expect(after.moving).toBeGreaterThan(before.moving)
    expect(after.readable).toBeGreaterThan(before.readable)
    expect(after.overlap).toBe(0)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const before = await stats()
  await page.locator('.dash-lanes').getByRole('button', { name: 'Tempo', exact: true }).click()
  await expect.poll(() => collisions(page)).toEqual([])
  expect((await stats()).moving).toEqual(before.moving)
})
