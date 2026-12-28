import { test, expect } from '@playwright/test'
import { linkTrainer } from './start'

// Exercise a user's choice in Chrome without ever scanning the host's radio.
test('an empty chooser can fall back to all devices, ride on FTMS and pause on loss', async ({
  page,
}) => {
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.addInitScript(() => {
    let attempts = 0
    const bt = {
      getAvailability: async () => true,
      async requestDevice(options: RequestDeviceOptions) {
        if (!navigator.userActivation.isActive) throw Error('missing user gesture')
        if ('filters' in options && String(options.filters[0]?.services) === String(0x1816)) {
          const crank = Object.assign(new EventTarget(), { name: 'Kurbel-Test' })
          let timer = 0,
            turns = 0
          const report = Object.assign(new EventTarget(), {
            value: new DataView(new ArrayBuffer(5)),
            async startNotifications() {
              timer = window.setInterval(() => {
                report.value.setUint8(0, 0x02)
                report.value.setUint16(1, ++turns, true)
                report.value.setUint16(3, 1024 * turns, true)
                report.dispatchEvent(new Event('characteristicvaluechanged'))
              }, 300)
            },
          })
          const gatt = {
            connected: false,
            async connect() {
              this.connected = true
              return this
            },
            disconnect() {
              window.clearInterval(timer)
              this.connected = false
              crank.dispatchEvent(new Event('gattserverdisconnected'))
            },
            async getPrimaryService(uuid: number) {
              if (uuid !== 0x1816) throw Error('Only CSC')
              return {
                async getCharacteristic(id: number) {
                  if (id !== 0x2a5b) throw Error('Only crank notifications')
                  return report
                },
              }
            },
          }
          window.addEventListener('simulate-crank-drop', () => gatt.disconnect(), { once: true })
          return Object.assign(crank, { gatt })
        }
        if (++attempts === 1) {
          if (!('filters' in options) || !options.filters.some((f) => f.namePrefix === 'VANRYSEL'))
            throw Error('expected trainer filter')
          throw new DOMException('cancelled', 'NotFoundError')
        }
        if (attempts > 2) throw Error('A retry must reuse the selected trainer')
        if (!('acceptAllDevices' in options) || !options.acceptAllDevices)
          throw Error('filter still active')
        if ('filters' in options || String(options.optionalServices) !== '6182,6168')
          throw Error('Incorrect service filter')
        const device = Object.assign(new EventTarget(), { name: 'VANRYSEL-HT-Test' })
        let timer = 0,
          live = true,
          slow = false
        window.addEventListener('simulate-delay', () => {
          slow = true
        })
        window.addEventListener('simulate-new-power', () => {
          live = true
        })
        window.addEventListener('simulate-rest', () => {
          bike.value.setInt16(6, 0, true)
          bike.value.setUint16(4, 0, true)
          bike.value.setUint16(2, 0, true)
          bike.dispatchEvent(new Event('characteristicvaluechanged'))
        })
        const bike = Object.assign(new EventTarget(), {
          value: new DataView(Uint8Array.from([0x44, 0, 0x88, 0x0d, 170, 0, 167, 0]).buffer),
          async startNotifications() {
            timer = window.setInterval(
              () => live && bike.dispatchEvent(new Event('characteristicvaluechanged')),
              150,
            )
          },
        })
        const gatt = {
          connected: false,
          async connect() {
            if (slow) {
              await new Promise<void>((resolve) =>
                window.addEventListener('connection-ready', () => resolve(), { once: true }),
              )
              slow = false
            }
            this.connected = true
            return this
          },
          disconnect() {
            window.clearInterval(timer)
            this.connected = false
            device.dispatchEvent(new Event('gattserverdisconnected'))
          },
          async getPrimaryService(uuid: number) {
            if (uuid !== 0x1826) throw Error('Only FTMS')
            return {
              async getCharacteristic(id: number) {
                if (id === 0x2acc)
                  return {
                    readValue: async () =>
                      new DataView(Uint8Array.from([2, 64, 0, 0, 8, 32, 0, 0]).buffer),
                  }
                if (id !== 0x2ad2) throw Error('read only')
                return bike
              },
            }
          },
        }
        window.addEventListener('simulate-disconnect', () => {
          live = false
          gatt.disconnect()
        })
        return Object.assign(device, { gatt })
      },
    }
    Object.defineProperty(navigator, 'bluetooth', { value: bt, configurable: true })
  })
  // Pair before any 3D load. Hold the height model until the requested start
  // has been observed, to prove no training time accrues during preparation.
  let release!: () => void
  const blocked = new Promise<void>((ready) => {
    release = ready
  })
  await page.route('**/terrain/rhine.bin', async (route) => {
    await blocked
    await route.continue()
  })
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const start = page.getByRole('dialog').getByRole('button', { name: 'Losfahren' })
  try {
    await linkTrainer(page)
    await expect(page.getByText('Kein Bluetooth-Gerät ausgewählt.')).toBeVisible()
    await button('Alle Bluetooth-Geräte anzeigen').click()
    await expect(page.getByText('VANRYSEL-HT-Test')).toBeVisible()
    await expect(page.getByRole('dialog').getByText('167 W', { exact: true })).toBeVisible()
    await expect(page.getByRole('dialog').getByText('85 rpm', { exact: true })).toBeVisible()
    await expect(page.locator('main')).toHaveAttribute('data-world', 'idle')
    await expect(start).toBeEnabled()
    await expect(page.locator('main')).toHaveAttribute('data-phase', 'ready')
    await expect(start).toBeEnabled()
    await page.getByText('Signal prüfen').click()
    await expect(page.getByText('Max. 167 W', { exact: true })).toBeVisible()
    await expect(page.getByText(/Steigung und Zielleistung steuerbar/)).toBeVisible()
    await expect(page.getByRole('img', { name: /Leistungsmesswerte.*167 Watt/ })).toBeVisible()
    await page.getByText('Signal prüfen').click()
    const csc = page.getByRole('region', { name: 'Trittfrequenz' })
    await csc.getByRole('button', { name: 'Verbinden' }).click()
    await expect(csc.getByText('60 rpm')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Smarttrainer' }).getByText('85 rpm')).toBeVisible()
    const loading = page.waitForRequest('**/terrain/rhine.bin')
    await start.click()
    await loading
    await expect(page.locator('main')).toHaveAttribute('data-world', 'loading')
    await expect(page.locator('main')).toHaveAttribute('data-phase', 'ready')
  } finally {
    release()
  }
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 45000 })
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
  await expect(page.getByText('60', { exact: true }).first()).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-crank-drop')))
  await expect(page.getByText('85', { exact: true }).first()).toBeVisible()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-disconnect')))
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
  const clock = page.getByRole('group', { name: 'Fahrzeit' }).locator('b')
  const stopped = await clock.innerText()
  await expect(button('Neu verbinden')).toHaveAttribute('title', 'VANRYSEL-HT-Test')
  await button('Neu verbinden').click()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'waiting')
  await expect(clock).toHaveText(stopped)
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-new-power')))
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'riding')
  await expect(clock).not.toHaveText(stopped)

  // A retry inside the sensor panel reconnects, but never resumes behind the menu.
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-disconnect')))
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
  await button('Sensoren').click()
  await button('VANRYSEL-HT-Test erneut verbinden').click()
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-new-power')))
  const trainerPanel = page.getByRole('region', { name: 'Smarttrainer' })
  await expect(trainerPanel.getByText('167 W', { exact: true })).toBeVisible()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
  await button('Fertig').click()

  // A slow cockpit retry must not start riding behind a later finish screen.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('simulate-delay'))
    window.dispatchEvent(new Event('simulate-disconnect'))
  })
  await button('Neu verbinden').click()
  await expect(button('Neu verbinden')).toBeDisabled()
  await button('Beenden').click()
  await expect(page.getByRole('dialog', { name: 'Fahrt beenden?' })).toBeVisible()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('connection-ready'))
    window.dispatchEvent(new Event('simulate-new-power'))
  })
  await button('Schließen').click()
  await button('Sensoren').click()
  await expect(trainerPanel.getByText('167 W', { exact: true })).toBeVisible()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
  // A fresh zero is valid while coasting, but must never start the stopped clock.
  await page.evaluate(() => window.dispatchEvent(new Event('simulate-rest')))
  await expect(trainerPanel.getByText('0 W', { exact: true })).toBeVisible()
  await button('Fertig').click()
  const atRest = await clock.innerText()
  await button('Weiterfahren').click()
  await expect(page.getByText('Zum Fortsetzen treten')).toBeVisible()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'waiting')
  await button('Zur Pause').click()
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'paused')
  await expect(clock).toHaveText(atRest)
  await button('Sensoren').click()
  await trainerPanel.getByRole('button', { name: 'Trennen' }).click()
  await expect(button('VANRYSEL-HT-Test erneut verbinden')).toHaveCount(0)
  expect(errors).toEqual([])
})
