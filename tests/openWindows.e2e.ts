import { test, expect, type Page } from '@playwright/test'
import { journal } from './journal'
import { enter, tryRoute } from './start'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const resume = (page: Page) => page.getByRole('button', { name: /Probefahrt fortsetzen/ })
const open = async (page: Page) => (await journal(page))[0].filter((r) => r.status === 'open')
const pause = async (page: Page) => {
  await expect(page.getByRole('group', { name: 'Fahrzeit' })).not.toContainText('00:00:00')
  await button(page, 'Pause').click()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
}

test.beforeEach(async ({ context }) => {
  // Exercise the real journal, recovery and local channel without two 3D worlds.
  await context.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, node, args) {
        if (String(args[0]).includes('webgl')) return null
        return Reflect.apply(target, node, args)
      },
    })
  })
})

const room = (p: Page) => p.getByRole('dialog', { name: 'Gemeinsam fahren' })
async function pair(
  page: Page,
  second: Page,
  spots?: { route: string; at: number; peer: number; targetKm?: number },
) {
  for (const p of [page, second]) {
    await p.goto('/')
    if (spots) {
      await p.evaluate(
        ({ route, m, targetKm }) => {
          localStorage.setItem('strom.settings.1', JSON.stringify({ route, targetKm }))
          localStorage.setItem('strom.starts.1', JSON.stringify({ [route]: m }))
        },
        { route: spots.route, m: p === page ? spots.at : spots.peer, targetKm: spots.targetKm },
      )
      await p.reload()
    }
    await enter(p)
    await button(p, 'Gemeinsam fahren').click()
    await button(p, 'Zwei Fenster').click()
  }
  await button(page, 'Einladen').click()
  const code = await page.getByRole('textbox', { name: 'Fenstercode', exact: true }).inputValue()
  await button(second, 'Beitreten').click()
  await second.getByRole('textbox', { name: 'Fenstercode eingeben' }).fill(code)
  await button(second, 'Verbinden').click()
  for (const p of [page, second]) {
    await expect(button(p, 'Verlassen')).toBeVisible()
  }
}

test('reloading the first of two riders continues its own older checkpoint', async ({
  page,
  context,
}) => {
  const second = await context.newPage()
  await pair(page, second)
  for (const p of [page, second]) {
    await button(p, 'Schließen').click()
    await expect(room(p)).not.toBeVisible()
    await tryRoute(p)
    await pause(p)
    await expect.poll(async () => (await open(p)).length).toBe(p === page ? 1 : 2)
  }
  const [a, b] = (await open(page)).sort((a, b) => a.startedAt - b.startedAt)
  await page.reload()
  await resume(page).click()
  await button(page, 'Weiterfahren').click()
  await pause(page)
  await expect
    .poll(async () =>
      (await open(page)).some((r) => r.revision > (r.id === a.id ? a.revision : b.revision)),
    )
    .toBe(true)
  const updated = await open(page)
  expect(updated.find((r) => r.id === b.id)).toEqual(b)
  expect(updated.find((r) => r.id === a.id)?.revision).toBeGreaterThan(a.revision)
  await button(second, 'Weiterfahren').click()
  await pause(second)
  await expect
    .poll(async () => (await open(second)).find((r) => r.id === b.id)?.revision)
    .toBeGreaterThan(b.revision)
  for (const p of [page, second]) {
    await button(p, 'Beenden').click()
    await button(p, 'Fahrt speichern').click()
    await expect(p.locator('.report')).toBeVisible()
  }
  const saved = (await journal(page))[0]
  expect(saved).toHaveLength(2)
  expect(saved.every((e) => e.status === 'saved')).toBe(true)
})

test('two older start screens cannot take over a recording which has just been resumed', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await button(page, 'Probefahrt').click()
  await pause(page)
  await expect.poll(async () => (await open(page)).length).toBe(1)
  await page.reload()
  const other = await context.newPage()
  await other.goto('/')
  for (const p of [page, other]) await expect(resume(p)).toBeVisible()
  await resume(page).click()
  await expect(button(page, 'Weiterfahren')).toBeVisible()
  // The other page may hide the entry on focus or re-check it at click time.
  await other.evaluate(() => document.querySelector<HTMLButtonElement>('.open-workout')?.click())
  await expect(other.locator('main')).toHaveAttribute('data-phase', 'ready')
  await expect(resume(other)).toHaveCount(0)
  await other.reload()
  await expect(button(other, 'Probefahrt')).toBeVisible()
  await expect(resume(other)).toHaveCount(0)
  await page.close()
  await other.reload()
  await resume(other).click()
  await expect(button(other, 'Weiterfahren')).toBeVisible()
  expect(await open(other)).toHaveLength(1)
})

test('a stale dashboard cannot delete or take over the other window’s paused ride', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await button(page, 'Probefahrt').click()
  await pause(page)
  await expect.poll(async () => (await open(page)).length).toBe(1)
  await page.reload()
  const other = await context.newPage()
  await other.goto('/')
  await enter(other)
  await button(other, 'Dashboard').click()
  await button(other, 'Probefahrten').click()
  await other.locator('.dash-row').click()
  const recover = button(other, 'Fahrt wieder aufnehmen')
  await expect(recover).toBeVisible()
  await resume(page).click()
  await expect(button(page, 'Weiterfahren')).toBeVisible()
  const snapshot = await journal(page)
  await recover.click()
  await expect(other.locator('.dash-warning')).toContainText('anderen Fenster')
  await button(other, 'Fahrt löschen').click()
  await button(other, 'Löschen').click()
  await expect(other.locator('.report-confirm')).toHaveCount(0)
  await expect(other.locator('.dash-warning')).toContainText('anderen Fenster')
  expect(await journal(page)).toEqual(snapshot)
  await button(page, 'Weiterfahren').click()
  await pause(page)
  await expect.poll(async () => (await open(page))[0]?.revision).toBeGreaterThan(snapshot[0][0].revision)
})

test('a reload prefers this tab’s checkpoint over a newer abandoned ride', async ({ page, context }) => {
  const second = await context.newPage()
  for (const p of [page, second]) {
    await p.goto('/')
    await button(p, 'Probefahrt').click()
    await pause(p)
    await expect.poll(async () => (await open(p)).length).toBe(p === page ? 1 : 2)
  }
  const [own, later] = (await open(page)).sort((a, b) => a.startedAt - b.startedAt)
  await second.close()
  await page.reload()
  await resume(page).evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await button(page, 'Beenden').click()
  await button(page, 'Fahrt speichern').click()
  await expect(page.locator('.report')).toBeVisible()
  const entries = (await journal(page))[0]
  expect(entries.find((e) => e.id === own.id)?.status).toBe('saved')
  expect(entries.find((e) => e.id === later.id)).toEqual(later)
})

test('finishing an earlier practice ride keeps the other rider’s newly planned start after reload', async ({
  page,
  context,
}) => {
  const guest = await context.newPage()
  await pair(page, guest, { route: 'havel', at: 0, peer: 0 })
  for (const p of [page, guest]) await button(p, 'Schließen').click()
  await tryRoute(guest)
  await pause(guest)
  await page.getByRole('button', { name: /^Strecke planen\b/ }).click()
  const planner = page.getByRole('dialog', { name: 'Strecke planen' })
  await button(page, 'Distanz').click()
  await planner.getByRole('textbox', { name: 'Kilometer' }).fill('6,4')
  await planner.getByRole('radio', { name: 'Havelrunde' }).click()
  await page.getByRole('button', { name: /^Startpunkt wählen\b/ }).click()
  await planner.getByRole('radio', { name: /Fähre Lindwerder/ }).click()
  await button(page, 'Übernehmen').click()
  await expect(button(page, 'Start: Fähre Lindwerder')).toBeVisible()
  await button(guest, 'Beenden').click()
  await button(guest, 'Fahrt speichern').click()
  await expect(guest.locator('.report')).toBeVisible()
  await page.reload()
  await enter(page)
  await expect(button(page, 'Start: Fähre Lindwerder')).toBeVisible()
  await tryRoute(page)
  await pause(page)
  await expect.poll(async () => (await open(page))[0]?.startM).toBe(9795)
})

test('adopting the other rider’s meeting point preserves their saved time goal', async ({
  page,
  context,
}) => {
  const guest = await context.newPage()
  await pair(page, guest)
  await button(page, 'Schließen').click()
  await page.getByRole('button', { name: /^Strecke planen\b/ }).click()
  const planner = page.getByRole('dialog', { name: 'Strecke planen' })
  await planner.getByRole('textbox', { name: 'Minuten' }).fill('52')
  await planner.getByRole('radio', { name: 'Havelrunde' }).click()
  await page.getByRole('button', { name: /^Startpunkt wählen\b/ }).click()
  await planner.getByRole('radio', { name: /Fähre Lindwerder/ }).click()
  await button(page, 'Übernehmen').click()
  await expect(button(page, 'Start: Fähre Lindwerder')).toBeVisible()
  const saved = () => guest.evaluate(() => JSON.parse(localStorage.getItem('strom.settings.1') ?? '{}'))
  expect(await saved()).toMatchObject({ route: 'havel', targetMinutes: 52 })
  await expect(guest.locator('.join-at')).toContainText('Havelrunde')
  await button(guest, 'Startpunkt übernehmen').click()
  await button(guest, 'Schließen').click()
  await expect(button(guest, 'Start: Fähre Lindwerder')).toBeVisible()
  expect(await saved()).toMatchObject({ route: 'havel', targetMinutes: 52 })
})

for (const [route, at, peer, width, height] of [
  ['city', 2100, 2300, 1080, 690],
  ['city', 5800, 6400, 320, 599],
  ['havel', 15700, 16850, 1080, 690],
] as const) {
  test(`companion stays clear of the rider flag before and after rotation at ${route} ${at} m`, async ({
    page,
    context,
  }) => {
    const guest = await context.newPage()
    await pair(page, guest, { route, at, peer })
    for (const p of [page, guest]) await button(p, 'Schließen').click()
    await tryRoute(page)
    await pause(page)
    await page.setViewportSize({ width, height })
    await button(page, 'Streckenkarte öffnen').click()
    const dot = page.locator('.route-labels .partner-pin circle').first()
    await expect(dot).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const free = async () => {
      const checks = await dot.evaluate((p) => {
        const spot = p.getBoundingClientRect()
        const flags = Array.from(document.querySelectorAll('.route-labels .route-start b'))
          .map((b) => b.getBoundingClientRect())
          .filter((r) => r.width > 0)
        return {
          count: flags.length,
          inside:
            spot.left >= 1 &&
            spot.top >= 1 &&
            spot.right <= innerWidth - 1 &&
            spot.bottom <= innerHeight - 1,
          clearance: Math.min(
            ...flags.map((f) =>
              Math.max(
                spot.left - f.right,
                f.left - spot.right,
                spot.top - f.bottom,
                f.top - spot.bottom,
              ),
            ),
          ),
        }
      })
      expect(checks.count).toBeGreaterThan(0)
      expect(checks.inside).toBe(true)
      expect(checks.clearance).toBeGreaterThanOrEqual(3)
    }
    await free()
    await page.mouse.move(width * 0.77, height * 0.4)
    await page.mouse.down()
    await page.mouse.move(width * 0.55, height * 0.4, { steps: 10 })
    await page.mouse.up()
    await free()
  })
}

// Rings and pennants scale with the map. The partner symbol has a fixed
// screen radius, so checking the location in the SVG alone is insufficient.
for (const [route, at, peer, targetKm, width, height] of [
  ['city', 2100, 2100, 0, 3840, 2160],
  ['city', 1100, 2100, 1, 3840, 2160],
  ['city', 2100, 2300, 0.2, 1080, 690],
  ['city', 5800, 6400, 0.6, 320, 599],
  ['havel', 15700, 16850, 1.1, 1080, 690],
  ['long', 12000, 18267, 6.3, 844, 390],
] as const) {
  test(`live map separates rider, destination and companion at ${route} ${at} + ${targetKm} km`, async ({
    page,
    context,
  }) => {
    const second = await context.newPage()
    await pair(page, second, { route, at, peer, targetKm })
    for (const p of [page, second]) await button(p, 'Schließen').click()
    await tryRoute(page)
    await pause(page)
    await page.setViewportSize({ width, height })
    await button(page, 'Streckenkarte öffnen').click()
    const dot = page.locator('.route-labels .partner-pin circle').first()
    await expect(dot).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const verify = async () => {
      const checks = await dot.evaluate((p) => {
        const point = p.getBoundingClientRect()
        const pins = Array.from(document.querySelectorAll('.route-labels .route-start'))
        const time = document.querySelector('.ride-live')!.getBoundingClientRect()
        const x = point.x + point.width / 2,
          y = point.y + point.height / 2
        return pins.map((pin) => {
          const a = pin.getBoundingClientRect()
          const radius = (parseFloat(getComputedStyle(pin, '::after').width) * 15) / 22
          const text = pin.querySelector('b')!.getBoundingClientRect()
          const gap = (px: number, py: number, r: DOMRect) =>
            Math.max(px - r.right, r.left - px, py - r.bottom, r.top - py)
          return {
            toOther: Math.hypot(a.x - x, a.y - y) - radius - 9.2,
            toBar: Math.min(gap(a.x, a.y, time) - radius, gap(x, y, time) - 9.2),
            toText: Math.min(
              ...pins
                .filter((el) => el !== pin)
                .map((el) => el.querySelector('b')!.getBoundingClientRect())
                .filter((r) => r.width)
                .map((r) => gap(a.x, a.y, r) - radius),
            ),
            visible: text.width > 0,
          }
        })
      })
      expect(checks).toHaveLength(targetKm ? 2 : 1)
      expect(checks.at(-1)?.visible).toBe(true)
      for (const check of checks) {
        expect.soft(check.toOther, 'blue and route marker rings').toBeGreaterThan(0)
        expect.soft(check.toBar, 'ride time and route markers').toBeGreaterThan(0)
        expect.soft(check.toText, 'route markers under a pennant').toBeGreaterThan(0)
      }
    }
    await verify()
    if (width === 3840) {
      await page.setViewportSize({ width: 2560, height: 1440 })
      await expect.poll(() => page.locator('.partner-layer').getAttribute('width')).toBe('2560')
      await verify()
    } else if (route === 'long') {
      for (const deg of [90, 45]) {
        await page.mouse.move(width * 0.805, height * 0.38)
        await page.mouse.down()
        await page.mouse.move(width * (0.805 - (deg * Math.PI) / 180 / 2.6), height * 0.38, { steps: 6 })
        await page.mouse.up()
      }
      await verify()
    }
  })
}
