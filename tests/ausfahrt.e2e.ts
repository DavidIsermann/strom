import { test, expect, type Page } from '@playwright/test'
import { enter, tryRoute } from './start'

// Pairing text includes temporary local network addresses. Do not retain traces or UI dumps.
test.use({ screenshot: 'off', trace: 'off', video: 'off' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const openRoom = async (page: Page, alias: string) => {
  await page.goto('/')
  await enter(page)
  await button(page, 'Gemeinsam fahren').click()
  await field(page, 'Rufname').fill(alias)
}
const route = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('strom.settings.1') ?? '{}').route ?? 'city')
const checkPrivate = (page: Page, alias: string) =>
  page.evaluate(
    (a) =>
      ![location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some((item) =>
        item.includes(a),
      ),
    alias,
  )
const sheet = (p: Page) => p.getByRole('dialog', { name: 'Gemeinsam fahren' })

test('two devices choose a common meeting point and leave the ride independently', async ({
  page,
  browser,
  baseURL,
}) => {
  const b = await browser.newPage({ baseURL, viewport: { width: 1024, height: 690 } })
  try {
    await b.addInitScript(() =>
      localStorage.setItem('strom.settings.1', JSON.stringify({ route: 'havel' })),
    )
    // A DOM pin by itself does not prove that the rider reached the renderer.
    await page.addInitScript(() => {
      const api = WebGL2RenderingContext.prototype
      const addresses = new WeakSet<WebGLUniformLocation>()
      const location = api.getUniformLocation
      const send = api.uniform1f
      api.getUniformLocation = function (program, name) {
        const key = location.call(this, program, name)
        if (key && name === 'companionOpacity') addresses.add(key)
        return key
      }
      api.uniform1f = function (key, value) {
        if (key && addresses.has(key) && value > 0.6)
          (this.canvas as HTMLCanvasElement).dataset.partnerDrawn = 'yes'
        send.call(this, key, value)
      }
    })
    await openRoom(page, 'KOMET 82')
    await openRoom(b, 'REIHER 25')
    await button(page, 'Einladen').click()
    const offer = await field(page, 'Deine Einladung').inputValue()
    expect(offer.length).toBeGreaterThan(50)
    await button(b, 'Beitreten').click()
    await field(b, 'Einladung einfügen').fill(offer)
    await button(b, 'Antwort erstellen').click()
    const answer = await field(b, 'Deine Antwort').inputValue()
    expect(answer.length).toBeGreaterThan(50)
    await field(page, 'Antwort einfügen').fill(offer)
    await button(page, 'Verbinden').click()
    await expect(sheet(page).getByRole('alert')).toContainText('Antwort')
    await field(page, 'Antwort einfügen').fill(answer)
    await button(page, 'Verbinden').click()
    await expect(sheet(page).getByText('REIHER 25', { exact: true })).toBeVisible({ timeout: 18000 })
    await expect(sheet(b).getByText('KOMET 82', { exact: true })).toBeVisible()
    expect(await route(page)).toBe('city')
    expect(await route(b)).toBe('havel')
    await button(b, 'Startpunkt übernehmen').click()
    await expect.poll(() => route(b)).toBe('city')
    await button(page, 'Schließen').click()
    await button(b, 'Schließen').click()
    // Only one rendered ride is needed to verify the two live maps.
    await tryRoute(page)
    await expect(page.locator('.mini-map .partner-pin')).toBeVisible({ timeout: 65000 })
    await expect(page.locator('canvas[data-partner-drawn]')).toHaveCount(1, { timeout: 15000 })
    await button(page, 'Streckenkarte öffnen').click()
    await expect(page.locator('.route-labels .partner-pin')).toBeVisible()
    await expect(page.locator('.route-page')).toContainText('REIHER 25')
    await page.setViewportSize({ width: 844, height: 390 })
    await expect(button(page, 'Zurück zur Fahrt')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.partner-summary')).toBeInViewport({ ratio: 1 })
    await page
      .getByRole('dialog', { name: 'Deine Runde' })
      .getByRole('button', { name: 'Gemeinsam fahren' })
      .click()
    await expect(sheet(page).getByText('REIHER 25', { exact: true })).toBeVisible()
    await expect(button(page, 'Startpunkt übernehmen')).toHaveCount(0)
    await button(page, 'Zur Fahrt').click()
    await button(page, 'Streckenkarte öffnen').click()
    await button(b, 'Gemeinsam fahren').click()
    await button(b, 'Verlassen').click()
    await expect(page.locator('.route-labels .partner-pin')).toHaveCount(0, { timeout: 8500 })
    await button(page, 'Zurück zur Fahrt').click()
    await expect(page.locator('.mini-map .partner-pin')).toHaveCount(0)
    await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
    for (const p of [page, b]) {
      expect(await checkPrivate(p, 'REIHER 25')).toBe(true)
      expect(await checkPrivate(p, 'KOMET 82')).toBe(true)
      expect(await checkPrivate(p, offer)).toBe(true)
      expect(await checkPrivate(p, answer)).toBe(true)
    }
  } finally {
    await b.close()
  }
})

test('a short code is local, works in a small window and survives closing the menu', async ({
  page,
  context,
}) => {
  const guest = await context.newPage()
  try {
    await guest.setViewportSize({ width: 320, height: 590 })
    await openRoom(page, 'EINS')
    await openRoom(guest, 'ZWEI')
    for (const p of [page, guest]) await button(p, 'Zwei Fenster').click()
    await button(page, 'Einladen').click()
    const code = await field(page, 'Fenstercode').inputValue()
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    await button(page, 'Schließen').click()
    await button(guest, 'Beitreten').click()
    await field(guest, 'Fenstercode eingeben').fill('012345')
    await button(guest, 'Verbinden').click()
    await expect(sheet(guest).getByRole('alert')).toBeVisible()
    await field(guest, 'Fenstercode eingeben').fill(code)
    await button(guest, 'Verbinden').click()
    await expect(sheet(guest).getByText('EINS', { exact: true })).toBeVisible()
    await button(page, 'Gemeinsam fahren').click()
    await expect(sheet(page).getByText('ZWEI', { exact: true })).toBeVisible()
    await button(guest, 'Verlassen').click()
    await expect(field(page, 'Fenstercode')).toHaveValue(code)
    await button(page, 'Abbrechen').click()
    await expect(field(page, 'Rufname')).toBeVisible()
    expect(await checkPrivate(guest, code)).toBe(true)
  } finally {
    await guest.close()
  }
})
