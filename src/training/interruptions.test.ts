import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SensorReading } from '../sensors'
import { RideEngine } from '../ride'
import { Journal, restoreEngine } from '../storage/journal'
import { circuits } from '../world/course'
import { defaults } from './profile'
import { run } from './runtime'
import { Workout } from './session'

const epoch = Date.UTC(2026, 0, 10, 8)
let wall = epoch

/** Monotonic and wall clock advance separately: macOS can stop the former during sleep. */
function rig(journal = new Journal('interrupt-' + crypto.randomUUID())) {
  let mono = 0
  const ride = new Workout(journal, defaults, () => mono)
  let send: (data: SensorReading) => void = () => {}
  let drop = () => {}
  const connect = () =>
    ride.pair('trainer', async (data, lost) => {
      send = data
      drop = lost
      return { name: 'Simulation', protocol: 'FTMS', disconnect: async () => {} }
    })
  const pass = (ms: number) => {
    mono += ms
    wall += ms
  }
  return {
    ride,
    journal,
    connect,
    pass,
    step: (ms: number) => {
      pass(ms)
      ride.tick()
    },
    sleep: (ms: number) => {
      wall += ms
    },
    watts: (powerW: number, rest: SensorReading = {}) => send({ powerW, ...rest }),
    drop: () => drop(),
  }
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

describe('computer sleep', () => {
  it('keeps real watts across a brief backward wall adjustment that is promptly undone', async () => {
    const { ride, connect, watts, step } = rig()
    await connect()
    watts(100)
    ride.start('trainer')
    step(500)
    wall -= 60_000
    watts(200)
    step(500)
    wall += 60_000
    step(1000)
    expect(ride.phase).toBe('riding')
    expect(ride.frame.seconds).toBeCloseTo(2)
    expect(ride.frame.workKj).toBeCloseTo(0.35)
    expect(ride.watts).toBe(200)
  })

  it('still recognizes a sleep gap after a clock reversal', async () => {
    const { ride, connect, watts, step, sleep } = rig()
    await connect()
    watts(140)
    ride.start('trainer')
    step(1000)
    wall -= 60_000
    step(500)
    sleep(8_000)
    step(40)
    expect(ride.phase).toBe('paused')
    expect(ride.frame.seconds).toBeCloseTo(1.5)
    expect(ride.watts).toBeUndefined()
  })

  it('pauses at the last measured moment when the monotonic clock stood still', async () => {
    const { ride, connect, watts, step, sleep } = rig()
    await connect()
    watts(200, { heartRateBpm: 130 })
    ride.start('trainer')
    step(1000)
    watts(200)
    step(1000)
    sleep(30 * 60_000)
    step(16)
    expect(ride.phase).toBe('paused')
    expect(ride.frame.seconds).toBe(2)
    expect(ride.watts).toBeUndefined()
    expect(ride.pulse).toBeUndefined()
    watts(150)
    expect(ride.phase).toBe('paused')
    ride.resume()
    step(1000)
    const { entry } = (await ride.finish())!
    expect(entry.state.frame.seconds).toBeCloseTo(3)
    expect(entry.state.frame.workKj).toBeCloseTo(0.55)
    expect(entry.pauses).toEqual([{ at: 2, duration: 1800.016 }])
  })
  it('does not credit a queued packet for the time asleep', async () => {
    const { ride, connect, watts, step, sleep, pass } = rig()
    await connect()
    watts(200)
    ride.start('trainer')
    step(1000)
    sleep(3600_000)
    pass(300)
    watts(320)
    expect(ride.phase).toBe('paused')
    expect(ride.frame.seconds).toBe(1)
  })
  it('never resumes a manual pause with a reading from before the sleep', async () => {
    const { ride, connect, watts, step, sleep } = rig()
    await connect()
    watts(200)
    ride.start('trainer')
    step(1000)
    ride.pause()
    sleep(3600_000)
    ride.resume()
    expect(ride.phase).toBe('waiting')
    step(3000)
    expect(ride.frame.seconds).toBe(1)
    watts(100)
    step(1000)
    expect(ride.frame.seconds).toBe(2)
    expect(ride.frame.workKj).toBeCloseTo(0.3)
  })
  it('never starts a new ride with a reading from before the sleep', async () => {
    const { ride, connect, watts, sleep } = rig()
    await connect()
    watts(200)
    sleep(3600_000)
    ride.start('trainer')
    expect(ride.phase).toBe('waiting')
  })
})

describe('a long hung tab', () => {
  it('credits only the lifetime of the last packet before a burst of queued packets', async () => {
    const { ride, connect, watts, step, pass } = rig()
    await connect()
    watts(100)
    ride.start('trainer')
    step(1000)
    pass(600_000)
    for (let i = 0; i < 600; i++) watts(900)
    expect(ride.phase).toBe('paused')
    expect(ride.frame.seconds).toBe(4.5)
    expect(ride.frame.workKj).toBeCloseTo(0.45)
    ride.resume()
    step(1000)
    expect(ride.currentActivity()!.entry.pauses).toEqual([{ at: 4.5, duration: 596.5 }])
    expect(ride.frame.seconds).toBe(5.5)
  })
  it('leaves a ride finished in another window untouched', async () => {
    const a = rig()
    await a.connect()
    a.watts(100)
    a.ride.start('trainer')
    a.step(1000)
    await a.ride.checkpoint()
    const id = a.ride.session!.session.id
    const b = rig(a.journal)
    b.ride.recover(await a.journal.load(id))
    await b.connect()
    b.watts(150)
    b.ride.resume()
    b.step(2000)
    const saved = await b.ride.finish()
    a.pass(900_000)
    a.watts(400)
    await a.ride.checkpoint()
    expect(await a.ride.finish()).toBeUndefined()
    expect(a.ride.phase).toBe('paused')
    await expect(a.ride.discard()).rejects.toThrow('zwischenzeitlich')
    expect(a.ride.phase).toBe('paused')
    expect(await a.journal.load(id)).toEqual(saved)
  })
})

describe('saving', () => {
  it('locks the ride while it is being discarded', async () => {
    const { ride, connect, watts, step, journal } = rig()
    await connect()
    watts(100)
    ride.start('trainer')
    step(2000)
    const first = ride.discard()
    ride.resume()
    const second = ride.discard()
    const finish = ride.finish()
    await Promise.all([first, second, finish])
    expect(ride.phase).toBe('ready')
    expect(ride.session).toBeNull()
    expect(ride.warning).toBe('')
    expect(await journal.list()).toEqual([])
  })
  it('keeps a paused ride when its recording could not be deleted', async () => {
    const { ride, connect, watts, step, journal } = rig()
    await connect()
    watts(100)
    ride.start('trainer')
    step(2000)
    vi.spyOn(journal, 'remove').mockRejectedValueOnce(new Error('closing'))
    await expect(ride.discard()).rejects.toThrow('closing')
    expect(ride.phase).toBe('paused')
    expect((await ride.finish())?.entry.state.frame.seconds).toBe(2)
  })
  it('retries a failed checkpoint while paused and then withdraws its warning', async () => {
    const { ride, connect, watts, step, journal } = rig()
    await connect()
    watts(100)
    ride.start('trainer')
    step(3000)
    vi.spyOn(journal, 'append').mockRejectedValueOnce(new Error('closing'))
    ride.pause()
    await vi.waitFor(() => expect(ride.warning).toContain('closing'))
    step(6000)
    await vi.waitFor(async () => expect((await journal.list())[0]?.state.frame.seconds).toBe(3))
    await vi.waitFor(() => expect(ride.warning).toBe(''))
    const append = vi.spyOn(journal, 'append').mockClear()
    step(60_000)
    expect(append).not.toHaveBeenCalled()
  })
})

describe('a two-hour ride with interruptions', () => {
  it.each([1, 2, 3])(
    'matches an independent account of time, work and distance (seed %i)',
    async (seed) => {
      const random = () => {
        seed = (seed * 48271) % 2147483647
        return seed / 2147483647
      }
      let r = rig()
      // Reference: a packet counts until the next one, for at most 4.5 s, and only while riding.
      let riding = false
      let watts = 0
      let left = 0
      let seconds = 0
      let joules = 0
      const model = new RideEngine(defaults, (d) => circuits[defaults.route].gradeAt(d))
      const pass = (ms: number) => {
        const credit = riding ? Math.min(ms, left) : 0
        seconds += credit / 1000
        joules += (watts * credit) / 1000
        model.advance(credit / 1000, { powerW: watts })
        left = Math.max(0, left - ms)
        if (!left) riding = false
        r.pass(ms)
      }
      const packet = () => {
        watts = random() < 0.05 ? 0 : Math.round(120 + 160 * random())
        left = 4500
        r.watts(watts)
      }
      const pedal = (packets: number) => {
        for (let i = 0; i < packets; i++) {
          const interval = Math.round(700 + 600 * random())
          for (let t = 0; t < 4; t++) {
            pass(interval / 4)
            r.ride.tick()
          }
          packet()
        }
      }
      const resume = () => {
        watts = 180
        left = 4500
        r.watts(watts)
        r.ride.resume()
        riding = true
      }
      await r.connect()
      watts = 180
      left = 4500
      r.watts(watts)
      r.ride.start('trainer')
      riding = true
      const events = [
        // Radio silence, sometimes shorter than the lifetime of a reading.
        () => {
          pass(Math.round(2000 + 9000 * random()))
          r.ride.tick()
        },
        async () => {
          pass(400)
          r.drop()
          riding = false
          left = 0
          pass(20_000)
          await r.connect()
        },
        () => {
          r.ride.pause()
          riding = false
          for (let i = 0; i < 30; i++) {
            pass(1000)
            packet()
            r.ride.tick()
          }
        },
        // A hung tab, then the queued packets at once.
        () => {
          pass(90_000)
          for (let i = 0; i < 90; i++) packet()
        },
        () => {
          r.sleep(600_000)
          r.ride.tick()
          riding = false
          left = 0
        },
        async () => {
          await Promise.all([r.ride.checkpoint(), r.ride.checkpoint(), r.ride.checkpoint()])
        },
        // The browser ends right after a checkpoint and the ride is recovered.
        async () => {
          await r.ride.checkpoint()
          const id = r.ride.session!.session.id
          riding = false
          left = 0
          const next = rig(r.journal)
          next.ride.recover(await r.journal.load(id))
          r = next
          pass(45_000)
          await r.connect()
        },
      ]
      for (let n = 0; seconds < 7200; n++) {
        pedal(100)
        await events[n % events.length]()
        expect(r.ride.running).toBe(riding)
        if (!riding) resume()
        expect(r.ride.frame.seconds).toBeCloseTo(seconds, 6)
      }
      pedal(1)
      const saved = (await r.ride.finish())!
      const { startedAt, pauses, state } = saved.entry
      expect(state.frame.seconds).toBeCloseTo(seconds, 6)
      expect(state.frame.workKj).toBeCloseTo(joules / 1000, 6)
      expect(state.frame.distanceM / model.frame.distanceM).toBeCloseTo(1, 4)
      const breaks = pauses.reduce((sum, { duration }) => sum + duration, 0)
      expect(Math.abs(startedAt + (seconds + breaks) * 1000 - wall)).toBeLessThan(pauses.length + 1)
      const loaded = await r.journal.load(saved.entry.id)
      expect(loaded).toEqual(saved)
      expect(loaded.samples).toHaveLength(Math.floor(seconds))
      expect(restoreEngine(loaded).frame).toEqual(state.frame)
      expect(
        loaded.samples.every((s) => s.heartRateBpm === undefined && s.cadenceRpm === undefined),
      ).toBe(true)
    },
  )
})

describe('wake lock', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  function screen() {
    const events = new Map<string, () => void>()
    const doc = {
      hidden: false,
      addEventListener: (k: string, f: () => void) => events.set(k, f),
      removeEventListener: () => {},
    }
    vi.stubGlobal('document', doc)
    vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => {})
    const held = new Set<object>()
    const gates: (() => void)[] = []
    const request = vi.fn(async () => {
      let released = () => {}
      const lock = {
        addEventListener: (_: string, f: () => void) => (released = f),
        release: () =>
          new Promise<void>((resolve) =>
            gates.push(() => {
              held.delete(lock)
              released()
              resolve()
            }),
          ),
      }
      held.add(lock)
      return lock
    })
    vi.stubGlobal('navigator', { wakeLock: { request } })
    function visible(value: boolean) {
      doc.hidden = !value
      events.get('visibilitychange')!()
    }
    return { held, gates, request, visible }
  }
  it('only asks for display frames while actually riding in a visible window', async () => {
    const { visible } = screen()
    const { ride, connect, watts, pass, drop } = rig()
    const queue = new Map<number, FrameRequestCallback>()
    let index = 0
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      queue.set(index, callback)
      return index++
    })
    vi.stubGlobal('cancelAnimationFrame', (n: number) => void queue.delete(n))
    const stop = run(ride)
    expect(queue.size).toBe(0)
    await connect()
    watts(0)
    ride.start('trainer')
    expect(queue.size).toBe(0)
    watts(158)
    expect(queue.size).toBe(1)
    visible(false)
    expect(queue.size).toBe(0)
    pass(800)
    vi.advanceTimersByTime(800)
    expect(ride.frame.seconds).toBeCloseTo(0.8)
    visible(true)
    visible(true)
    expect(queue.size).toBe(1)
    const [[handle, next]] = queue
    queue.delete(handle)
    pass(125)
    next(925)
    expect(ride.frame.seconds).toBeCloseTo(0.925)
    expect(queue.size).toBe(1)
    ride.pause()
    expect(queue.size).toBe(0)
    ride.resume()
    watts(152)
    expect(queue.size).toBe(1)
    drop()
    expect(queue.size).toBe(0)
    stop()
    expect(queue.size).toBe(0)
  })
  it('still expires stale watts in the hardware menu without a display loop', async () => {
    screen()
    const { ride, connect, watts, pass } = rig()
    const stop = run(ride)
    await connect()
    watts(155)
    pass(4000)
    vi.advanceTimersByTime(4000)
    expect(ride.signalsNow.powerW).toBe(155)
    const revision = ride.getRevision()
    pass(800)
    vi.advanceTimersByTime(800)
    expect(ride.getRevision()).toBeGreaterThan(revision)
    expect(ride.signalsNow.powerW).toBeUndefined()
    stop()
  })
  it('is held after a quick pause and resume during the request', async () => {
    const { held, gates } = screen()
    const { ride } = rig()
    const stop = run(ride)
    ride.start('demo')
    ride.pause()
    await Promise.resolve()
    await Promise.resolve()
    ride.start('demo')
    ride.resume()
    for (const open of gates.splice(0)) open()
    await vi.advanceTimersByTimeAsync(2000)
    expect(ride.running).toBe(true)
    expect(held.size).toBe(1)
    stop()
  })
  it('is renewed when the system withdraws it from a visible ride', async () => {
    const { held, gates, request } = screen()
    const { ride } = rig()
    const stop = run(ride)
    ride.start('demo')
    await vi.advanceTimersByTimeAsync(100)
    const [lock] = held as Set<{ release: () => Promise<void> }>
    void lock.release()
    gates.pop()!()
    await vi.advanceTimersByTimeAsync(5000)
    expect(held.size).toBe(1)
    expect(request).toHaveBeenCalledTimes(2)
    stop()
  })
  it('is requested again after a refusal while the ride is visible', async () => {
    const { held, gates, request } = screen()
    request.mockRejectedValueOnce(new Error('NotAllowedError'))
    const { ride } = rig()
    const stop = run(ride)
    ride.start('demo')
    await vi.advanceTimersByTimeAsync(2000)
    expect(held.size).toBe(1)
    stop()
    for (const open of gates) open()
    await vi.advanceTimersByTimeAsync(2000)
    expect(held.size).toBe(0)
  })
})
