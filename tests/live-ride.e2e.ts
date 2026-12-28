import { test, expect, type Page } from '@playwright/test'
import { RideEngine } from '../src/ride'
import type { Entry } from '../src/storage/journal'
import type { PulseSession } from '../src/training/pulse'
import { circuits } from '../src/world/course'
import { insertRide } from './journal'

test('live view keeps the demo rolling, carries a pause and leaves the ride in the cockpit', async ({
  page,
}) => {
  test.setTimeout(110_000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await button('Probefahrt').click()
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 65_000 })
  await expect(button('Umkleide')).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Fahrzeit' })).not.toContainText('00:00:00')
  await button('Live-Statistik').click()
  const live = page.getByRole('dialog', { name: 'Laufende Probefahrt' })
  await expect(live).toBeVisible()
  await expect(live).toContainText('In der Probefahrt nicht gemessen')
  await expect(live).not.toContainText('Zone 2')
  await expect(page.locator('.dash-row')).toHaveCount(0)
  const time = live.locator('.live-main dd').first()
  const opened = await time.textContent()
  await expect(time).not.toHaveText(opened!)
  // In a low window the page scrolls, stays where it is while the ride goes on, and can be left there.
  const usual = page.viewportSize()!
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(live).toHaveAttribute('data-short', 'true')
  const end = await wheel(page, 1)
  expect(end).toBeGreaterThan(100)
  const scrolled = await time.textContent()
  await expect(time).not.toHaveText(scrolled!)
  expect(await scrollTop(page)).toBeCloseTo(end, 0)
  await expect(button('Zurück zur Fahrt')).toBeInViewport({ ratio: 0.99 })
  await button('Zurück zur Fahrt').click()
  await expect(live).toHaveCount(0)
  await page.setViewportSize(usual)
  await button('Pause').click()
  await button('Live-Statistik').click()
  await expect(live).toBeVisible()
  await expect(live.locator('.live-title b')).toContainText(/Paus/)
  await expect(live.getByRole('group', { name: 'Simulierte Leistung' }).locator('strong')).toContainText(
    '–',
  )
  await page.keyboard.press('Escape')
  await expect(button('Weiterfahren')).toBeVisible()
  await button('Weiterfahren').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect(button('Pause')).toBeVisible()
  expect(errors).toEqual([])
})

/** Whether the page has to scroll, for each window. */
const windows = [
  [667, 375, true],
  [844, 390, true],
  [1024, 500, true],
  [1280, 643, false],
  [1440, 830, false],
  [768, 1024, false],
  [390, 844, false],
] as const

const scrollTop = (page: Page) => page.locator('dialog.live-ride').evaluate((live) => live.scrollTop)
/** Turns the real wheel over the page until its end. Setting `scrollTop` would also move a page with
 * hidden overflow, which nobody can scroll. Returns the position that was reached. */
async function wheel(page: Page, direction: 1 | -1) {
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height * 0.6)
  await page.mouse.wheel(0, direction * 4000)
  const left = () =>
    page
      .locator('dialog.live-ride')
      .evaluate(
        (live, down) => (down ? live.scrollHeight - live.clientHeight - live.scrollTop : live.scrollTop),
        direction > 0,
      )
  await expect.poll(left, { message: `wheel at ${width} × ${height}` }).toBeLessThanOrEqual(1)
  return scrollTop(page)
}

/** A synthetic ride, interrupted after 15 minutes. All its values stand still, so nothing depends on
 * the moment of a measurement. The pulse is missing at times, which gives the longest notes. */
async function openInterrupted(page: Page, pulse: boolean) {
  const course = circuits.city
  const engine = new RideEngine({ weightKg: 75, bikeKg: 8, ftp: 240 }, (s) => course.gradeAt(s))
  for (let n = 0; n < 900; n++)
    engine.advance(1, {
      powerW: 180 + (n % 90),
      cadenceRpm: 84,
      ...(pulse && n % 300 > 30 && { heartRateBpm: 118 + (n % 24) }),
    })
  const measured = engine.samples.filter((s) => s.heartRateBpm !== undefined)
  const now = Date.now()
  const entry: Entry & PulseSession = {
    id: 'live-layout',
    route: 'city',
    startM: 0,
    calibrated: true,
    source: 'trainer',
    startedAt: now - 960_000,
    updatedAt: now,
    targetMinutes: 60,
    targetKm: 30,
    pauses: [{ at: 300, duration: 45 }],
    status: 'open',
    revision: 1,
    state: engine.snapshot(engine.samples.length),
    ...(pulse && {
      pulseZone: {
        target: { min: 121, max: 139 },
        measuredSeconds: measured.length,
        inZoneSeconds: measured.filter(({ heartRateBpm: bpm }) => bpm! >= 121 && bpm! <= 139).length,
      },
    }),
  }
  // The page needs no 3D view. Without one the check is quick and leaves the graphics card alone.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, node, args) {
        if (String(args[0]).includes('webgl')) return null
        return Reflect.apply(target, node, args)
      },
    })
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'ready', { timeout: 40_000 })
  await insertRide(page, entry, engine.samples)
  await page.reload()
  await page.getByRole('button', { name: /Fahrt fortsetzen/ }).click()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'fallback', { timeout: 35_000 })
}

/** Everything that touches although it should not, in the page scrolled to its top. Compares the ink of
 * real text boxes with each other and with the painted lanes. */
const collisions = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = []
    const live = document.querySelector<HTMLElement>('dialog.live-ride[open]')!
    const all = (selector: string) => [...live.querySelectorAll<HTMLElement>(selector)]
    /** The font reserves room above and below its digits and capitals. */
    const ink = (node: HTMLElement) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      const { left, right, top, bottom } = range.getBoundingClientRect()
      const { fontSize, overflowX } = getComputedStyle(node)
      const em = parseFloat(fontSize)
      const own = node.getBoundingClientRect()
      return {
        left: overflowX === 'hidden' ? Math.max(left, own.left) : left,
        right: overflowX === 'hidden' ? Math.min(right, own.right) : right,
        top: top + 0.2 * em,
        bottom: bottom - 0.1 * em,
      }
    }
    const canvas = live.querySelector<HTMLCanvasElement>('canvas.data-lanes')!
    if (canvas.hasAttribute('data-morphing')) return ['still moving']
    const frame = canvas.getBoundingClientRect()
    const sheet = live.querySelector('.live-sheet')!.getBoundingClientRect()
    if (Math.abs(frame.height - sheet.height) > 1 || Math.abs(frame.width - innerWidth) > 1)
      found.push('canvas does not fill the page')
    const scale = canvas.width / frame.width
    if (Math.abs(canvas.height / frame.height - scale) > 0.01) found.push('canvas is stretched')

    const texts = [
      ...all('.menu-bar .brand strong, .live-head h1, .live-title p, .live-head :is(dt, dd)'),
      ...all('.lane-button, .data-choice button, .lane-value > *, .lane-marks > span'),
    ]
      .map((node) => ({ name: node.textContent!, ...ink(node) }))
      .filter(({ left, right }) => right > left)
    const cross = live.querySelector('.menu-tools svg')!.getBoundingClientRect()
    const { left, right, top, bottom } = cross
    texts.push({ name: 'the cross', left, right, top, bottom })
    texts.forEach((a, i) => {
      if (a.left < 0 || a.right > innerWidth + 0.5) found.push(a.name + ' leaves the window')
      if (a.top < sheet.top || a.bottom > sheet.bottom) found.push(a.name + ' leaves the page')
      for (const b of texts.slice(i + 1))
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          found.push(a.name + ' touches ' + b.name)
    })

    // The numbers of one lane keep their distance to the next lane and to every painted line.
    const pen = canvas.getContext('2d')!
    const lanes = all('.lane-value').map((lane) => {
      const parts = [...lane.children].map((node) => ink(node as HTMLElement))
      for (const { left, right, top, bottom } of parts) {
        const { data } = pen.getImageData(
          (left - frame.left) * scale,
          (top - frame.top) * scale,
          Math.max(1, (right - left) * scale),
          Math.max(1, (bottom - top) * scale),
        )
        if (data.some((value, i) => i % 4 === 3 && value > 8))
          found.push('lane through ' + lane.textContent)
      }
      return {
        name: lane.getAttribute('aria-label'),
        top: Math.min(...parts.map((part) => part.top)),
        bottom: Math.max(...parts.map((part) => part.bottom)),
      }
    })
    if (lanes.length !== 3) found.push(lanes.length + ' lanes')
    lanes.slice(1).forEach(({ name, top }, i) => {
      if (top - lanes[i].bottom < 8) found.push(name + ' too close to ' + lanes[i].name)
    })
    return found
  })

for (const pulse of [true, false])
  test(`keeps the values apart and the way back in reach ${pulse ? 'with' : 'without'} pulse`, async ({
    page,
  }) => {
    test.setTimeout(110_000)
    const errors: Error[] = []
    page.on('pageerror', (err) => errors.push(err))
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const live = page.getByRole('dialog', { name: 'Laufende Fahrt' })
    await openInterrupted(page, pulse)
    const usual = page.viewportSize()!
    for (const [width, height, scrolls] of windows) {
      const at = `${width} × ${height}`
      await button('Live-Statistik').click()
      await expect(live).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await page.setViewportSize({ width, height })
      for (const period of ['Letzte 5 Minuten', 'Ganze Fahrt']) {
        await button(period).click()
        await expect(button(period)).toHaveAttribute('aria-pressed', 'true')
        // The click may have scrolled. The header is only in its place at the top.
        if (scrolls) await wheel(page, -1)
        await expect.poll(() => collisions(page), { message: `${at}, ${period}` }).toEqual([])
      }
      if (scrolls) {
        const lowest = live.locator('.lane-marks > span').last()
        await expect(lowest, at).not.toBeInViewport()
        expect(await wheel(page, 1), at).toBeGreaterThan(100)
        await expect(lowest, at).toBeInViewport({ ratio: 0.99 })
        // The same from the keyboard, with the focus where the page puts it.
        await button('Schließen').focus()
        await page.keyboard.press('Home')
        await expect.poll(() => scrollTop(page), { message: at }).toBe(0)
        await page.keyboard.press('End')
        await expect.poll(() => scrollTop(page), { message: at }).toBeGreaterThan(100)
      } else {
        const { inner, outer } = await live.evaluate((node) => ({
          inner: node.scrollHeight,
          outer: node.clientHeight,
        }))
        expect(inner, at).toBe(outer)
      }
      // From the lowest position, without scrolling back.
      await expect(button('Schließen'), at).toBeInViewport({ ratio: 0.99 })
      await button('Schließen').click()
      await expect(live, at).toHaveCount(0)
      await page.setViewportSize(usual)
    }
    expect(errors).toEqual([])
  })
