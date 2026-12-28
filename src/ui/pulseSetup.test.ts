import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { parseHeartRateMeasurement } from '../sensors/measurements'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { Devices } from './Devices'

vi.stubGlobal('innerWidth', 390)
vi.stubGlobal('innerHeight', 844)

/** Only the pulse section, so that texts of the other sensors cannot satisfy a check. */
function pulse(ride: Workout) {
  const page = renderToStaticMarkup(
    createElement(Devices, { ride, close: () => {}, begin: () => {}, ready: true }),
  )
  return page.match(/<section[^>]*aria-label="Pulssensor".*?<\/section>/)![0]
}
function linked(name: string) {
  let ms = 0
  const ride = new Workout(undefined, defaults, () => ms)
  ride.devices.heart = { name, protocol: 'HRS', disconnect: async () => {} }
  return { ride, at: (next: number) => (ms = next) }
}

it('folds the WHOOP steps away and keeps one plain way to pair any sensor', () => {
  const html = pulse(new Workout(undefined, defaults))
  expect(html).toMatch(/<details class="whoop-setup"><summary>WHOOP verwenden<\/summary>/)
  expect(html.match(/HR Broadcast/g)).toHaveLength(1)
  expect(html.match(/>Verbinden<\/button>/g)).toHaveLength(1)
  expect(html).toContain('Seriennummer')
  expect(html).toContain('Ein WHOOP-Login ist nicht nötig')
  expect(html).not.toContain('role="status"')
})

it.each(['WHOOP-Simulation', 'Brustgurt'])('calls %s live only while readings are fresh', (name) => {
  const { ride, at } = linked(name)
  expect(pulse(ride)).toContain('Verbunden · warte auf frische Werte')
  expect(pulse(ride)).toContain('noch kein Puls angekommen')
  expect(pulse(ride)).not.toMatch(/bpm|>Live</)

  ride.receive('heart', { heartRateBpm: 118 })
  at(6900)
  expect(pulse(ride)).toMatch(/118 bpm.*>Live</)
  expect(pulse(ride)).not.toContain('pulse-check')

  at(7100)
  expect(pulse(ride)).toContain('Verbunden · warte auf frische Werte')
  expect(pulse(ride)).not.toMatch(/bpm|>Live</)
})

it('does not count packets without skin contact or with a zero pulse', () => {
  const { ride } = linked('WHOOP-Simulation')
  for (const bytes of [
    [0x04, 118],
    [0x06, 0],
  ]) {
    const reading = parseHeartRateMeasurement(new DataView(Uint8Array.from(bytes).buffer))
    if (reading) ride.receive('heart', reading)
    expect(pulse(ride)).not.toMatch(/bpm|>Live</)
  }
})
