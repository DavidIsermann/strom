import { expect, it, vi } from 'vitest'
import { toCsv } from '../../src/exports'
import { recordedPulseZone } from '../../src/training/analysis'
import { capture, verifyDownloads } from './download'
import { connect, crash, ftms, isolate, target, TestRide } from './rig'

isolate()

it('recovers the committed partial second after a crash and leaves the unsaved tail out', async () => {
  const ride = new TestRide({ route: 'north', ftp: 235, weightKg: 78 })
  ride.previewAt(2050)
  const { channel } = await connect(ride)
  ride.start('trainer')
  channel.send(...ftms(160, 30, 80, 130))
  ride.step(3000)
  channel.send(...ftms(160, 30, 80, 130))
  ride.step(2250)
  await ride.write
  const checkpoint = ride.frame
  channel.send(...ftms(350, 40, 110, 150))
  ride.step(2750)
  expect(ride.frame.seconds).toBe(8)

  // Simulate process loss without calling pause/dispose, which would save again.
  crash()
  const next = new TestRide({ pulseTarget: { min: 130, max: 150 } })
  next.step(12000)
  const [open] = await next.journal.list()
  expect(open.status).toBe('open')
  expect(open.state.partial?.seconds).toBe(0.25)
  next.recover(await next.journal.load(open.id))
  expect(next.frame).toEqual(checkpoint)
  expect(next.profile).toMatchObject({ route: 'north', ftp: 235, weightKg: 78 })
  expect(next.distance).toBe(2050 + checkpoint.distanceM)
  expect(next.phase).toBe('paused')
  expect(next.watts).toBeUndefined()
  expect(next.pulse).toBeUndefined()
  const paired = await connect(next)
  next.resume()
  expect(next.phase).toBe('waiting')
  paired.channel.send(...ftms(200, 32, 90, 150))
  next.step(1250)
  const saved = (await next.finish())!
  expect(saved.entry.id).toBe(open.id)
  expect(saved.entry.pauses).toEqual([{ at: 5.25, duration: 14.75 }])
  expect(saved.entry.state.frame.workKj).toBeCloseTo(1.09)
  expect(saved.entry.state.frame.maxPowerW).toBe(200)
  expect(saved.samples).toHaveLength(6)
  expect(saved.samples[5]).toMatchObject({ powerW: 190, cadenceRpm: 87.5, heartRateBpm: 145 })
  expect(recordedPulseZone(saved.entry)).toEqual({ target, measuredSeconds: 6.5, inZoneSeconds: 5.25 })
  expect(await next.journal.load(open.id)).toEqual(saved)
  await verifyDownloads(saved)
})

it('rolls back a real chunk transaction, exports the in-memory backup on quota failure and retries', async () => {
  const ride = new TestRide()
  const { channel } = await connect(ride)
  ride.start('trainer')
  for (let i = 0; i < 5; i++) {
    channel.send(...ftms(130, 29))
    ride.step(1000)
  }
  await ride.write
  const [open] = await ride.journal.list()
  expect(open.revision).toBe(1)

  // Abort after the chunk write succeeded, before the encompassing transaction commits.
  const add = IDBObjectStore.prototype.add
  vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementationOnce(function (
    this: IDBObjectStore,
    value,
  ) {
    const request = add.call(this, value)
    request.addEventListener('success', () => this.transaction.abort())
    return request
  })
  for (let i = 0; i < 5; i++) {
    channel.send(...ftms(180, 34))
    ride.step(1000)
  }
  await ride.write
  expect(ride.warning).toContain('Zwischenspeichern')
  expect(ride.running).toBe(true)
  expect(ride.frame.seconds).toBe(10)
  const db = new TestRide().journal
  const durable = await db.load(open.id)
  expect(durable.entry).toEqual(open)
  expect(durable.samples).toHaveLength(5)

  ride.step(1250)
  const failure = new DOMException('QA quota', 'QuotaExceededError')
  vi.spyOn(ride.journal, 'append').mockRejectedValueOnce(failure).mockRejectedValueOnce(failure)
  ride.pause()
  await ride.write
  expect(await ride.finish()).toBeUndefined()
  expect(ride.warning).toContain('QA quota')
  expect(ride.phase).toBe('paused')
  expect(await db.load(open.id)).toEqual(durable)
  const backup = await capture(ride.currentActivity()!, 'csv')
  expect(backup.text).toContain(',11.25,11.25,0.25,180,,,')
  const saved = (await ride.finish())!
  expect(saved.entry).toMatchObject({ status: 'saved', revision: 2 })
  expect(saved.samples).toHaveLength(11)
  expect(saved.entry.state.frame.workKj).toBeCloseTo(1.775)
  expect(await db.load(open.id)).toEqual(saved)
  expect(toCsv(saved)).toBe(backup.text)
  await verifyDownloads(saved)
})

function gate() {
  let open!: () => void
  const passed = new Promise<void>((resolve) => (open = resolve))
  return { open, passed }
}

it('keeps every drink with its own checkpoint while the journal confirms late', async () => {
  const ride = new TestRide()
  const db = new TestRide().journal
  const append = ride.journal.append.bind(ride.journal)
  // Hold the next write before its transaction, and its reply after the commit.
  function hold() {
    const begun = gate()
    const write = gate()
    const committed = gate()
    const reply = gate()
    vi.spyOn(ride.journal, 'append').mockImplementationOnce(async (...args) => {
      begun.open()
      await write.passed
      const entry = await append(...args)
      committed.open()
      await reply.passed
      return entry
    })
    return { begun: begun.passed, write, committed: committed.passed, reply }
  }

  const first = hold()
  ride.start('demo')
  const id = ride.session!.session.id
  ride.step(4000)
  expect(ride.drinkNow()).toBe(true)
  ride.step(1000)
  await first.begun
  ride.step(7000)
  expect(ride.drinkNow()).toBe(true)
  first.write.open()
  await first.committed
  // The second drink is later than this checkpoint and must not slip into it.
  const early = await db.load(id)
  expect(early.entry).toMatchObject({ revision: 1, bottleMovesMs: [4000] })
  expect(early.entry.state.frame.seconds).toBe(5)
  expect(ride.session!.revision).toBe(0)
  expect(ride.session!.session.bottleMovesMs).toEqual([4000, 12000])

  ride.step(1000)
  first.reply.open()
  await ride.write
  const both = await db.load(id)
  expect(both.entry).toMatchObject({ revision: 2, bottleMovesMs: [4000, 12000] })
  expect(both.entry.state.frame.seconds).toBe(13)

  // Lose the application after a commit whose reply never arrived.
  const second = hold()
  ride.step(4000)
  second.write.open()
  await second.committed
  ride.step(3000)
  expect(ride.drinkNow()).toBe(true)
  expect(ride.session!.revision).toBe(2)
  crash()
  const next = new TestRide()
  next.step(30000)
  next.recover(await next.journal.load(id))
  expect(next.session!.revision).toBe(3)
  expect(next.frame.seconds).toBe(17)
  expect(next.session!.session.bottleMovesMs).toEqual([4000, 12000])
  expect(next.motion.drinkPhase).toBeCloseTo(5 / 6.6)
  next.resume()
  next.step(2000)
  expect(next.drinkNow()).toBe(false)
  next.step(1000)
  expect(next.drinkNow()).toBe(true)
  const saved = (await next.finish())!
  expect(saved.entry).toMatchObject({ revision: 4, bottleMovesMs: [4000, 12000, 20000] })
  expect(saved.samples).toHaveLength(20)
  expect(await db.load(id)).toEqual(saved)
  await verifyDownloads(saved)
})

it('keeps demo, trainer and discarded rides independent in one journal', async () => {
  const ride = new TestRide()
  const { channel } = await connect(ride)
  ride.start('demo')
  ride.setDemoPower(120)
  for (let i = 0; i < 7; i++) {
    channel.send(...ftms(290, 37, 100, 145))
    ride.step(1000)
    await ride.write
  }
  const demo = (await ride.finish())!
  expect(demo.samples.every((s) => s.powerW === 120 && s.heartRateBpm === undefined)).toBe(true)
  expect(recordedPulseZone(demo.entry)).toBeUndefined()

  ride.step(8000)
  ride.start('trainer')
  expect(ride.phase).toBe('waiting')
  channel.send(...ftms(150, 25, undefined, 132))
  ride.setDemoPower(400)
  ride.step(3000)
  const trainer = (await ride.finish())!
  expect(
    trainer.samples.every(
      (s) => s.powerW === 150 && s.cadenceRpm === undefined && s.heartRateBpm === 132,
    ),
  ).toBe(true)
  expect(recordedPulseZone(trainer.entry)).toEqual({ target, measuredSeconds: 3, inZoneSeconds: 3 })
  expect(trainer.entry.id).not.toBe(demo.entry.id)

  ride.start('demo')
  ride.step(5500)
  await ride.write
  const discarded = ride.session!.session.id
  expect(await ride.journal.list()).toHaveLength(3)
  await ride.discard()
  await expect(ride.journal.load(discarded)).rejects.toThrow('nicht gefunden')
  const entries = await ride.journal.list()
  expect(entries.map((entry) => entry.source)).toEqual(['trainer', 'demo'])
  expect(await ride.journal.load(trainer.entry.id)).toEqual(trainer)
  expect(await ride.journal.load(demo.entry.id)).toEqual(demo)
  await verifyDownloads(trainer)
  await verifyDownloads(demo)
})
