import 'fake-indexeddb/auto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Journal } from '../storage/journal'
import { Home } from '../ui/Home'
import { chooseLight, lightAt, lightChoice } from './daylight'
import { defaults, normalize, readProfile, type Profile } from './profile'
import { review } from './replay'
import { Workout } from './session'

vi.mock('../ui/Welcome', () => ({
  WelcomeFilm: () => null,
  WelcomeMap: () => null,
  RouteFilm: ({ src }: { src: string }) => createElement('video', { src }),
}))
vi.stubGlobal('innerWidth', 1600)
vi.stubGlobal('innerHeight', 900)
const key = 'strom.settings.1'
const store = new Map<string, string>()
/** Local time, so the limits hold in every time zone. */
const local = (time: string, day = '2026-06-10') => new Date(day + 'T' + time)
const clock = (time: string, day?: string) => vi.setSystemTime(local(time, day))
function rig(profile: Partial<Profile> = { autoLight: true }, journal?: Journal) {
  let ms = 0
  const ride = new Workout(journal, { ...defaults, ...profile }, () => ms)
  /** Moves both clocks. */
  const pass = (dt: number) => {
    ms += dt
    vi.setSystemTime(Date.now() + dt)
    ride.tick()
  }
  return { ride, pass }
}
const newJournal = () => new Journal('light-' + crypto.randomUUID())

beforeEach(() => {
  // IndexedDB still needs its real timers.
  vi.useFakeTimers({ toFake: ['Date'] })
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, value: string) => store.set(k, value),
  })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('limits of the local day', () => {
  it.each([
    ['00:00:00.000', 'dusk'],
    ['05:59:59.999', 'dusk'],
    ['06:00:00.000', 'day'],
    ['12:00:00.000', 'day'],
    ['16:59:59.999', 'day'],
    ['17:00:00.000', 'sunset'],
    ['20:59:59.999', 'sunset'],
    ['21:00:00.000', 'dusk'],
    ['23:59:59.999', 'dusk'],
  ])('%s is %s in summer, in winter and on both days of the clock change', (time, light) => {
    for (const day of ['2026-06-21', '2026-12-21', '2026-03-29', '2026-10-25'])
      expect(lightAt(local(time, day))).toBe(light)
  })
})

describe('choices by hand', () => {
  it.each(['day', 'sunset', 'dusk'] as const)('leaves an old profile with %s as it was', (light) => {
    const { autoLight: _, ...old } = { ...defaults, light, ftp: 244, camera: 'wide' as const }
    const stored = JSON.stringify(old)
    store.set(key, stored)
    for (const time of ['03:00', '12:00', '19:00', '22:00']) {
      clock(time)
      const ride = new Workout()
      ride.readClock()
      expect(ride.light).toBe(light)
      expect(ride.scenery).toEqual({ ...old, autoLight: false })
    }
    expect(store.get(key)).toBe(stored)
  })
  it('only accepts a real switch and is off for a new rider', () => {
    expect(readProfile().autoLight).toBe(false)
    for (const autoLight of [1, 'true', null])
      expect(normalize({ autoLight } as never).autoLight).toBe(false)
  })
  it('keeps the last choice by hand below the automatic mode', () => {
    clock('12:00')
    const { ride } = rig({ light: 'dusk' })
    ride.updateProfile(chooseLight('auto'))
    expect([ride.light, lightChoice(ride.profile)]).toEqual(['day', 'auto'])
    expect(JSON.parse(store.get(key)!)).toMatchObject({ light: 'dusk', autoLight: true })
    expect(new Workout().light).toBe('day')
    ride.updateProfile({ autoLight: false })
    expect(ride.light).toBe('dusk')
    ride.updateProfile(chooseLight('sunset'))
    expect(readProfile()).toMatchObject({ light: 'sunset', autoLight: false })
  })
})

describe('preview', () => {
  it('follows the clock on arrival and with a new route, without a timer or a needless update', () => {
    clock('16:59')
    const { ride, pass } = rig()
    const changed = vi.fn()
    ride.subscribe(changed)
    pass(60_000)
    expect(ride.light).toBe('day')
    ride.readClock()
    ride.readClock()
    expect(ride.light).toBe('sunset')
    expect(changed).toHaveBeenCalledTimes(1)
    clock('21:00')
    ride.updateProfile({ sound: false })
    expect(ride.light).toBe('sunset')
    ride.updateProfile({ route: 'havel' })
    expect(ride.light).toBe('dusk')
  })
  it('does not update a choice by hand', () => {
    clock('12:00')
    const { ride } = rig({ light: 'day' })
    const changed = vi.fn()
    ride.subscribe(changed)
    clock('22:00')
    ride.readClock()
    expect(changed).not.toHaveBeenCalled()
  })
})

describe('ride', () => {
  it('keeps the light of the start across every limit, a pause and other settings', async () => {
    clock('16:59:58')
    const { ride, pass } = rig(undefined, newJournal())
    ride.readClock()
    ride.start('demo')
    for (let i = 0; i < 5; i++) pass(1000)
    expect(Date.now()).toBeGreaterThan(+local('17:00'))
    expect(ride.light).toBe('day')
    ride.pause()
    clock('21:30')
    ride.tick()
    ride.readClock()
    ride.updateProfile({ camera: 'side', route: 'north' })
    ride.updateProfile(chooseLight('auto'))
    ride.resume()
    pass(1000)
    expect([ride.running, ride.light, ride.scenery.light]).toEqual([true, 'day', 'day'])
    expect(review(ride.currentActivity()!, ride.scenery).options.light).toBe('day')
    await ride.finish()
    expect(ride.light).toBe('dusk')
  })
  it('still obeys a choice by hand during a ride and returns to the light of the start', () => {
    clock('12:00')
    const { ride } = rig(undefined, newJournal())
    ride.start('demo')
    clock('19:00')
    ride.updateProfile(chooseLight('dusk'))
    expect(ride.light).toBe('dusk')
    ride.updateProfile(chooseLight('auto'))
    expect(ride.light).toBe('day')
  })
  it('restores the selected light even if the course loaded across the hour', async () => {
    const journal = newJournal()
    clock('16:59:55')
    const first = rig(undefined, journal)
    first.ride.readClock()
    first.pass(10_000)
    first.ride.start('demo')
    first.pass(1_000)
    expect(first.ride.light).toBe('day')
    await first.ride.checkpoint()
    const saved = await journal.load(first.ride.session!.session.id)
    const { ride } = rig(undefined, journal)
    ride.recover(saved)
    expect(ride.light).toBe('day')
    await ride.discard()
  })
  it('recovers the light of the start after a restart and reads the clock for the next ride', async () => {
    const journal = newJournal()
    clock('18:00')
    const first = rig(undefined, journal)
    first.ride.updateProfile(chooseLight('auto'))
    first.ride.start('demo')
    first.pass(2000)
    await first.ride.checkpoint()
    clock('08:00', '2026-06-11')
    const ride = new Workout(journal)
    expect(ride.light).toBe('day')
    ride.recover(await journal.load(first.ride.session!.session.id))
    expect(ride.light).toBe('sunset')
    ride.readClock()
    ride.resume()
    expect([ride.running, ride.light]).toEqual([true, 'sunset'])
    await ride.discard()
    expect(ride.light).toBe('day')
    expect(readProfile()).toMatchObject({ light: 'day', autoLight: true })
  })
})

describe('menus', () => {
  const noop = () => {}
  const home = (ride: Workout) =>
    renderToStaticMarkup(
      createElement(Home, {
        ride,
        open: noop,
        welcome: false,
        setWelcome: noop,
        begin: noop,
        backdrop: false,
        pauseFilm: false,
        film: false,
        withoutFilm: noop,
        ready: true,
        full: false,
        expand: noop,
        pair: noop,
        rerouting: noop,
        note: '',
        pace: 0.5,
        recover: noop,
      }),
    )

  it('names the mode and plays a single film in the light of the clock', () => {
    clock('19:00')
    const { ride } = rig({ autoLight: true, light: 'day' })
    const html = home(ride)
    expect(html).toContain('<span>Automatisch</span>')
    expect(html.match(/\/scenes\/[^"]+\.mp4/g)).toEqual(['/scenes/city-sunset.mp4'])
    ride.updateProfile(chooseLight('day'))
    expect(home(ride)).toContain('<span>Tageslicht</span>')
  })
})
