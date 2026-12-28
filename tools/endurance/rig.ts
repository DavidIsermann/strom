import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, vi } from 'vitest'
import { Journal } from '../../src/storage/journal'
import { defaults, type Profile } from '../../src/training/profile'
import { Workout, type Device } from '../../src/training/session'

export const target = { min: 125, max: 145 }

export function isolate() {
  beforeEach(() => {
    // Let fake-indexeddb run its transactions on the real Node setImmediate queue.
    vi.useFakeTimers({
      now: Date.parse('2026-06-17T23:48:00.000Z'),
      toFake: ['Date', 'performance', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
    })
    let id = 0
    vi.spyOn(crypto, 'randomUUID').mockImplementation(
      () => `00000000-0000-4000-8000-${String(++id).padStart(12, '0')}`,
    )
    // A tab reload preserves the saved starting point as well as the journal.
    // Use a fresh, writable browser store for each ride even on Node without Web Storage.
    const preferences = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => preferences.get(key) ?? null,
      setItem: (key: string, value: string) => preferences.set(key, String(value)),
      removeItem: (key: string) => preferences.delete(key),
    })
    vi.stubGlobal('indexedDB', new IDBFactory())
    vi.stubGlobal('navigator', {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
}

// A crashed tab loses its timers. Vitest resets the fake clock along with
// them, so preserve the wall time shared by IndexedDB and the next tab.
export function crash() {
  const wallTime = Date.now()
  vi.clearAllTimers()
  vi.setSystemTime(wallTime)
}

// Observe the automatic saves without inserting extra checkpoints. A simulation
// that never yields would queue thousands of writes of the final ride state.
export class TestRide extends Workout {
  write?: ReturnType<Workout['checkpoint']>

  constructor(profile: Partial<Profile> = {}) {
    super(new Journal('endurance'), { ...defaults, pulseTarget: target, ...profile })
  }

  override checkpoint() {
    this.write = super.checkpoint()
    return this.write
  }

  step(ms: number) {
    vi.advanceTimersByTime(ms)
    this.tick()
  }
}

class Channel extends EventTarget {
  value?: DataView
  async startNotifications() {
    return this
  }
  send(...bytes: number[]) {
    this.value = new DataView(Uint8Array.from(bytes).buffer)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}

// Only replace Web Bluetooth transport. Workout.pair, subscriptions, both
// measurement parsers, field expiry and the disconnect path are production code.
export async function connect(ride: Workout, kind: Device = 'trainer', name = 'Indoor QA') {
  const [service, characteristic] = kind === 'trainer' ? [0x1826, 0x2ad2] : [0x180d, 0x2a37]
  const channel = new Channel()
  const device = Object.assign(new EventTarget(), { name })
  const gatt = {
    connected: false,
    async connect() {
      this.connected = true
    },
    disconnect() {
      this.connected = false
      device.dispatchEvent(new Event('gattserverdisconnected'))
    },
    async getPrimaryService(id: number) {
      if (id !== service) throw new DOMException('No service', 'NotFoundError')
      return {
        async getCharacteristic(key: number) {
          if (key !== characteristic) throw new DOMException('No characteristic', 'NotFoundError')
          return channel
        },
      }
    },
  }
  const requestDevice = async () => Object.assign(device, { gatt })
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
  if (!(await ride.pair(kind))) throw new Error(ride.errors[kind])
  return { channel, drop: () => gatt.disconnect() }
}

const le = (n: number) => [n & 255, (n >> 8) & 255]

export function ftms(power: number, speed: number, cadence?: number, pulse?: number) {
  const rpm = cadence === undefined ? [] : le(2 * cadence)
  const bpm = pulse === undefined ? [] : [pulse]
  return [
    ...le(0x40 | (rpm.length ? 0x04 : 0) | (bpm.length ? 0x200 : 0)),
    ...le(Math.round(100 * speed)),
    ...rpm,
    ...le(power),
    ...bpm,
  ]
}

// VANRYSEL-HT style 0x0040 with ten opaque bytes. None are sensor channels.
export function d100(power: number, speed: number) {
  return [...ftms(power, speed), 172, 0, 0, 0, 0, 0, 28, 0, 232, 3]
}
