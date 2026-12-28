import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { RideEngine } from '../ride'
import { defaults } from '../training/profile'
import { exportArchive, previewArchive } from './archive'
import { completeSeconds, Journal, restoreEngine, type Session } from './journal'

const name = () => 'integrity-test-' + crypto.randomUUID()
const session = (id: string): Session => ({
  id,
  source: 'trainer',
  route: 'city',
  startM: 0,
  startedAt: Date.UTC(2026, 0, 2),
  pauses: [],
  calibrated: false,
  targetMinutes: 0,
})
function recording(seconds: number) {
  const engine = new RideEngine(defaults, () => 0)
  engine.advance(seconds, { powerW: 150, trainerSpeedKmh: 27.4 })
  return engine
}
/** The window between the engine's snap to a full second and the precision of the total. */
function nearlyFull(engine: RideEngine) {
  const elapsed = engine.snapshot().partial?.seconds ?? 0
  engine.advance(1 - 1.5e-12 - elapsed, { powerW: 160, trainerSpeedKmh: 0 })
  const { frame, samples, partial } = engine.snapshot()
  expect(partial!.seconds).toBeLessThan(1)
  expect(frame.seconds).toBe(samples.length + 1)
}

async function rewrite(blob: Blob, edit: (lines: string[]) => string[]) {
  const text = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
  const lines = edit(text.trimEnd().split('\n'))
  const packed = new Blob([lines.join('\n') + '\n']).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(packed).blob()
}

afterEach(() => {
  vi.restoreAllMocks()
})

it.each(['exception', 'abort after samples', 'abort after metadata'] as const)(
  'keeps the last checkpoint and accepts a retry after an interrupted append (%s)',
  async (mode) => {
    const target = name()
    const db = new Journal(target)
    const engine = recording(3.25)
    const first = await db.append(session('ride'), engine.snapshot(), 'open', 0)
    const before = await db.load('ride')
    engine.advance(2.5, { powerW: 210, trainerSpeedKmh: 31 })

    const method = mode === 'abort after samples' ? 'add' : 'put'
    const original = IDBObjectStore.prototype[method]
    const spy = vi.spyOn(IDBObjectStore.prototype, method).mockImplementationOnce(function (
      this: IDBObjectStore,
      value,
    ) {
      // The samples of this checkpoint are already queued when the metadata fails.
      if (mode === 'exception') throw new DOMException('QA', 'DataCloneError')
      const request = original.call(this, value)
      request.addEventListener('success', () => this.transaction.abort())
      return request
    })
    await expect(
      db.append(session('ride'), engine.snapshot(3), 'open', first.revision),
    ).rejects.toThrow()
    spy.mockRestore()

    const reloaded = new Journal(target)
    expect(await reloaded.load('ride')).toEqual(before)
    // The workout keeps riding and retries with everything since the last commit.
    engine.advance(1.5, { powerW: 90 })
    await db.append(session('ride'), engine.snapshot(3), 'saved', first.revision, engine.samples)
    const saved = await reloaded.load('ride')
    expect(saved.samples).toEqual(engine.samples)
    expect(saved.entry.state.partial).toEqual(engine.snapshot().partial)
  },
)

it('reports an abort during the revision check once, without an unhandled rejection', async () => {
  const db = new Journal(name())
  const unhandled = vi.fn()
  process.on('unhandledRejection', unhandled)
  try {
    const get = IDBObjectStore.prototype.get
    vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementationOnce(function (
      this: IDBObjectStore,
      key,
    ) {
      const request = get.call(this, key)
      this.transaction.abort()
      return request
    })
    await expect(db.append(session('ride'), recording(2).snapshot(), 'open', 0)).rejects.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(unhandled).not.toHaveBeenCalled()
    expect(await db.list()).toEqual([])
  } finally {
    process.off('unhandledRejection', unhandled)
  }
})

it('saves, resumes and archives a long ride whose last partial second rounds up', async () => {
  const db = new Journal(name())
  const engine = recording(20000)
  nearlyFull(engine)
  expect(completeSeconds(engine.snapshot())).toBe(20000)
  const open = await db.append(session('long'), engine.snapshot(), 'open', 0)
  const resumed = restoreEngine(await db.load('long'))
  expect(resumed.frame).toEqual(engine.frame)
  resumed.advance(2.5, { powerW: 140, trainerSpeedKmh: 25 })
  nearlyFull(resumed)
  const samples = resumed.samples
  await db.append(session('long'), resumed.snapshot(20000), 'saved', open.revision, samples)
  const saved = await db.load('long')
  expect(saved.samples).toEqual(samples)
  expect(saved.entry.sensorSummary).toBeDefined()

  const copy = new Journal(name())
  const { blob } = await exportArchive(db)
  expect(await (await previewArchive(copy, blob)).apply()).toEqual({ newCount: 1, existingCount: 0 })
  expect(await copy.load('long')).toEqual(saved)
})

it.each([1, 2])('applies a v%i archive once across tabs and repeated confirmation', async (version) => {
  const src = new Journal(name())
  const engine = new RideEngine(defaults, () => 0)
  engine.advance(258.5, { powerW: 150, ...(version === 2 && { trainerSpeedKmh: 27.4 }) })
  await src.append(session('ride'), engine.snapshot(), 'saved', 0, engine.samples)
  let { blob } = await exportArchive(src)
  if (version === 1)
    blob = await rewrite(blob, ([header, entry, ...blocks]) => [
      JSON.stringify({ ...JSON.parse(header), version }),
      entry,
      ...blocks.map((b) =>
        JSON.stringify(JSON.parse(b).filter((_: unknown, i: number) => i % 20 !== 11)),
      ),
    ])
  const target = name()
  const a = await previewArchive(new Journal(target), blob)
  const b = await previewArchive(new Journal(target), blob)
  const results = await Promise.all([a.apply(), a.apply(), b.apply()])
  expect(results.map((r) => r.newCount).sort()).toEqual([0, 0, 1])
  expect(await new Journal(target).load('ride')).toEqual(await src.load('ride'))
})

it('never mixes a running checkpoint with a competing import of the same ride', async () => {
  const src = new Journal(name())
  await src.append(session('ride'), recording(9).snapshot(), 'saved', 0)
  const { blob } = await exportArchive(src)
  for (const importFirst of [true, false]) {
    const target = name()
    const tab = new Journal(target)
    const plan = await previewArchive(new Journal(target), blob)
    await tab.ids() // Both connections are open before the race.
    const checkpoint = () => tab.append(session('ride'), recording(4.5).snapshot(), 'open', 0)
    const jobs = importFirst ? [plan.apply(), checkpoint()] : [checkpoint(), plan.apply()]
    await Promise.allSettled(jobs)
    const { entry, samples } = await new Journal(target).load('ride')
    // Either complete recording may win, but never samples of one with metadata of the other.
    expect(samples).toHaveLength(entry.status === 'saved' ? 9 : 4)
    expect(() => restoreEngine({ entry, samples })).not.toThrow()
  }
})

it('rejects a partial second outside of one second before reading its samples', async () => {
  const src = new Journal(name())
  await src.append(session('ride'), recording(2.5).snapshot(), 'saved', 0)
  const { blob } = await exportArchive(src)
  for (const seconds of [-1e9, 0, 1, 1.5, '0.5', null]) {
    const file = await rewrite(blob, ([header, entry, ...blocks]) => {
      const bad = JSON.parse(entry)
      bad.state.partial.seconds = seconds
      return [header, JSON.stringify(bad), ...blocks]
    })
    await expect(previewArchive(new Journal(name()), file)).rejects.toThrow()
  }
})
