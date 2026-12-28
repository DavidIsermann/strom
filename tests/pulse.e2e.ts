import { test, expect } from '@playwright/test'
import { journal } from './journal'

// A simulated belt with the standard Heart Rate Service. No host radio is involved.
test('checks a pulse sensor before the ride: pairing, stale value, new value and loss', async ({
  page,
}) => {
  test.setTimeout(80_000)
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.addInitScript(() => {
    const belt = Object.assign(new EventTarget(), { name: 'WHOOP-Simulation' })
    const measurement = Object.assign(new EventTarget(), {
      value: new DataView(new ArrayBuffer(2)),
      async startNotifications() {},
    })
    const gatt = {
      connected: false,
      async connect() {
        this.connected = true
        return this
      },
      disconnect() {
        this.connected = false
        belt.dispatchEvent(new Event('gattserverdisconnected'))
      },
      async getPrimaryService(uuid: number) {
        if (uuid !== 0x180d) throw Error('Only HRS')
        return {
          async getCharacteristic(id: number) {
            if (id !== 0x2a37) throw Error('Only heart rate notifications')
            return measurement
          },
        }
      },
    }
    Object.defineProperty(navigator, 'bluetooth', {
      value: {
        getAvailability: async () => true,
        async requestDevice(options: RequestDeviceOptions) {
          if (!navigator.userActivation.isActive) throw Error('missing user gesture')
          if (!('filters' in options) || String(options.filters[0]?.services) !== String(0x180d))
            throw Error('expected heart rate filter')
          return Object.assign(belt, { gatt })
        },
      },
      configurable: true,
    })
    window.addEventListener('belt-beat', (e) => {
      measurement.value = new DataView(Uint8Array.from([0, (e as CustomEvent<number>).detail]).buffer)
      measurement.dispatchEvent(new Event('characteristicvaluechanged'))
    })
    window.addEventListener('belt-drop', () => gatt.disconnect())
  })
  const beat = (bpm: number) =>
    page.evaluate((detail) => window.dispatchEvent(new CustomEvent('belt-beat', { detail })), bpm)
  const drop = () => page.evaluate(() => window.dispatchEvent(new Event('belt-drop')))

  await page.goto('/')
  const open = page.getByRole('button', { name: 'Hardware verbinden', exact: true })
  await open.click()
  const pulse = page.getByRole('region', { name: 'Pulssensor' })
  const button = (name: string) => pulse.getByRole('button', { name, exact: true })
  const values = pulse.locator('.sensor-data')
  const status = pulse.getByRole('status')

  // The hint stays folded away until asked for, also from the keyboard.
  const hint = pulse.getByText(/HR Broadcast/)
  await expect(hint).toBeHidden()
  await pulse.getByText('WHOOP verwenden').focus()
  await page.keyboard.press('Enter')
  await expect(hint).toBeVisible()

  await button('Verbinden').click()
  await expect(pulse.getByText('WHOOP-Simulation')).toBeVisible()
  await expect(status).toHaveText('Verbunden · warte auf frische Werte')
  await expect(values).not.toContainText('bpm')

  await beat(118)
  await expect(values.getByText('118 bpm', { exact: true })).toBeVisible()
  await expect(status).toHaveText('Live')
  // Without another packet the reading expires while the connection remains.
  await expect(status).toHaveText('Verbunden · warte auf frische Werte', { timeout: 14_000 })
  await expect(values).not.toContainText('bpm')
  await expect(button('Trennen')).toBeVisible()

  await beat(124)
  await expect(values.getByText('124 bpm', { exact: true })).toBeVisible()
  await expect(status).toHaveText('Live')

  // The number survives the dialog, including in a half-width window.
  await page.keyboard.press('Escape')
  await expect(pulse).toHaveCount(0)
  const gauge = page.locator('.home .hardware .home-pulse')
  await expect(gauge).toHaveText('124 bpm')
  await expect(page.getByRole('button', { name: 'Rolle verbinden, Geräte verwalten' })).toBeVisible()
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 690, height: 570 })
  await expect(page.locator('.welcome-row .trial')).toBeInViewport({ ratio: 0.99 })
  await page.getByRole('button', { name: 'Workout starten', exact: true }).click()
  await expect(gauge).toBeInViewport({ ratio: 0.99 })
  // Three-digit pulse, room button and navigation should each keep their own space.
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [320, 568],
    [360, 800],
    [375, 640],
    [390, 844],
    [690, 570],
  ]) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(
        () =>
          page.locator('.home').evaluate((root) => {
            const rect = (selector: string) => root.querySelector(selector)!.getBoundingClientRect()
            const logo = rect('.to-welcome')
            const tools = rect('.menu-tools')
            const nav = rect('.menu-bar nav')
            const marks = [...root.querySelectorAll('.goal-lane i')]
            return {
              sameRow: tools.top < logo.bottom && logo.top < tools.bottom && logo.right < tools.left,
              tools: tools.right <= innerWidth && (nav.top >= tools.bottom || nav.right < tools.left),
              routes: nav.bottom + 4 <= rect('.route-shapes').top,
              labels:
                marks.length > 0 &&
                marks.every((mark) => mark.getBoundingClientRect().right <= innerWidth - 5),
            }
          }),
        { message: `Menü mit Puls bei ${width} × ${height}` },
      )
      .toEqual({ sameRow: true, tools: true, routes: true, labels: true })
  }
  await page.setViewportSize(size)
  await beat(95)
  await expect(gauge).toHaveText('95 bpm')
  await expect(gauge).toHaveText('– bpm', { timeout: 14_000 })
  await expect(gauge).toHaveAccessibleName('Pulssensor verbunden, warte auf Puls')
  await beat(101)
  await expect(gauge).toHaveText('101 bpm')
  await expect(page.locator('main')).toHaveAttribute('data-world', 'idle')
  // A loss is still explained when it happened behind the closed menu.
  await drop()
  await expect(gauge).toHaveCount(0)
  await open.click()
  const alert = pulse.getByRole('alert')
  await expect(alert).toContainText('Verbindung zu „WHOOP-Simulation“ abgebrochen')
  await expect(values).toHaveCount(0)

  // Reconnecting never revives the old value. A deliberate disconnect is no fault.
  await button('Verbinden').click()
  await expect(status).toHaveText('Verbunden · warte auf frische Werte')
  await expect(alert).toHaveCount(0)
  await button('Trennen').click()
  await expect(button('Verbinden')).toBeVisible()
  await expect(alert).toHaveCount(0)

  await expect(page.locator('main')).toHaveAttribute('data-phase', 'ready')
  expect(await journal(page)).toEqual([[], []])
  expect(errors).toEqual([])
})
