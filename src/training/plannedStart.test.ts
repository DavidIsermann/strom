import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Journal } from '../storage/journal'
import { circuits } from '../world/course'
import { readProfile } from './profile'
import { Workout } from './session'

const key = 'strom.starts.1'
const store = new Map<string, string>()
let full = false

beforeEach(() => {
  store.clear()
  full = false
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, value: string) => {
      if (full) throw new DOMException('full', 'QuotaExceededError')
      store.set(k, value)
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

/** The app as it opens in a tab, with the stored profile and starts. */
function open(journal = new Journal('start-' + crypto.randomUUID())) {
  let ms = 0
  const ride = new Workout(journal, readProfile(), () => ms)
  const step = (dt: number) => {
    ms += dt
    ride.tick()
  }
  const trainer = (powerW: number) => {
    ride.devices.trainer = { name: 'Test', protocol: 'FTMS', disconnect: async () => {} }
    ride.receive('trainer', { powerW })
    ride.start('trainer')
  }
  return { ride, step, trainer, journal }
}
function planned() {
  const app = open()
  app.ride.updateProfile({ route: 'havel', targetMinutes: 45 })
  app.ride.previewAt(4321.5)
  return app
}
function expectPlan({ ride }: { ride: Workout }) {
  expect(ride.profile).toMatchObject({ route: 'havel', targetMinutes: 45 })
  expect(ride.startM).toBe(4321.5)
  expect(ride.plannedStart('havel')).toBe(4321.5)
  expect(ride.distance).toBe(4321.5)
}

describe('a confirmed starting point', () => {
  it('is back after a reload together with the goal and is where the ride begins', () => {
    const before = planned()
    const { ride, trainer } = open()
    expectPlan({ ride })
    expect(ride.frame.gradePercent).toBe(before.ride.frame.gradePercent)
    trainer(120)
    expect(ride.currentActivity()!.entry).toMatchObject({ route: 'havel', startM: 4321.5 })
  })

  it.each(['pause', 'finish', 'discard'] as const)(
    'survives giving up by %s while waiting for the first watts',
    async (leave) => {
      const app = planned()
      app.trainer(0)
      app.step(3000)
      expect(app.ride.phase).toBe('waiting')
      await app.ride[leave]()
      expect(app.ride.phase).toBe('ready')
      expectPlan(app)
      expectPlan(open())
      expect(await app.journal.list()).toEqual([])
    },
  )

  it('survives a demo that is left before it has moved', async () => {
    const app = planned()
    app.ride.start('demo')
    await app.ride.discard()
    expectPlan(app)
    expectPlan(open())
  })

  it('stays separate for each course, across switching and reloading', () => {
    const { ride } = open()
    const starts = { city: 1538, north: 2420, long: 23500, havel: 4321.5 }
    const routes = Object.keys(starts) as (keyof typeof starts)[]
    for (const route of routes) {
      ride.updateProfile({ route })
      expect(ride.startM).toBe(0)
      ride.previewAt(starts[route])
    }
    const { ride: next } = open()
    expect(next.startM).toBe(4321.5)
    for (const route of routes) {
      expect(next.plannedStart(route)).toBe(starts[route])
      next.updateProfile({ route })
      expect(next.startM).toBe(starts[route])
    }
  })

  it('keeps the choice another tab made for a different course', () => {
    const [one, two] = [open(), open()]
    one.ride.previewAt(1538)
    two.ride.updateProfile({ route: 'havel' })
    two.ride.previewAt(4321.5)
    const { ride } = open()
    expect(ride.plannedStart('city')).toBe(1538)
    expect(ride.plannedStart('havel')).toBe(4321.5)
  })

  it.each(Object.values(circuits))('stays on the last metre of $id', ({ id, length }) => {
    const { ride } = open()
    ride.updateProfile({ route: id })
    for (const at of [length - 0.5, length - 0.01, length, length + 900]) {
      ride.previewAt(at)
      const expected = Math.min(at, length - 0.01)
      expect(ride.startM).toBe(expected)
      expect(open().ride.startM).toBe(expected)
    }
    ride.previewAt(-3)
    expect(open().ride.startM).toBe(0)
    ride.previewAt(815)
    ride.previewAt(NaN)
    expect(open().ride.startM).toBe(815)
  })
})

describe('rides and the planned start', () => {
  it.each(['finish', 'discard'] as const)(
    'keeps start and goal after a real ride and %s',
    async (end) => {
      const app = planned()
      app.trainer(150)
      app.step(3000)
      app.ride.previewAt(99)
      await app.ride[end]()
      expectPlan(app)
      expectPlan(open())
      const entries = await app.journal.list()
      expect(entries.map((e) => e.startM)).toEqual(end === 'finish' ? [4321.5] : [])
    },
  )

  it.each(['finish', 'discard'] as const)(
    'demo %s preserves a newer selection in another window',
    async (end) => {
      const first = open()
      first.ride.updateProfile({ route: 'havel' })
      // An open window need not have chosen a start at all.
      first.ride.start('demo')
      first.step(1800)
      first.ride.pause()
      const other = open()
      other.ride.updateProfile({ targetKm: 6.4 })
      other.ride.previewAt(9795)
      await first.ride[end]()
      expect(first.ride.startM).toBe(0)
      expect(open().ride.profile.targetKm).toBe(6.4)
      expect(open().ride.startM).toBe(9795)
    },
  )

  it.each([4321.5, 9795, 0])(
    'the next ride keeps a newly confirmed start at %s m even at the same meeting point',
    async (at) => {
      const first = planned()
      const other = open()
      first.ride.start('demo')
      first.step(2000)
      other.ride.previewAt(at)
      const saved = await first.ride.finish()
      expect(saved?.entry.startM).toBe(4321.5)
      expect(first.ride.chosenStart('havel')).toBeUndefined()
      expect(open().ride.chosenStart('havel')).toBe(at)
    },
  )

  it('can clear an unmodified start saved by an older version', async () => {
    store.set(key, JSON.stringify({ city: 1538, havel: 0 }))
    const first = open()
    first.ride.start('demo')
    first.step(1600)
    await first.ride.discard()
    expect(open().ride.chosenStart('city')).toBeUndefined()
    expect(open().ride.chosenStart('havel')).toBe(0)
  })

  it('clears the start of its own course after a ridden demo, also for the next reload', async () => {
    const app = planned()
    app.ride.updateProfile({ route: 'city' })
    app.ride.previewAt(1538)
    app.ride.start('demo')
    app.step(2000)
    const saved = await app.ride.finish()
    expect(saved?.entry.startM).toBe(1538)
    for (const { ride } of [app, open()]) {
      expect(ride.startM).toBe(0)
      expect(ride.plannedStart('havel')).toBe(4321.5)
    }
  })

  it.each([
    ['trainer', 'finish', 'havel'],
    ['trainer', 'discard', 'north'],
    ['demo', 'finish', 'havel'],
    ['demo', 'discard', 'north'],
  ] as const)('never mixes a recovered %s ride (%s, %s) with the plan', async (source, end, route) => {
    const first = open()
    first.ride.updateProfile({ route })
    first.ride.previewAt(2420)
    if (source === 'demo') first.ride.start('demo')
    else first.trainer(140)
    first.step(2000)
    await first.ride.checkpoint()
    const [{ id }] = await first.journal.list()

    planned()
    const app = open(first.journal)
    app.ride.recover(await app.journal.load(id))
    expect(app.ride.startM).toBe(2420)
    expect(app.ride.distance).toBeCloseTo(2420 + app.ride.frame.distanceM)
    app.ride.previewAt(99)
    app.ride.updateProfile({ sound: false })
    expectPlan(open())
    await app.ride[end]()
    expectPlan(app)
    expectPlan(open())
    expect((await app.journal.list()).map((e) => e.startM)).toEqual(end === 'finish' ? [2420] : [])
  })
})

describe('storage for the starting points', () => {
  it('opens at the beginning of the course with settings from before there were any', () => {
    store.set('strom.settings.1', JSON.stringify({ route: 'havel', targetMinutes: 45 }))
    const { ride } = open()
    expect(ride.profile.targetMinutes).toBe(45)
    expect(ride.startM).toBe(0)
    expect(store.has(key)).toBe(false)
  })

  it.each(['', '{', 'null', '7', '"havel"', '[1,2]'])('ignores the damaged value %j', (value) => {
    store.set(key, value)
    const { ride } = open()
    expect(ride.startM).toBe(0)
    ride.previewAt(815)
    expect(open().ride.startM).toBe(815)
  })

  it('drops only entries that are no place on their course', () => {
    const { city, long } = circuits
    const stored = { city: city.length, north: -1, long: long.length - 0.01, havel: '4321.5', moon: 5 }
    store.set(key, JSON.stringify(stored))
    const { ride } = open()
    expect(ride.plannedStart('city')).toBe(0)
    expect(ride.plannedStart('north')).toBe(0)
    expect(ride.plannedStart('havel')).toBe(0)
    expect(ride.plannedStart('long')).toBe(long.length - 0.01)
  })

  it('still rides from the chosen start when storage is full, and says so', () => {
    const app = planned()
    full = true
    app.ride.previewAt(5000)
    expect(app.ride.startM).toBe(5000)
    expect(app.ride.warning).toBe('Der Startpunkt konnte nur für dieses Fenster übernommen werden.')
    app.trainer(130)
    expect(app.ride.currentActivity()!.entry.startM).toBe(5000)
    expectPlan(open())
  })

  it('works without any access to storage', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    const { ride } = open()
    expect(ride.startM).toBe(0)
    ride.previewAt(815)
    expect(ride.startM).toBe(815)
  })
})
