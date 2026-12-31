import { afterEach, expect, it, vi } from 'vitest'
import type { SoundFrame } from '../ambience/mix'
import type { mapSound } from '../ambience/places'
import type { Workout } from '../training/session'
import { rideSound } from '../training/sound'
import { circuits } from '../world/course'

const levels: number[] = []
vi.mock('../ambience/recordings', () => ({ localSoundscape: async () => undefined }))
vi.mock('../ambience/mix', async (original) => ({
  ...(await original<typeof import('../ambience/mix')>()),
  createMix:
    (
      _: unknown,
      course: unknown,
      sounds: unknown,
      field: unknown,
      locate: ReturnType<typeof mapSound>,
    ) =>
    (frame: SoundFrame) => {
      levels.push(locate(frame.distance, frame.speedMps, frame.seconds).tram?.level ?? 0)
    },
}))

afterEach(() => vi.unstubAllGlobals())

it('remembers a muted approach across a pause, then forgets it on the next workout', async () => {
  class Output {
    state = 'running'
    currentTime = 0
    async close() {}
  }
  class Loader {
    onmessage?: (event: { data: object }) => void
    constructor() {
      queueMicrotask(() => this.onmessage?.({ data: {} }))
    }
    terminate() {}
  }
  vi.stubGlobal('AudioContext', Output)
  vi.stubGlobal('window', Object.assign(new EventTarget(), { AudioContext: Output }))
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }))
  vi.stubGlobal('Worker', Loader)
  let notify = () => {}
  const ride = {
    session: {},
    course: circuits.grafenberg,
    running: true,
    profile: { sound: false },
    frame: { speedMps: 8, powerW: 150, cadenceRpm: 80 },
    distance: 3399,
    worldSeconds: 0,
    subscribe(fn: () => void) {
      notify = fn
      return () => {}
    },
  }
  const stop = rideSound(ride as unknown as Workout)
  const ready = async () => {
    const before = levels.length
    notify()
    await new Promise((resolve) => setTimeout(resolve))
    expect(levels.length).toBeGreaterThan(before)
    return levels.at(-1)!
  }
  try {
    ride.distance = 3401
    ride.worldSeconds = 0.25
    notify()
    ride.distance = 3560
    ride.worldSeconds = 20.125
    ride.profile.sound = true
    expect(await ready()).toBeGreaterThan(0.5)
    ride.running = false
    notify()
    ride.worldSeconds += 6
    ride.running = true
    const resumed = await ready()
    expect(resumed).toBeGreaterThan(0)
    expect(resumed).toBeLessThan(0.3)
    ride.running = false
    notify()
    ride.session = {}
    ride.running = true
    expect(await ready()).toBe(0)
  } finally {
    stop()
  }
})
