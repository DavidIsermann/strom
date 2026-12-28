import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { RideEngine, type RideFrame } from '../ride'
import { Journal, type Activity, type Entry } from '../storage/journal'
import { defaults } from '../training/profile'
import { climbs } from '../world/climbs'
import { circuits } from '../world/course'
import { priorEfforts } from './efforts'

const course = circuits.havel
const [chaussee, willi] = climbs(course)
const span = willi.to - willi.from
const live = () => new AbortController().signal

type Leg = [metres: number, powerW: number]
/** One active second per leg, by default from the foot of Willi. */
function ride(day: number, legs: Leg[], overrides: Partial<Entry> = {}, config = defaults): Activity {
  const engine = new RideEngine(config, () => 0)
  const samples: RideFrame[] = legs.map(([distanceM, powerW]) => ({
    ...engine.advance(1, { powerW }),
    distanceM,
  }))
  const startedAt = Date.UTC(2026, 0, day)
  const state = engine.snapshot(legs.length)
  const entry: Entry = {
    id: 'day-' + day,
    route: 'havel',
    source: 'trainer',
    calibrated: true,
    startM: willi.from,
    targetMinutes: 0,
    status: 'saved',
    startedAt,
    updatedAt: startedAt + 1000,
    revision: 1,
    pauses: [],
    state: { ...state, frame: { ...state.frame, distanceM: legs.at(-1)![0] } },
    ...overrides,
  }
  return { entry, samples }
}
/** A single ascent of Willi at constant power. */
const climb = (
  day: number,
  seconds: number,
  powerW = 200,
  overrides?: Partial<Entry>,
  config?: typeof defaults,
) =>
  ride(
    day,
    Array.from({ length: seconds }, (_, i): Leg => [
      i + 1 === seconds ? span : (span * (i + 1)) / seconds,
      powerW,
    ]),
    overrides,
    config,
  )

async function journalOf(...rides: Activity[]) {
  const journal = new Journal('efforts-' + crypto.randomUUID())
  await journal.addSaved(rides.map(({ entry, samples }) => ({ entry, chunks: [samples] })))
  return { journal, load: vi.spyOn(journal, 'load') }
}
/** For entries the journal itself would refuse to import. */
function listing(...rides: Activity[]) {
  const load = vi.fn(async (id: string) => rides.find((r) => r.entry.id === id)!)
  return { list: async () => rides.map((r) => r.entry).sort((a, b) => b.startedAt - a.startedAt), load }
}

it('reports the best and the latest earlier ride of each completed climb', async () => {
  const { journal } = await journalOf(
    climb(1, 60, 180),
    climb(2, 50, 240),
    climb(3, 55, 210),
    climb(5, 40),
  )
  const now = climb(4, 52)
  const result = await priorEfforts(now, journal, live())
  expect([...result.keys()]).toEqual([willi.from])
  const prior = result.get(willi.from)!
  expect(prior).toMatchObject({ climb: willi, count: 3, unreadable: 0, otherMass: 0 })
  expect(prior.best).toMatchObject({ rideId: 'day-2', startedAt: Date.UTC(2026, 0, 2) })
  expect(prior.best!.duration).toBeCloseTo(50)
  expect(prior.best!.watts).toBeCloseTo(240)
  expect(prior.latest).toMatchObject({ rideId: 'day-3' })
  expect(prior.latest!.watts).toBeCloseTo(210)
})

it('credits an equal best time to the ride that set it first', async () => {
  const { journal } = await journalOf(climb(1, 50), climb(2, 50))
  const prior = (await priorEfforts(climb(3, 50), journal, live())).get(willi.from)!
  expect(prior.best!.rideId).toBe('day-1')
  expect(prior.latest!.rideId).toBe('day-2')
})

it('counts only the fastest of several ascents in one ride', async () => {
  const lap = course.length
  const laps = ride(1, [
    [span / 2, 100],
    [span, 100],
    [lap, 150],
    [lap + span, 300],
    [2 * lap, 150],
    [2 * lap + span / 3, 90],
    [2 * lap + (span * 2) / 3, 90],
    [2 * lap + span, 90],
  ])
  const { journal } = await journalOf(laps)
  const prior = (await priorEfforts(climb(2, 50), journal, live())).get(willi.from)!
  expect(prior.count).toBe(1)
  expect(prior.latest).toBe(prior.best)
  expect(prior.best!.duration).toBeCloseTo(1)
  expect(prior.best!.watts).toBeCloseTo(300)
})

it('separates trainer rides from demos and skips other courses, open and simultaneous rides', async () => {
  const demo = climb(1, 30, 200, { source: 'demo' })
  const others = [
    climb(2, 30, 200, { route: 'city', startM: 0 }),
    climb(3, 30, 200, { status: 'open' }),
    climb(9, 30, 200, { id: 'same-start' }),
  ]
  const journal = listing(demo, climb(4, 60), ...others)
  const trainer = await priorEfforts(climb(9, 50), journal, live())
  expect(trainer.get(willi.from)).toMatchObject({ count: 1, best: { rideId: 'day-4' } })
  const trial = await priorEfforts(climb(9, 50, 200, { source: 'demo' }), journal, live())
  expect(trial.get(willi.from)).toMatchObject({ count: 1, best: { rideId: 'day-1' } })
  expect(journal.load.mock.calls).toEqual([['day-4'], ['day-1']])
})

it('compares by the total mass of rider and bike and reports the rides left out', async () => {
  const sameTotal = {
    ...defaults,
    weightKg: defaults.weightKg - 1,
    bikeKg: defaults.bikeKg + 1,
    ftp: 300,
  }
  const lighter = { ...defaults, weightKg: defaults.weightKg - 1 }
  const { journal, load } = await journalOf(
    climb(1, 60, 200, {}, sameTotal),
    climb(2, 40, 200, {}, lighter),
  )
  const prior = (await priorEfforts(climb(3, 50), journal, live())).get(willi.from)!
  expect(prior).toMatchObject({
    count: 1,
    otherMass: 1,
    best: { rideId: 'day-1' },
    latest: { rideId: 'day-1' },
  })
  expect(load).toHaveBeenCalledTimes(1)
})

it('does not load rides that cannot have covered a requested climb', async () => {
  const short = ride(1, [[span - 1, 200]])
  // Starts just past the foot and ends before coming round again.
  const past = ride(2, [[course.length - 1, 200]], { startM: willi.from + 0.5 })
  // Reaches the foot from the start line, but only the first climb is complete.
  const early = ride(3, [[willi.to - 1, 200]], { startM: 0 })
  const { journal, load } = await journalOf(short, past, early)
  const list = vi.spyOn(journal, 'list')
  const result = await priorEfforts(climb(4, 50), journal, live())
  expect(result.get(willi.from)).toEqual({ climb: willi, count: 0, unreadable: 0, otherMass: 0 })
  expect(load).not.toHaveBeenCalled()

  list.mockClear()
  expect((await priorEfforts(ride(5, [[span / 2, 200]]), journal, live())).size).toBe(0)
  expect(list).not.toHaveBeenCalled()

  const both = await priorEfforts(ride(6, [[willi.to, 200]], { startM: 0 }), journal, live())
  // The second ride did complete this climb after passing the start line.
  expect(both.get(chaussee.from)).toMatchObject({ count: 2, latest: { rideId: 'day-3' } })
  expect(both.get(willi.from)).toMatchObject({ count: 0, unreadable: 0 })
})

it('marks damaged rides on the climbs they covered and keeps the others', async () => {
  const good = climb(1, 60)
  const nan = climb(2, 40)
  nan.samples = nan.samples.map((s, i) => (i === 7 ? { ...s, workKj: NaN } : s))
  const backwards = climb(3, 40)
  backwards.samples = backwards.samples.map((s, i) => (i === 7 ? { ...s, distanceM: 0 } : s))
  const cut = climb(4, 40)
  cut.samples = cut.samples.slice(0, -1)
  const meta = climb(5, 40)
  meta.entry = { ...meta.entry, state: { ...meta.entry.state, frame: undefined! } }
  const missing = climb(6, 40)
  const journal = listing(good, nan, backwards, cut, meta, missing)
  const read = journal.load.getMockImplementation()!
  journal.load.mockImplementation(async (id) => {
    if (id === 'day-6') throw new Error('Die Aufzeichnung ist unvollständig.')
    return read(id)
  })
  const prior = (await priorEfforts(climb(7, 50), journal, live())).get(willi.from)!
  expect(prior).toMatchObject({
    count: 1,
    unreadable: 5,
    best: { rideId: 'day-1' },
    latest: { rideId: 'day-1' },
  })
})

it('reads rides one at a time and only once per saved revision', async () => {
  const rides = Array.from({ length: 40 }, (_, i) => climb(i + 1, 50 + (i % 7)))
  const journal = listing(...rides)
  const read = journal.load.getMockImplementation()!
  let active = 0
  let peak = 0
  journal.load.mockImplementation(async (id) => {
    peak = Math.max(peak, ++active)
    await new Promise((resolve) => setTimeout(resolve))
    active--
    return read(id)
  })
  const first = await priorEfforts(climb(50, 50), journal, live())
  expect(first.get(willi.from)!.count).toBe(40)
  expect(peak).toBe(1)
  expect(journal.load).toHaveBeenCalledTimes(40)
  expect(await priorEfforts(climb(51, 50), journal, live())).toEqual(first)
  expect(journal.load).toHaveBeenCalledTimes(40)

  rides[3].entry = { ...rides[3].entry, revision: 2 }
  await priorEfforts(climb(52, 50), journal, live())
  expect(journal.load).toHaveBeenCalledTimes(41)
})

it('stops reading on abort, also when the pending read fails', async () => {
  const journal = listing(climb(1, 50), climb(2, 50), climb(3, 50))
  const closed = new AbortController()
  closed.abort()
  await expect(priorEfforts(climb(4, 50), journal, closed.signal)).rejects.toThrow(
    expect.objectContaining({ name: 'AbortError' }),
  )
  expect(journal.load).not.toHaveBeenCalled()

  const change = new AbortController()
  journal.load.mockImplementationOnce(async () => {
    change.abort()
    throw new Error('QA')
  })
  await expect(priorEfforts(climb(4, 50), journal, change.signal)).rejects.toThrow(
    expect.objectContaining({ name: 'AbortError' }),
  )
  expect(journal.load).toHaveBeenCalledTimes(1)
})

it('passes on a journal that cannot be listed', async () => {
  const journal = { list: () => Promise.reject(new Error('QA')), load: vi.fn() }
  await expect(priorEfforts(climb(1, 50), journal, live())).rejects.toThrow('QA')
})
