import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SensorReading } from '../sensors'
import { Journal, restoreEngine } from '../storage/journal'
import { defaults } from './profile'
import { Workout } from './session'

const epoch = Date.UTC(2026, 0, 10, 8)
let wall = epoch
const name = () => 'persistence-' + crypto.randomUUID()

/** Every window has its own connection, as in the browser. */
async function rider(database: string) {
  const journal = new Journal(database)
  let mono = 0
  const ride = new Workout(journal, defaults, () => mono)
  let send: (data: SensorReading) => void = () => {}
  await ride.pair('trainer', async (data) => {
    send = data
    return { name: 'Simulation', protocol: 'FTMS', disconnect: async () => {} }
  })
  const pedal = (seconds: number, powerW = 180) => {
    for (let i = 0; i < seconds; i++) {
      send({ powerW })
      mono += 1000
      wall += 1000
      ride.tick()
    }
  }
  return {
    ride,
    journal,
    pedal,
    start() {
      send({ powerW: 180 })
      ride.start('trainer')
    },
    resume() {
      send({ powerW: 180 })
      ride.resume()
    },
    idle(ms: number) {
      mono += ms
      wall += ms
      ride.tick()
    },
  }
}

/** IndexedDB commits, but the connection breaks before the page hears about it. */
function loseReply(journal: Journal, times = 1) {
  const append = journal.append.bind(journal)
  const spy = vi.spyOn(journal, 'append')
  for (let i = 0; i < times; i++)
    spy.mockImplementationOnce(async (...args) => {
      await append(...args)
      throw new DOMException('Connection lost', 'AbortError')
    })
  return spy
}

beforeEach(() => {
  wall = epoch
  vi.spyOn(Date, 'now').mockImplementation(() => wall)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a commit whose confirmation is lost', () => {
  it.each([1, 3])('does not stop a ride with its own checkpoint (%i in a row)', async (times) => {
    const database = name()
    const { ride, journal, pedal, start } = await rider(database)
    start()
    pedal(4) // Before the first automatic checkpoint.
    loseReply(journal, times)
    for (let i = 0; i < times; i++) {
      await ride.checkpoint()
      expect(ride.warning).toContain('Connection lost')
      pedal(1)
    }
    await ride.checkpoint()
    expect(ride.session?.conflict).toBeFalsy()
    expect(ride.running).toBe(true)
    expect(ride.warning).toBe('')
    pedal(4)
    const saved = (await ride.finish())!
    expect(saved.samples).toHaveLength(8 + times)
    expect(await new Journal(database).load(saved.entry.id)).toEqual(saved)
  })

  it('recognises its own checkpoint after a further attempt was rolled back', async () => {
    const database = name()
    const { ride, journal, pedal, start } = await rider(database)
    start()
    pedal(2)
    loseReply(journal)
    await ride.checkpoint()
    pedal(1)
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => {
      throw new DOMException('QA', 'QuotaExceededError')
    })
    await ride.checkpoint()
    expect(ride.warning).toContain('QA')
    pedal(1)
    const saved = (await ride.finish())!
    expect(saved.samples).toHaveLength(4)
    expect(await new Journal(database).load(saved.entry.id)).toEqual(saved)
  })

  it.each(['save again', 'resume'] as const)('keeps a finished ride usable: %s', async (next) => {
    const database = name()
    const { ride, journal, pedal, start, resume } = await rider(database)
    start()
    pedal(4)
    loseReply(journal)
    expect(await ride.finish()).toBeUndefined()
    expect(ride.phase).toBe('paused')
    if (next === 'resume') {
      resume()
      pedal(3)
    }
    const saved = (await ride.finish())!
    expect(saved.samples).toHaveLength(next === 'resume' ? 7 : 4)
    expect(await new Journal(database).load(saved.entry.id)).toEqual(saved)
    expect(await new Journal(database).ids()).toHaveLength(1)
  })

  it('still yields to another window that continued from the unconfirmed checkpoint', async () => {
    const database = name()
    const a = await rider(database)
    a.start()
    a.pedal(4)
    loseReply(a.journal)
    await a.ride.checkpoint()
    const id = a.ride.session!.session.id
    const b = await rider(database)
    b.ride.recover(await b.journal.load(id))
    b.resume()
    b.pedal(3, 220)
    const saved = (await b.ride.finish())!
    a.pedal(2)
    await a.ride.checkpoint()
    expect(a.ride.session?.conflict).toBe(true)
    expect(a.ride.currentActivity()!.samples).toHaveLength(6)
    expect(await b.journal.load(id)).toEqual(saved)
  })
})

it('reopens a dead connection during the ride and keeps every second', async () => {
  const database = name()
  const open = vi.spyOn(indexedDB, 'open')
  const { ride, pedal, start } = await rider(database)
  start()
  pedal(6)
  await ride.checkpoint()
  // The browser dropped the connection without ever delivering its close event.
  for (const { value } of open.mock.results) (value as IDBOpenDBRequest).result.close()
  pedal(6)
  await ride.checkpoint()
  pedal(6)
  const saved = (await ride.finish())!
  expect(saved.samples).toHaveLength(18)
  expect(await new Journal(database).load(saved.entry.id)).toEqual(saved)
})

it('still retries an unsaved pause after an interrupted removal', async () => {
  const database = name()
  const { ride, journal, pedal, start, idle } = await rider(database)
  start()
  pedal(12)
  await ride.checkpoint()
  pedal(3)
  vi.spyOn(journal, 'append').mockRejectedValueOnce(new Error('quota'))
  ride.pause()
  await vi.waitFor(() => expect(ride.warning).toContain('quota'))
  let fail = (_: Error) => {}
  vi.spyOn(journal, 'remove').mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
  const removal = expect(ride.discard()).rejects.toThrow('closing')
  await vi.waitFor(() => expect(journal.remove).toHaveBeenCalled())
  // The retry falls due while the ride is locked.
  idle(6000)
  fail(new Error('closing'))
  await removal
  expect(ride.phase).toBe('paused')
  idle(6000)
  const { id } = ride.session!.session
  await vi.waitFor(async () => expect((await new Journal(database).load(id)).samples).toHaveLength(15))
})

it('saves once with everything when checkpoints fail for a long time, even mid-write', async () => {
  const database = name()
  const { ride, pedal, start } = await rider(database)
  start()
  pedal(1200)
  await ride.checkpoint()
  const id = ride.session!.session.id
  const before = await new Journal(database).load(id)
  // Samples are queued, then the metadata fails: every write of ten minutes rolls back.
  const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('QA', 'QuotaExceededError')
  })
  for (let minute = 0; minute < 10; minute++) {
    pedal(60, 150 + minute)
    await ride.checkpoint()
  }
  expect(ride.running).toBe(true)
  expect(ride.warning).toContain('QA')
  expect(await new Journal(database).load(id)).toEqual(before)
  expect(await ride.finish()).toBeUndefined()
  expect(ride.currentActivity()!.samples).toHaveLength(1800)
  put.mockRestore()
  const saved = (await ride.finish())!
  expect(saved.samples).toHaveLength(1800)
  expect(saved.entry.sensorSummary).toBeDefined()
  expect(await new Journal(database).load(id)).toEqual(saved)
})

it('finishes on top of a failing checkpoint, once, despite repeated clicks and a closing page', async () => {
  const database = name()
  const { ride, journal, pedal, start } = await rider(database)
  start()
  pedal(4)
  vi.spyOn(journal, 'append').mockRejectedValueOnce(new Error('busy'))
  const checkpoint = ride.checkpoint()
  pedal(4)
  const clicks = [ride.finish(), ride.finish()]
  ride.dispose()
  const [saved, repeated] = await Promise.all(clicks)
  await checkpoint
  expect(repeated).toBeUndefined()
  expect(ride.phase).toBe('ready')
  expect(saved!.samples).toHaveLength(8)
  expect(await new Journal(database).list()).toEqual([saved!.entry])
  expect(await new Journal(database).load(saved!.entry.id)).toEqual(saved)
})

it('waits for a transaction of another window without losing or doubling seconds', async () => {
  const database = name()
  const { ride, pedal, start } = await rider(database)
  start()
  pedal(3)
  await ride.checkpoint()
  const other = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open(database, 1)
    request.onsuccess = () => resolve(request.result)
  })
  const store = other.transaction(['rides', 'chunks'], 'readwrite').objectStore('rides')
  let held = true
  const hold = () => {
    if (held) store.count().onsuccess = hold
  }
  hold()
  pedal(30)
  const settled = vi.fn()
  const finish = ride.finish()
  void finish.then(settled)
  await new Promise((resolve) => setTimeout(resolve, 30))
  expect(settled).not.toHaveBeenCalled()
  held = false
  const saved = (await finish)!
  expect(saved.samples).toHaveLength(33)
  expect(await new Journal(database).load(saved.entry.id)).toEqual(saved)
})

it.each(['first window writes first', 'second window writes first'] as const)(
  'lets only one of two windows continue the same recovered ride (%s)',
  async (order) => {
    const database = name()
    const crashed = await rider(database)
    crashed.start()
    crashed.pedal(6)
    await crashed.ride.checkpoint()
    const id = crashed.ride.session!.session.id
    const a = await rider(database)
    const b = await rider(database)
    // Both load the same revision and start pedalling at once.
    const [forA, forB] = await Promise.all([a.journal.load(id), b.journal.load(id)])
    a.ride.recover(forA)
    b.ride.recover(forB)
    a.resume()
    b.resume()
    a.pedal(3, 200)
    b.pedal(4, 240)
    const [first, second] = order === 'first window writes first' ? [a, b] : [b, a]
    await Promise.all([first.ride.checkpoint(), second.ride.checkpoint()])
    const conflicts = [a, b].filter((r) => r.ride.session!.conflict)
    expect(conflicts).toHaveLength(1)
    const other = conflicts[0] === a ? b : a
    const own = conflicts[0].ride.currentActivity()!
    expect(own.samples).toHaveLength(conflicts[0] === a ? 9 : 10)
    other.pedal(2)
    const saved = (await other.ride.finish())!
    const stored = await new Journal(database).load(id)
    expect(stored).toEqual(saved)
    expect(restoreEngine(stored).frame).toEqual(saved.entry.state.frame)
  },
)
