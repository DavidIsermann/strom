import { test, expect } from '@playwright/test'
import type { PulseSession } from '../src/training/pulse'
import { journal } from './journal'
import { linkTrainer } from './start'

type Signal = { watts?: number; bpm?: number; dropBelt?: boolean }

// Two separate simulated peripherals on one ride. No host radio is involved.
test('keeps riding on the trainer while the pulse belt drops out and returns', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.addInitScript(() => {
    localStorage.setItem(
      'strom.settings.1',
      JSON.stringify({ pulseTarget: { min: 110, max: 130 }, quality: 'eco' }),
    )
    let watts = 100
    let bpm: number | undefined
    /** Notifies only while linked and subscribed, and only if there is a packet to send. */
    const peripheral = (
      name: string,
      service: number,
      characteristic: number,
      packet: () => number[] | undefined,
    ) => {
      const device = Object.assign(new EventTarget(), { name })
      let subscribed = false
      const measurement = Object.assign(new EventTarget(), {
        value: undefined as DataView | undefined,
        async startNotifications() {
          subscribed = true
        },
      })
      const gatt = {
        connected: false,
        async connect() {
          this.connected = true
          return this
        },
        disconnect() {
          this.connected = subscribed = false
          device.dispatchEvent(new Event('gattserverdisconnected'))
        },
        async getPrimaryService(uuid: number) {
          if (uuid !== service) throw Error('Service missing')
          return {
            async getCharacteristic(id: number) {
              if (id !== characteristic) throw Error('Only measurements')
              return measurement
            },
          }
        },
      }
      window.setInterval(() => {
        const bytes = subscribed && packet()
        if (!bytes) return
        measurement.value = new DataView(Uint8Array.from(bytes).buffer)
        measurement.dispatchEvent(new Event('characteristicvaluechanged'))
      }, 250)
      return Object.assign(device, { gatt })
    }
    // Speed and power only, followed by ten undeclared bytes, as observed on the real trainer.
    const trainer = peripheral('VANRYSEL-HT-Simulation', 0x1826, 0x2ad2, () => [
      ...[0x40, 0, 0xc4, 0x09, watts, 0],
      ...[180, 0, 0, 0, 0, 28, 0, 232, 3, 0],
    ])
    const belt = peripheral('WHOOP-Simulation', 0x180d, 0x2a37, () => (bpm ? [0, bpm] : undefined))

    const picks: string[] = []
    Object.defineProperty(window, 'picks', { value: picks })
    Object.defineProperty(navigator, 'bluetooth', {
      value: {
        getAvailability: async () => true,
        async requestDevice(options: RequestDeviceOptions) {
          if (!navigator.userActivation.isActive) throw Error('missing user gesture')
          const wanted = 'filters' in options && String(options.filters[0]?.services)
          const device = [trainer, belt][[String(0x1826), String(0x180d)].indexOf(String(wanted))]
          if (!device) throw Error('Unexpected filter')
          picks.push(device.name)
          return device
        },
      },
      configurable: true,
    })
    window.addEventListener('simulate', (e) => {
      const next = (e as CustomEvent<Signal>).detail
      watts = next.watts ?? watts
      bpm = next.dropBelt ? undefined : (next.bpm ?? bpm)
      if (next.dropBelt) belt.gatt.disconnect()
    })
  })
  const simulate = (signal: Signal) =>
    page.evaluate((detail) => window.dispatchEvent(new CustomEvent('simulate', { detail })), signal)

  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const main = page.locator('main')
  const sensors = page.locator('.ride-sensors')
  const power = page.getByRole('group', { name: 'Leistung', exact: true })
  const pulse = page.getByRole('region', { name: 'Pulssensor' })
  const trainer = page.getByRole('region', { name: 'Smarttrainer' })
  const status = pulse.getByRole('status')
  const waiting = 'Verbunden · warte auf frische Werte'

  const clock = page.getByRole('group', { name: 'Fahrzeit' }).locator('b')
  const seconds = async () =>
    (await clock.innerText()).split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
  /** Wait on the ride clock, not the wall clock. Returns its whole seconds before and after. */
  const rideOn = async (duration: number) => {
    const from = await seconds()
    await expect.poll(seconds, { timeout: 20_000 }).toBeGreaterThanOrEqual(from + duration)
    return [from, await seconds()]
  }

  await page.goto('/')
  await linkTrainer(page)
  await pulse.getByRole('button', { name: 'Verbinden', exact: true }).click()
  await expect(status).toHaveText(waiting)
  await page.getByRole('dialog').getByRole('button', { name: 'Losfahren' }).click()
  await expect(main).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
  await expect(main).toHaveAttribute('data-phase', 'riding')
  await expect(power).toContainText('100')

  // A linked belt alone shows nothing. Value and zone follow its notifications.
  await rideOn(1)
  await expect(sensors).toHaveCount(0)
  await simulate({ bpm: 120 })
  await expect(sensors).toContainText('120 bpm')
  await expect(sensors).toContainText('110–130 bpm')
  await expect(sensors).toContainText('Im Bereich')
  await expect(sensors).not.toContainText('rpm')
  await rideOn(2)
  await simulate({ bpm: 150 })
  await expect(sensors).toContainText('150 bpm')
  await expect(sensors).toContainText('20 darüber')
  await rideOn(2)

  // Only the belt drops. Its value must go at once, well before it would expire after 7 s.
  await simulate({ dropBelt: true })
  await expect(sensors).toHaveCount(0, { timeout: 5000 })
  await simulate({ watts: 160 })
  await expect(power).toContainText('160')
  const [lostAt] = await rideOn(3)
  await expect(main).toHaveAttribute('data-phase', 'riding')

  await click('Sensoren')
  await expect(pulse.getByRole('alert')).toContainText('Verbindung zu „WHOOP-Simulation“ abgebrochen')
  await expect(trainer.getByRole('button', { name: 'Trennen', exact: true })).toBeVisible()
  await expect(trainer.locator('.sensor-data')).toContainText('160 W')
  await expect(trainer.locator('.sensor-data')).not.toContainText('rpm')
  await pulse.getByRole('button', { name: 'WHOOP-Simulation erneut verbinden', exact: true }).click()
  await expect(status).toHaveText(waiting)
  await expect(pulse.locator('.sensor-data')).not.toContainText('bpm')
  await expect(pulse.getByRole('alert')).toHaveCount(0)
  await click('Fertig')

  // The link is back, but the old value is not. Only a new notification counts.
  await expect(sensors).toHaveCount(0)
  const backAt = await seconds()
  await simulate({ bpm: 118 })
  await expect(sensors).toContainText('118 bpm')
  await expect(sensors).toContainText('Im Bereich')
  await rideOn(2)
  await expect(main).toHaveAttribute('data-phase', 'riding')
  expect(await page.evaluate(() => Reflect.get(window, 'picks'))).toEqual([
    'VANRYSEL-HT-Simulation',
    'WHOOP-Simulation',
  ])

  await click('Beenden')
  await click('Fahrt speichern')
  const report = page.locator('.report-pulse')
  await expect(report).toContainText('110–130 bpm')
  await expect(report).toContainText('Puls gemessen')
  await expect(page.getByRole('button', { name: 'Puls', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kadenz', exact: true })).toHaveCount(0)

  // One uninterrupted ride, each second stored once.
  const [rides, chunks] = await journal(page)
  expect(rides).toHaveLength(1)
  const [ride] = rides
  expect(ride).toMatchObject({ status: 'saved', source: 'trainer', pauses: [] })
  expect(chunks.every((chunk) => chunk.id === ride.id)).toBe(true)
  const samples = chunks.flatMap((chunk) => chunk.samples)
  const total = ride.state.frame.seconds
  expect(samples.map((s) => s.seconds)).toEqual(
    Array.from({ length: Math.floor(total) }, (_, i) => i + 1),
  )
  expect(samples.every((s) => s.powerW >= 100 && s.cadenceRpm === undefined)).toBe(true)

  // Seconds that lie entirely between loss and the first new value have power but no pulse.
  const gap = samples.filter((s) => s.seconds >= lostAt + 2 && s.seconds <= backAt)
  expect(gap.length).toBeGreaterThanOrEqual(2)
  expect(gap.every((s) => s.heartRateBpm === undefined && s.powerW === 160)).toBe(true)
  const at = (bpm: number) => samples.filter((s) => s.heartRateBpm === bpm)
  expect(at(120).length).toBeGreaterThan(0)
  expect(at(150).length).toBeGreaterThan(0)
  expect(at(118).length).toBeGreaterThan(0)
  expect(at(118).every((s) => s.seconds > backAt)).toBe(true)

  // The zone counts measured time only. Up to four seconds are partly covered: start,
  // loss, return and end. They count here, but have no complete one-second mean.
  const { target, measuredSeconds, inZoneSeconds } = (ride as PulseSession).pulseZone!
  const covered = samples.filter((s) => s.heartRateBpm !== undefined).length
  expect(target).toEqual({ min: 110, max: 130 })
  expect(measuredSeconds).toBeGreaterThanOrEqual(covered - 0.001)
  expect(measuredSeconds).toBeLessThan(covered + 4)
  expect(measuredSeconds).toBeLessThanOrEqual(total - gap.length + 0.001)
  expect(inZoneSeconds).toBeGreaterThanOrEqual(at(120).length + at(118).length - 0.001)
  expect(inZoneSeconds).toBeLessThanOrEqual(measuredSeconds - at(150).length + 0.001)
  const summary = page.locator('.report .dash-summary')
  await page.getByRole('button', { name: 'Puls', exact: true }).click()
  // The graph uses complete recorded intervals. A partial tail is always < 1 s.
  await expect(summary).toContainText('00:' + String(covered).padStart(2, '0') + ' mit Pulswert')
  await expect(summary).not.toContainText('W Spitze')
  await expect(page.locator('.lane-band')).toBeVisible()
  await expect(page.locator('.lane-legend')).toContainText('Deine Zone 2 · 110–130 bpm')
  await page.getByRole('button', { name: 'Tempo', exact: true }).click()
  await expect(summary).toContainText('km/h Spitze')
  await expect(page.locator('.trace-band, .trace-target')).toHaveCount(0)
  await page.getByRole('button', { name: 'Steigung', exact: true }).click()
  await expect(summary).toContainText('am steilsten Anstieg')
  expect(errors).toEqual([])
})
