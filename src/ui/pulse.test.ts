import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { Finish, History } from './History'
import { Settings } from './Settings'

vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)
const close = () => {}
const target = { min: 121, max: 139 }

function details(ride: Workout) {
  return renderToStaticMarkup(
    createElement(History, {
      ride,
      close,
      initial: ride.currentActivity(),
      review: close,
      hidden: false,
    }),
  )
}

it('offers two blank bpm fields, without presenting FTP as a zone', () => {
  const ride = new Workout(undefined, defaults)
  const settings = renderToStaticMarkup(createElement(Settings, { ride, close, stats: null }))
  expect(settings.match(/<input[^>]*value=""/g)).toHaveLength(2)
  expect(settings).toContain('bpm')
  expect(settings).not.toMatch(/\d+–\d+ W/)
})

it('shows no zone for a demo, even in the finish dialog with a live sensor connected', () => {
  const ride = new Workout(undefined, { ...defaults, pulseTarget: target }, () => 0)
  ride.receive('heart', { heartRateBpm: 130 })
  ride.start('demo')
  ride.tick(2000)
  expect(details(ride)).not.toMatch(/Zone 2|Z2|FTP/)
  const finish = renderToStaticMarkup(createElement(Finish, { ride, close, saved: close }))
  expect(finish).not.toMatch(/Zone 2|Z2|FTP/)
})

it('reports the measured time and original bounds only when a ride has pulse coverage', () => {
  let ms = 0
  const ride = new Workout(undefined, { ...defaults, pulseTarget: target }, () => ms)
  ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
  ride.receive('trainer', { powerW: 130 })
  ride.start('trainer')
  ms = 1000
  ride.receive('heart', { heartRateBpm: 122 })
  expect(details(ride)).not.toMatch(/Zone 2|Z2|FTP/)
  ms = 1500
  ride.tick()
  expect(details(ride)).toContain('&lt; 1 s')
  ms = 2000
  ride.receive('heart', { heartRateBpm: 145 })
  ms = 3000
  ride.tick()
  const result = details(ride)
  expect(result).toContain('Zone 2')
  expect(result).toContain('121–139 bpm')
  expect(result).toContain('00:01')
  expect(result).toContain('00:02')
  expect(result).not.toContain('FTP')
  ms = 9100
  expect(renderToStaticMarkup(createElement(Finish, { ride, close, saved: close }))).not.toContain(
    'Zone 2',
  )
  // The settings keep the switch and the limits of this ride, but claim no current pulse.
  const settings = renderToStaticMarkup(createElement(Settings, { ride, close, stats: null }))
  expect(settings).toContain('sobald dein Puls ankommt')
  expect(settings).not.toContain('145 bpm')
  expect(details(ride)).toContain('121–139 bpm')
})
