import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { RideEngine, type RideFrame } from '../../ride'
import { defaults } from '../../training/profile'
import { Journal, type Entry } from '../journal'
import { DamagedRides, exportArchive, previewArchive } from './index'

const name = () => 'rescue-test-' + crypto.randomUUID()
const day = (n: number) => Date.UTC(2026, 0, n, 9)

async function save(db: Journal, id: string, date: number, seconds = 300.5) {
  const engine = new RideEngine(defaults, () => 0)
  engine.advance(seconds, { powerW: 150, cadenceRpm: 82 })
  const session = {
    id,
    source: 'trainer' as const,
    route: 'city' as const,
    startM: 0,
    startedAt: day(date),
    pauses: [],
    calibrated: false,
    targetMinutes: 0,
  }
  return db.append(session, engine.snapshot(), 'saved', 0, engine.samples)
}

type Chunk = { id: string; start: number; samples: RideFrame[] }

/** Raw access next to the journal: simulate old damage and prove that nothing is written. */
async function raw<T>(
  target: string,
  mode: IDBTransactionMode,
  work: (rides: IDBObjectStore, chunks: IDBObjectStore) => IDBRequest<T>[],
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(target)
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    const tx = db.transaction(['rides', 'chunks'], mode)
    const requests = work(tx.objectStore('rides'), tx.objectStore('chunks'))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    return requests.map((r) => r.result)
  } finally {
    db.close()
  }
}
const dump = (target: string) => raw(target, 'readonly', (r, c) => [r.getAll(), c.getAll()])

async function editSamples(target: string, id: string, edit: (samples: RideFrame[]) => unknown) {
  const [chunk] = await raw<Chunk>(target, 'readonly', (_, chunks) => [chunks.get([id, 0])])
  // Frames of a running engine are frozen, their copies in the store are not.
  edit(chunk.samples)
  await raw(target, 'readwrite', (_, chunks) => [chunks.put(chunk)])
}
async function editEntry(target: string, id: string, edit: (entry: Entry) => unknown) {
  const [entry] = await raw<Entry>(target, 'readonly', (rides) => [rides.get(id)])
  edit(entry)
  await raw(target, 'readwrite', (rides) => [rides.put(entry)])
}

async function shelf() {
  const target = name()
  const db = new Journal(target)
  for (const [i, id] of ['a', 'b', 'c'].entries()) await save(db, id, i + 1)
  return { target, db }
}

async function offer(db: Journal, signal?: AbortSignal): Promise<DamagedRides> {
  const error = await exportArchive(db, signal).then(
    () => undefined,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(DamagedRides)
  return error as DamagedRides
}
async function refusal(work: Promise<unknown>) {
  const error = await work.then(
    () => undefined,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(Error)
  expect(error).not.toBeInstanceOf(DamagedRides)
  return error as Error
}

afterEach(() => {
  vi.restoreAllMocks()
})

it.each<[string, (samples: RideFrame[]) => unknown]>([
  ['missing last second', (s) => s.pop()],
  ['missing first second', (s) => s.shift()],
  ['no seconds', (s) => s.splice(0)],
  ['repeated second', (s) => (s[7] = s[6])],
  ['empty second', (s) => (s[7] = null as unknown as RideFrame)],
  ['invalid number', (s) => (s[7] = { ...s[7], powerW: NaN })],
  ['regressing distance', (s) => (s[200] = { ...s[200], distanceM: 0 })],
])('names a ride with a damaged series and rescues all others on request (%s)', async (_, edit) => {
  const { target, db } = await shelf()
  await editSamples(target, 'b', edit)
  const before = await dump(target)
  const writes = (['add', 'put', 'delete', 'clear'] as const).map((method) =>
    vi.spyOn(IDBObjectStore.prototype, method),
  )

  const found = await offer(db)
  expect(found.damaged).toEqual([
    expect.objectContaining({ route: 'city', source: 'trainer', startedAt: day(2), damage: 'samples' }),
  ])
  expect(found.readableCount).toBe(2)
  const { blob, filename, count } = await found.rescue()
  expect(count).toBe(2)
  expect(filename).toMatch(/^Strom-unvollstaendig-\d{4}-\d{2}-\d{2}\.strom\.gz$/)
  for (const write of writes) expect(write).not.toHaveBeenCalled()
  expect(await dump(target)).toEqual(before)
  // The complete export stays strict afterwards.
  await offer(db)

  const copy = new Journal(name())
  const plan = await previewArchive(copy, blob)
  expect(plan).toMatchObject({ newCount: 2, existingCount: 0 })
  await plan.apply()
  expect((await copy.ids()).sort()).toEqual(['a', 'c'])
  for (const id of ['a', 'c']) expect(await copy.load(id)).toEqual(await db.load(id))
})

it('keeps the v2 header unchanged in a rescued file', async () => {
  const { target, db } = await shelf()
  await editSamples(target, 'a', (s) => s.pop())
  const { blob } = await (await offer(db)).rescue()
  const text = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
  expect(text.split('\n')[0]).toBe('{"format":"strom-rides","version":2,"count":2}')
})

it('lists every damaged ride, newest first, and never offers an empty archive', async () => {
  const { target, db } = await shelf()
  await editSamples(target, 'a', (s) => s.pop())
  await editEntry(target, 'c', (e) => (e.state.frame = { ...e.state.frame, distanceM: 1 }))
  const two = await offer(db)
  expect(two.damaged.map((r) => r.startedAt)).toEqual([day(3), day(1)])
  expect(two.readableCount).toBe(1)
  expect((await two.rescue()).count).toBe(1)
  await editSamples(target, 'b', (s) => s.pop())
  const all = await offer(db)
  expect(all.readableCount).toBe(0)
  await expect(all.rescue()).rejects.toThrow(/keine weiteren lesbaren/)
})

it('leaves intact archives strict, complete and without a mark', async () => {
  const { db } = await shelf()
  const { filename, count } = await exportArchive(db)
  expect(count).toBe(3)
  expect(filename).toMatch(/^Strom-\d{4}-/)
})

it.each<[string, (entry: Entry) => unknown]>([
  ['unknown field', (e) => Object.assign(e, { future: 1 })],
  ['unknown route', (e) => (e.route = 'later' as Entry['route'])],
  ['no date', (e) => (e.startedAt = NaN)],
  ['no state', (e) => Object.assign(e, { state: undefined })],
  ['over 24 hours', (e) => (e.state.frame = { ...e.state.frame, seconds: 86401 })],
])('makes no offer if the metadata cannot be trusted or a limit applies (%s)', async (_, edit) => {
  const { target, db } = await shelf()
  // Another ride with an isolated defect must not turn this into a partial success.
  await editSamples(target, 'c', (s) => s.pop())
  await editSamples(target, 'a', (s) => s.pop())
  await editEntry(target, 'a', edit)
  await refusal(exportArchive(db))
})

it('does not silently classify an operational failure by its German wording', async () => {
  const { db } = await shelf()
  vi.spyOn(db, 'load').mockRejectedValueOnce(new Error('Die Aufzeichnung ist unvollständig.'))
  await refusal(exportArchive(db))
})

it.each(['InvalidStateError', 'UnknownError', 'NotReadableError', 'AbortError'])(
  'treats a storage failure as temporary, before and after consent (%s)',
  async (kind) => {
    const { target, db } = await shelf()
    await editSamples(target, 'c', (s) => s.pop())
    const load = db.load.bind(db)
    const spy = vi.spyOn(db, 'load')
    const flaky = async (id: string) => {
      if (id === 'a') throw new DOMException('QA', kind)
      return load(id)
    }
    spy.mockImplementation(flaky)
    await refusal(exportArchive(db))
    spy.mockImplementation(load)
    const found = await offer(db)
    spy.mockImplementation(flaky)
    await refusal(found.rescue())
    spy.mockImplementation(load)
    expect((await found.rescue()).count).toBe(2)
  },
)

it('does not mistake an aborted read transaction for a damaged ride', async () => {
  const { db } = await shelf()
  const getAll = IDBObjectStore.prototype.getAll
  vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(function (
    this: IDBObjectStore,
    ...args
  ) {
    const request = getAll.apply(this, args)
    if (this.name === 'chunks') this.transaction.abort()
    return request
  })
  await refusal(exportArchive(db))
})

it('stops on cancellation while listing damage and while rescuing', async () => {
  const { target, db } = await shelf()
  await editSamples(target, 'c', (s) => s.pop())
  const load = db.load.bind(db)
  const cancelAt = (last: string) => {
    const controller = new AbortController()
    vi.spyOn(db, 'load').mockImplementation(async (id) => {
      const result = await load(id)
      if (id === last) controller.abort()
      return result
    })
    return controller.signal
  }
  // Also after the last ride, when the complete list of defects is already known.
  for (const last of ['b', 'a'])
    expect((await refusal(exportArchive(db, cancelAt(last)))).message).toMatch(/abgebrochen/)
  vi.restoreAllMocks()
  const { rescue } = await offer(db)
  for (const last of ['b', 'a'])
    expect((await refusal(rescue(cancelAt(last)))).message).toMatch(/abgebrochen/)
})

it('asks again if the damaged rides are no longer exactly the ones shown', async () => {
  const { target, db } = await shelf()
  const [, original] = await dump(target)
  await editSamples(target, 'b', (s) => s.pop())

  // One more damaged ride must not disappear silently.
  const more = await offer(db)
  await editSamples(target, 'a', (s) => s.pop())
  expect((await refusal(more.rescue())).message).toMatch(/geändert/)

  // A ride that is readable again must not be left out.
  const fewer = await offer(db)
  await raw(target, 'readwrite', (_, chunks) => [chunks.put((original as Chunk[])[0])])
  expect((await refusal(fewer.rescue())).message).toMatch(/geändert/)

  const deleted = await offer(db)
  await db.remove('b', 1)
  expect((await refusal(deleted.rescue())).message).toMatch(/geändert/)
  expect((await exportArchive(db)).count).toBe(2)
})

it('includes a ride saved after the offer and never writes to the journal', async () => {
  const { target, db } = await shelf()
  await editSamples(target, 'b', (s) => s.pop())
  const { rescue } = await offer(db)
  await save(db, 'd', 4)
  const { blob, count } = await rescue()
  expect(count).toBe(3)
  // Importing next to the damaged ride only recognizes the existing ones.
  expect(await previewArchive(db, blob)).toMatchObject({ newCount: 0, existingCount: 3 })
})

it('holds one series at a time while checking the remaining rides', async () => {
  const { target, db } = await shelf()
  await editSamples(target, 'c', (s) => s.pop())
  const load = vi.spyOn(db, 'load')
  const { rescue } = await offer(db)
  expect(load.mock.calls.map(([id]) => id)).toEqual(['c', 'b', 'a'])
  load.mockClear()
  await rescue()
  expect(load.mock.calls.map(([id]) => id)).toEqual(['c', 'b', 'a'])
})
