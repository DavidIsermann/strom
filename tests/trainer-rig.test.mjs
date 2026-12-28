import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectHeartRate, connectTrainer } from '../src/sensors'
import { testRig } from '../tools/rides/trainer.mjs'

// Use the real BLE client on the same peripherals that the long browser runs see.
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('localStorage', { setItem() {} })
  vi.stubGlobal('navigator', { userActivation: { isActive: true } })
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('WebGL2RenderingContext', class {})
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('can lose each radio independently without a second picker or an invented cadence', async () => {
  testRig({ profile: {}, watts: 177, pulse: false, band: true })
  const trainerData = vi.fn(),
    bandData = vi.fn()
  const lostTrainer = vi.fn(),
    lostBand = vi.fn()
  const trainer = await connectTrainer(trainerData, lostTrainer)
  const band = await connectHeartRate(bandData, lostBand)
  await vi.advanceTimersByTimeAsync(2000)
  expect(trainerData).toHaveBeenCalledTimes(8)
  expect(bandData).toHaveBeenCalledTimes(2)
  expect(trainerData.mock.calls[0][0]).toStrictEqual({
    powerW: expect.any(Number),
    speedKmh: expect.any(Number),
  })
  expect(bandData.mock.calls[0][0]).toStrictEqual({ heartRateBpm: expect.any(Number) })
  window.dispatchEvent(new Event('simulate-disconnect'))
  await vi.advanceTimersByTimeAsync(1000)
  expect(lostTrainer).toHaveBeenCalledOnce()
  expect(trainerData).toHaveBeenCalledTimes(8)
  expect(bandData).toHaveBeenCalledTimes(3)
  navigator.userActivation.isActive = false
  const resumedTrainer = await trainer.reconnect(trainerData, lostTrainer)
  await vi.advanceTimersByTimeAsync(250)
  expect(trainerData).toHaveBeenLastCalledWith({ powerW: 0, speedKmh: 0 })
  window.dispatchEvent(new Event('simulate-pedalling'))
  window.dispatchEvent(new Event('simulate-band-disconnect'))
  await vi.advanceTimersByTimeAsync(3000)
  expect(lostBand).toHaveBeenCalledOnce()
  expect(bandData).toHaveBeenCalledTimes(3)
  expect(trainerData).toHaveBeenCalledTimes(21)
  expect(trainerData.mock.calls.at(-1)[0].powerW).toBeGreaterThan(0)
  const resumedBand = await band.reconnect(bandData, lostBand)
  await vi.advanceTimersByTimeAsync(1000)
  expect(bandData).toHaveBeenCalledTimes(4)
  expect(window.stromTest).toMatchObject({
    choices: 1,
    connections: 2,
    dropouts: 1,
    packets: 25,
    band: { choices: 1, connections: 2, dropouts: 1, packets: 4 },
  })
  await resumedBand.disconnect()
  await resumedTrainer.disconnect()
  expect(vi.getTimerCount()).toBe(0)
})

it('still supports a single FTMS device with cadence and pulse', async () => {
  testRig({ profile: {}, watts: 177, pulse: true })
  const data = vi.fn()
  const trainer = await connectTrainer(data, vi.fn())
  await vi.advanceTimersByTimeAsync(250)
  expect(data.mock.calls[0][0]).toStrictEqual({
    cadenceRpm: expect.any(Number),
    heartRateBpm: expect.any(Number),
    powerW: expect.any(Number),
    speedKmh: expect.any(Number),
  })
  expect(window.stromTest.band).toBeUndefined()
  await trainer.disconnect()
})
