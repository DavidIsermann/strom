import { afterEach, describe, expect, it, vi } from 'vitest'
import { featureReader, parseFeatures } from './features'

const payload = (measurements: number, controls: number) => {
  const view = new DataView(new ArrayBuffer(17), 3, 8)
  view.setUint32(0, measurements, true)
  view.setUint32(4, controls, true)
  return view
}

function reader(r: () => Promise<DataView> = async () => payload(0x4002, 0x2008)) {
  const controller = new AbortController()
  const readValue = vi.fn(r)
  const getCharacteristic = vi.fn(async () => ({ readValue }))
  const getPrimaryService = vi.fn(async () => ({ getCharacteristic }))
  const read = featureReader(
    { connected: true, getPrimaryService } as unknown as BluetoothRemoteGATTServer,
    controller.signal,
  )
  return { controller, read, readValue, getCharacteristic, getPrimaryService }
}

afterEach(() => vi.useRealTimers())
describe('FTMS Fitness Machine Feature', () => {
  it('distinguishes simulation from inclination and control from a measurement', () => {
    expect(parseFeatures(payload(0x4002, 0x2008))).toEqual({
      power: true,
      cadence: true,
      bikeSimulation: true,
      powerTarget: true,
    })
    expect(parseFeatures(payload(0x2008, 0x4002))).toEqual({
      power: false,
      cadence: false,
      bikeSimulation: false,
      powerTarget: false,
    })
    expect(parseFeatures(payload(0x4000, 0x2000))).toEqual({
      power: true,
      cadence: false,
      bikeSimulation: true,
      powerTarget: false,
    })
    for (const n of [0, 4, 7, 9, 16])
      expect(parseFeatures(new DataView(new ArrayBuffer(n)))).toBeUndefined()
  })
  it('reads only the feature characteristic, on demand and once per connection', async () => {
    const r = reader()
    expect(r.getPrimaryService).not.toHaveBeenCalled()
    const first = r.read()
    const second = r.read()
    expect(await first).toEqual(await second)
    expect(await r.read()).toEqual(await first)
    expect(r.getPrimaryService).toHaveBeenCalledWith(0x1826)
    expect(r.getCharacteristic.mock.calls).toEqual([[0x2acc]])
    expect(r.readValue).toHaveBeenCalledTimes(1)
    r.controller.abort()
    expect(await r.read()).toBeUndefined()
  })
  it('tolerates unsupported, denied, stale and silent lookups', async () => {
    vi.useFakeTimers()
    expect(
      await reader(async () => {
        throw new Error('not supported')
      }).read(),
    ).toBeUndefined()
    const waiting = reader(() => new Promise<DataView>(() => {}))
    const pending = waiting.read()
    await vi.advanceTimersByTimeAsync(2500)
    expect(await pending).toBeUndefined()
    const gone = reader()
    const lookup = gone.read()
    gone.controller.abort()
    expect(await lookup).toBeUndefined()
    expect(gone.getCharacteristic).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
