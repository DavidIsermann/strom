import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { defaults, type Profile } from '../training/profile'
import { Workout } from '../training/session'
import { circuits } from '../world/course'
import { Settings } from './Settings'

vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)
const pulseTarget = { min: 121, max: 139 }

function rig(profile: Partial<Profile> = {}) {
  const ride = new Workout(undefined, { ...defaults, ...profile }, () => 0)
  const trainer = () => {
    ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
    ride.receive('trainer', { powerW: 130 })
    ride.start('trainer')
  }
  return { ride, trainer }
}
function zone(ride: Workout) {
  const html = renderToStaticMarkup(createElement(Settings, { ride, close: () => {}, stats: null }))
  const tag = (label: string) => html.match(new RegExp(`<[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? ''
  const field = (label: string) => ({
    value: tag(label).match(/ value="(.*?)"/)?.[1],
    disabled: / disabled=/.test(tag(label)),
  })
  const toggle = tag('Zone 2 anzeigen')
  return {
    html,
    on: toggle.match(/aria-checked="(.*?)"/)?.[1],
    locked: / disabled=/.test(toggle),
    min: field('Untergrenze'),
    max: field('Obergrenze'),
  }
}

it('always offers the zone 2 switch and invents no limits, without any sensor', () => {
  for (const zoneGuide of [true, false]) {
    const view = zone(rig({ zoneGuide }).ride)
    expect(view).toMatchObject({
      on: String(zoneGuide),
      locked: false,
      min: { value: '', disabled: false },
      max: { value: '', disabled: false },
    })
    expect(view.html).toContain('<b>Zone 2 anzeigen</b>')
    expect(view.html).toContain('Trag deine eigenen Grenzen ein')
  }
})

it('shows saved limits before the ride and says what the switch does', () => {
  const { ride } = rig({ pulseTarget })
  expect(zone(ride)).toMatchObject({
    on: 'true',
    min: { value: '121', disabled: false },
    max: { value: '139', disabled: false },
  })
  expect(zone(ride).html).toContain('sobald dein Puls ankommt')
  ride.receive('heart', { heartRateBpm: 130 })
  expect(zone(ride).html).toContain('neben deinem Puls')
  ride.updateProfile({ zoneGuide: false })
  expect(zone(ride)).toMatchObject({ on: 'false', min: { value: '121' } })
  expect(zone(ride).html).toContain('Beim Fahren ausgeblendet')
  expect(ride.profile.pulseTarget).toEqual(pulseTarget)
})

it('locks the limits during a ride but keeps the switch usable', () => {
  const { ride, trainer } = rig({ pulseTarget })
  trainer()
  expect(ride.session).toBeTruthy()
  expect(zone(ride)).toMatchObject({
    on: 'true',
    locked: false,
    min: { value: '121', disabled: true },
    max: { value: '139', disabled: true },
  })
})

it('explains a ride without limits and a demo instead of promising a zone', () => {
  const without = rig()
  without.trainer()
  expect(zone(without.ride)).toMatchObject({ min: { value: '', disabled: true }, locked: false })
  expect(zone(without.ride).html).toContain('Diese Fahrt läuft ohne Pulsgrenzen')

  const demo = rig({ pulseTarget }).ride
  demo.receive('heart', { heartRateBpm: 130 })
  demo.start('demo')
  expect(zone(demo)).toMatchObject({ min: { value: '121', disabled: true } })
  expect(zone(demo).html).toContain('In der Probefahrt gibt es keine Zone 2')
})

type Props = Record<string, any>
/** The first element in a rendered tree that fits. */
function find(
  node: ReactNode,
  fits: (e: ReactElement<Props>) => boolean,
): ReactElement<Props> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = find(child, fits)
      if (found) return found
    }
  } else if (isValidElement<Props>(node)) return fits(node) ? node : find(node.props.children, fits)
}
/** Types into the fields one after the other, one per render, and returns the page after the last one. */
function typing(ride: Workout, ...entries: [label: string, value: string][]) {
  let page: ReactNode
  let closed = 0
  const left = [...entries]
  const input = (label: string) =>
    find(page, (e) => e.type === 'input' && e.props['aria-label'] === label)!.props
  function Probe() {
    page = Settings({ ride, close: () => closed++, stats: null })
    const [label, value] = left.shift() ?? []
    if (label) input(label).onChange({ target: { value } })
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  return {
    km: input('Distanzziel').value,
    button: find(page, (e) => e.props.type === 'submit')!.props.children,
    /** Whether the page was saved or left as it is, and then closed. */
    submit() {
      find(page, (e) => e.type === 'form')!.props.onSubmit({ preventDefault() {} })
      return closed === 1
    },
  }
}
const lapKm = circuits.city.length / 1000

it('shows a lap goal in short form and leaves it alone', () => {
  const { ride } = rig({ targetKm: lapKm })
  const page = typing(ride)
  expect(page).toMatchObject({ km: '9.1', button: 'Fertig' })
  expect(page.submit()).toBe(true)
  expect(ride.profile.targetKm).toBe(lapKm)
})

it('keeps the exact lap goal when other values are saved', () => {
  const { ride } = rig({ targetKm: lapKm })
  const page = typing(ride, ['Zeitziel', '45'])
  expect(page).toMatchObject({ km: '9.1', button: 'Speichern' })
  expect(page.submit()).toBe(true)
  expect(ride.profile).toMatchObject({ targetMinutes: 45, targetKm: lapKm })
})

it('takes a typed distance literally and still checks its step', () => {
  const save = (...values: string[]) => {
    const { ride } = rig({ targetKm: lapKm })
    const page = typing(ride, ...values.map((v): [string, string] => ['Distanzziel', v]))
    return [page.km, page.submit(), ride.profile.targetKm]
  }
  expect(save('9', '9.1')).toEqual(['9.1', true, 9.1])
  expect(save('36.9')).toEqual(['36.9', true, 36.9])
  expect(save('0')).toEqual(['0', true, 0])
  expect(save('9.15')).toEqual(['9.15', false, lapKm])
  expect(save('')).toEqual(['', false, lapKm])
})
