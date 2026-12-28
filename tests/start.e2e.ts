import { expect, test, type Page } from '@playwright/test'
import { enter } from './start'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const goal = (page: Page) =>
  page.evaluate(() => {
    const { targetMinutes, targetKm } = JSON.parse(localStorage.getItem('strom.settings.1') ?? '{}')
    return [targetMinutes, targetKm]
  })

test('the welcome page leads to the ride page, its goal lanes and the next route', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  // The page itself has to work without the 3D world.
  await page.route('**/terrain/**', (route) => route.abort())
  await page.goto('/')
  const home = page.getByRole('region', { name: 'Startseite' })
  await expect(home).toHaveAttribute('data-page', 'welcome')
  await expect(button(page, 'Workout starten')).toBeVisible()
  await expect(button(page, 'Hardware verbinden')).toBeVisible()
  await expect(button(page, 'Probefahrt')).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(home).toHaveAttribute('data-page', 'start')
  await expect(button(page, 'Probefahrt')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Rheinrunde/)

  const minutes = page.getByRole('slider', { name: 'Ziel in Minuten' })
  const laps = page.getByRole('slider', { name: 'Ziel in Runden' })
  await expect(minutes).toHaveAttribute('aria-valuetext', 'Kein Ziel')
  await minutes.press('ArrowRight')
  await expect(minutes).toHaveAttribute('aria-valuetext', '25 min')
  expect(await goal(page)).toEqual([25, 0])
  await laps.press('ArrowRight')
  await expect(laps).toHaveAttribute('aria-valuetext', /Runden?$/)
  const [none, km] = await goal(page)
  expect(none).toBe(0)
  expect(km).toBeGreaterThan(9)
  const box = (await minutes.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  expect((await goal(page))[0]).toBeGreaterThan(30)
  await button(page, 'Ziel entfernen').click()
  expect(await goal(page)).toEqual([0, 0])

  await page.keyboard.press('ArrowRight')
  await expect(button(page, 'Große Rheinschleife')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('canvas.world')).toHaveAttribute(
    'aria-label',
    '3D-Fahrt · Große Rheinschleife',
  )
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('canvas.world')).toHaveAttribute('aria-label', '3D-Fahrt · Rheinrunde')
  await button(page, 'Nächste Strecke: Große Rheinschleife').click()
  await expect(page.locator('canvas.world')).toHaveAttribute(
    'aria-label',
    '3D-Fahrt · Große Rheinschleife',
  )
  await page.mouse.move(700, 300)
  await page.mouse.down()
  await page.mouse.move(150, 300, { steps: 6 })
  await page.mouse.up()
  await expect(page.locator('canvas.world')).toHaveAttribute('aria-label', '3D-Fahrt · Löricker Runde')
  // Escape in the middle of a pull drops it. The page must not stay locked afterwards.
  await page.mouse.move(700, 300)
  await page.mouse.down()
  await page.mouse.move(450, 300, { steps: 4 })
  await expect(button(page, 'Losfahren')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(home).toHaveAttribute('data-page', 'welcome')
  await page.mouse.up()
  await enter(page)
  await expect(button(page, 'Losfahren')).toBeEnabled()
  await expect(button(page, 'Löricker Runde')).toHaveAttribute('aria-pressed', 'true')
  expect(errors).toEqual([])
})

/** A trainer that answers as soon as `window.hold`, if there is one, resolves. */
const fakeTrainer = (page: Page) =>
  page.addInitScript(() => {
    const device = Object.assign(new EventTarget(), { name: 'Rolle-Test' })
    const bike = Object.assign(new EventTarget(), {
      value: new DataView(Uint8Array.from([0x44, 0, 0x88, 0x0d, 170, 0, 167, 0]).buffer),
      async startNotifications() {
        setInterval(() => bike.dispatchEvent(new Event('characteristicvaluechanged')), 200)
      },
    })
    const gatt = {
      connected: false,
      async connect() {
        await (window as { hold?: Promise<void> }).hold
        this.connected = true
        return this
      },
      disconnect() {},
      async getPrimaryService(uuid: number) {
        if (uuid !== 0x1826) throw Error('Only FTMS')
        return {
          async getCharacteristic(id: number) {
            if (id === 0x2ad2) return bike
            const value = new DataView(Uint8Array.from([2, 64, 0, 0, 8, 32, 0, 0]).buffer)
            if (id === 0x2acc) return { readValue: async () => value }
            throw Error('read only')
          },
        }
      },
    }
    const bluetooth = {
      getAvailability: async () => true,
      async requestDevice() {
        if (!navigator.userActivation.isActive) throw Error('missing user gesture')
        return Object.assign(device, { gatt })
      },
    }
    Object.defineProperty(navigator, 'bluetooth', { value: bluetooth, configurable: true })
  })

test('one click on Losfahren links the trainer and starts the ride', async ({ page }) => {
  await fakeTrainer(page)
  // Without the introductory film the selected route should still be usable.
  await page.route('**/scenes/auftakt.*', (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.welcome-film, .welcome-map')).toHaveCount(0)
  await enter(page)
  await expect(page.locator('main')).toHaveAttribute('data-scene', 'ready', { timeout: 36_000 })
  await button(page, 'Losfahren').click()
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
  await expect(page.getByRole('group', { name: 'Leistung', exact: true })).toContainText('167')
})

test('a route change calls off the start that waits for the trainer', async ({ page }) => {
  await fakeTrainer(page)
  await page.goto('/')
  await enter(page)
  const main = page.locator('main')
  await expect(main).toHaveAttribute('data-scene', 'ready', { timeout: 36_000 })
  await page.evaluate(() => {
    const w = window as { hold?: Promise<void>; letGo?: () => void }
    w.hold = new Promise((resolve) => (w.letGo = resolve))
  })
  await button(page, 'Losfahren').click()
  // The trainer answers while the next route still moves in.
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    ;(window as { letGo?: () => void }).letGo!()
  })
  await expect(button(page, 'Hardware verbunden, Geräte verwalten')).toBeVisible()
  await expect(button(page, 'Große Rheinschleife')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Startseite' })).toHaveAttribute('data-page', 'start')
  await expect(main).not.toHaveAttribute('data-phase', 'riding')
})
