import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 } })

// A simulated band that Chrome only lists without the service filter. No host radio is involved.
test('guides a WHOOP band to a live pulse on a phone-sized window', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.addInitScript(() => {
    const band = Object.assign(new EventTarget(), { name: 'WHOOP-Simulation' })
    const measurement = Object.assign(new EventTarget(), {
      value: undefined as DataView | undefined,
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
        band.dispatchEvent(new Event('gattserverdisconnected'))
      },
      async getPrimaryService(uuid: number) {
        if (uuid !== 0x180d) throw Error('Only HRS')
        return { getCharacteristic: async () => measurement }
      },
    }
    Object.defineProperty(navigator, 'bluetooth', {
      value: {
        getAvailability: async () => true,
        async requestDevice(options: RequestDeviceOptions) {
          if (!navigator.userActivation.isActive) throw Error('missing user gesture')
          if (!('acceptAllDevices' in options)) throw new DOMException('Nothing chosen', 'NotFoundError')
          if (String(options.optionalServices) !== String(0x180d))
            throw Error('expected heart rate only')
          return Object.assign(band, { gatt })
        },
      },
      configurable: true,
    })
    window.addEventListener('band-packet', (e) => {
      measurement.value = new DataView(Uint8Array.from((e as CustomEvent<number[]>).detail).buffer)
      measurement.dispatchEvent(new Event('characteristicvaluechanged'))
    })
  })
  const packet = (...bytes: number[]) =>
    page.evaluate((detail) => window.dispatchEvent(new CustomEvent('band-packet', { detail })), bytes)

  await page.goto('/')
  await page.getByRole('button', { name: 'Hardware verbinden', exact: true }).click()
  const pulse = page.getByRole('region', { name: 'Pulssensor' })
  const button = (name: string) => pulse.getByRole('button', { name, exact: true })
  const status = pulse.getByRole('status')
  const waiting = 'Verbunden · warte auf frische Werte'

  await pulse.getByText('WHOOP verwenden').click()
  await expect(pulse.getByRole('listitem')).toHaveCount(4)
  const scroll = page.locator('.hardware-scroll')
  expect(await scroll.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0)

  // The steps stay open after an empty list, next to the wider search.
  await button('Verbinden').click()
  await expect(pulse.getByRole('alert')).toContainText('Kein Bluetooth-Gerät ausgewählt.')
  await button('Alle Bluetooth-Geräte anzeigen').click()
  await expect(status).toHaveText(waiting)
  await expect(pulse).toContainText('noch kein Puls angekommen')
  const text = (await status.boundingBox())!
  const unlink = (await button('Trennen').boundingBox())!
  expect(text.x + text.width).toBeLessThanOrEqual(unlink.x)

  // Supported skin contact, but not detected: still no pulse.
  await packet(0x04, 118)
  await expect(status).toHaveText(waiting)
  await packet(0x06, 118)
  await expect(status).toHaveText('Live')
  await expect(pulse.getByText('118 bpm', { exact: true })).toBeVisible()
  await expect(pulse.locator('.pulse-check')).toHaveCount(0)

  await expect(status).toHaveText(waiting, { timeout: 14_000 })
  await expect(pulse).toContainText('Der Puls kommt gerade nicht mehr an.')
  await expect(pulse).not.toContainText('bpm')
  await packet(0x06, 121)
  await expect(status).toHaveText('Live')
  expect(errors).toEqual([])
})
