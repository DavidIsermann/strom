import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Telemetry } from '../training/telemetry'
import { connectCadence, connectHeartRate, connectTrainer } from './index'

class Characteristic extends EventTarget {
  value?: DataView
  startNotifications = vi.fn(async () => this)
  writeValueWithResponse = vi.fn()

  notify(...bytes: number[]) {
    this.value = new DataView(Uint8Array.from(bytes).buffer)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}

function radio(name = 'VANRYSEL-HT', services = [0x1826, 0x1818]) {
  const bike = new Characteristic()
  const properties = Object.assign(new Characteristic(), {
    readValue: vi.fn(
      async (): Promise<DataView> => new DataView(Uint8Array.from([0, 64, 0, 0, 0, 32, 0, 0]).buffer),
    ),
  })
  const power = new Characteristic()
  const heart = new Characteristic()
  const csc = new Characteristic()
  const control = new Characteristic()
  const lookup = vi.fn(async (service: number, id: number) => {
    if (service === 0x1826 && id === 0x2ad2) return bike
    if (service === 0x1826 && id === 0x2acc) return properties
    if (service === 0x1826 && id === 0x2ad9) return control
    if (service === 0x1818 && id === 0x2a63) return power
    if (service === 0x180d && id === 0x2a37) return heart
    if (service === 0x1816 && id === 0x2a5b) return csc
    throw new DOMException('Missing characteristic', 'NotFoundError')
  })
  const device = Object.assign(new EventTarget(), { name })
  function drop() {
    gatt.connected = false
    device.dispatchEvent(new Event('gattserverdisconnected'))
  }
  const gatt = {
    connected: false,
    connect: vi.fn(async () => {
      gatt.connected = true
    }),
    disconnect: vi.fn(drop),
    getPrimaryService: vi.fn(async (id: number) => {
      if (!services.includes(id)) throw new DOMException('Missing service', 'NotFoundError')
      return { getCharacteristic: (key: number) => lookup(id, key) }
    }),
  }
  const requestDevice = vi.fn(async () => Object.assign(device, { gatt }))
  vi.stubGlobal('navigator', { bluetooth: { requestDevice } })
  return { requestDevice, gatt, drop, lookup, bike, power, heart, csc, control, properties }
}

// Chrome without WebBluetoothCancelConnect ignores disconnect() while connect() is pending.
function stallConnect(gatt: ReturnType<typeof radio>['gatt']) {
  let finish!: () => void
  gatt.disconnect.mockImplementationOnce(() => {})
  gatt.connect.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = () => {
          gatt.connected = true
          resolve()
        }
      }),
  )
  return () => finish()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('isSecureContext', true)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('device selection', () => {
  it('opens the filtered chooser synchronously and never requests control', async () => {
    const { requestDevice, lookup, bike, control } = radio()
    const data = vi.fn()
    const pending = connectTrainer(data, vi.fn())
    expect(requestDevice).toHaveBeenCalledWith({
      filters: [{ services: [0x1826] }, { services: [0x1818] }, { namePrefix: 'VANRYSEL' }],
      optionalServices: [0x1826, 0x1818],
    })
    const trainer = await pending
    expect(trainer).toMatchObject({ name: 'VANRYSEL-HT', protocol: 'FTMS' })
    expect(trainer.setGrade).toBeUndefined()
    expect(trainer.releaseControl).toBeUndefined()
    expect(data).not.toHaveBeenCalled()
    bike.notify(0x44, 0, 0xc4, 9, 180, 0, 210, 0)
    bike.notify(0x44, 0, 0xc4, 9)
    bike.notify(0, 0, 0xe8, 3)
    expect(data.mock.calls).toStrictEqual([
      [{ speedKmh: 25, cadenceRpm: 90, powerW: 210 }],
      [{ speedKmh: 10 }],
    ])
    await trainer.disconnect()
    expect(lookup.mock.calls).toStrictEqual([[0x1826, 0x2ad2]])
    expect(control.writeValueWithResponse).not.toHaveBeenCalled()
  })

  it('keeps a dedicated heart rate sensor independent of the trainer', async () => {
    const trainerRadio = radio()
    const trainerData = vi.fn()
    const trainer = await connectTrainer(trainerData, vi.fn())
    const { requestDevice, heart } = radio('', [0x180d])
    const pulseData = vi.fn()
    const sensor = await connectHeartRate(pulseData, vi.fn())
    expect(requestDevice).toHaveBeenCalledWith({ filters: [{ services: [0x180d] }] })
    expect(sensor).toMatchObject({ name: 'Pulssensor', protocol: 'HRS' })
    heart.notify(0x04, 100)
    heart.notify(0x06, 135)
    await sensor.disconnect()
    heart.notify(0, 140)
    trainerRadio.bike.notify(0x41, 0, 100, 0)
    expect(pulseData.mock.calls).toStrictEqual([[{ heartRateBpm: 135 }]])
    expect(trainerData.mock.calls).toStrictEqual([[{ powerW: 100 }]])
    await trainer.disconnect()
  })

  it('offers an unfiltered chooser in the same click while limiting GATT access to fitness services', async () => {
    const { requestDevice } = radio()
    const pending = connectTrainer(vi.fn(), vi.fn(), 'all')
    expect(requestDevice).toHaveBeenCalledWith({
      acceptAllDevices: true,
      optionalServices: [0x1826, 0x1818],
    })
    await (await pending).disconnect()
    const heart = radio('Pulse', [0x180d])
    const selected = connectHeartRate(vi.fn(), vi.fn(), 'all')
    expect(heart.requestDevice).toHaveBeenCalledWith({
      acceptAllDevices: true,
      optionalServices: [0x180d],
    })
    await (await selected).disconnect()
  })

  it('explains insecure contexts, missing support, cancellation and permission errors', async () => {
    const attempt = () => connectTrainer(vi.fn(), vi.fn())
    vi.stubGlobal('navigator', {})
    await expect(attempt()).rejects.toThrow('Chrome')
    const { requestDevice, gatt } = radio()
    vi.stubGlobal('isSecureContext', false)
    await expect(attempt()).rejects.toThrow('localhost')
    expect(requestDevice).not.toHaveBeenCalled()
    vi.stubGlobal('isSecureContext', true)
    requestDevice.mockRejectedValueOnce(new DOMException('Cancelled', 'NotFoundError'))
    await expect(attempt()).rejects.toThrow('ausgewählt')
    requestDevice.mockRejectedValueOnce(new DOMException('Blocked', 'SecurityError'))
    await expect(attempt()).rejects.toThrow('Berechtigung')
    expect(gatt.connect).not.toHaveBeenCalled()
  })
})

describe('optional cadence sensor', () => {
  it('immediately requests only CSC and listens only to CSC Measurement on a multi-service device', async () => {
    const { requestDevice, lookup, csc, bike, heart } = radio('', [0x1816, 0x1826, 0x180d, 0x1818])
    const data = vi.fn()
    const pending = connectCadence(data, vi.fn())
    expect(requestDevice).toHaveBeenCalledWith({ filters: [{ services: [0x1816] }] })
    const sensor = await pending
    expect(sensor).toMatchObject({ name: 'Trittfrequenzsensor', protocol: 'CSC' })
    expect(sensor.setGrade).toBeUndefined()
    expect(sensor.releaseControl).toBeUndefined()
    csc.notify(1, 0, 0, 0, 0, 0, 0)
    csc.notify(2, 1, 0, 0, 0)
    csc.notify(3, 5, 0, 0, 0, 0, 4, 4, 0, 0, 8)
    bike.notify(0x41, 0, 200, 0)
    heart.notify(0, 140)
    await vi.advanceTimersByTimeAsync(65_000)
    csc.notify(2, 5, 0, 0, 12)
    expect(data.mock.calls).toStrictEqual([[{ cadenceRpm: 90 }]])
    expect(lookup.mock.calls).toStrictEqual([[0x1816, 0x2a5b]])
    expect(csc.startNotifications).toHaveBeenCalledOnce()
    expect(csc.writeValueWithResponse).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    await sensor.disconnect()
  })

  it('keeps the unfiltered picker restricted to CSC and explains a failed subscription', async () => {
    const { csc, requestDevice, gatt } = radio('Kurbel', [0x1816])
    csc.startNotifications.mockRejectedValueOnce(new DOMException('Denied', 'NotSupportedError'))
    const lost = vi.fn()
    const pending = connectCadence(vi.fn(), lost, 'all')
    expect(requestDevice).toHaveBeenCalledWith({ acceptAllDevices: true, optionalServices: [0x1816] })
    await expect(pending).rejects.toThrow(/Trittfrequenzsensor.*CSC/)
    expect(gatt.connected).toBe(false)
    expect(lost).not.toHaveBeenCalled()
    const retry = await connectCadence(vi.fn(), lost)
    expect(retry.name).toBe('Kurbel')
    await retry.disconnect()
    expect(lost).toHaveBeenCalledOnce()
  })

  it('leaves trainer and pulse data live across a CSC drop, reconnect and manual disconnect', async () => {
    const trainerRadio = radio()
    const watts = vi.fn()
    const trainer = await connectTrainer(watts, vi.fn())
    await expect(connectCadence(vi.fn(), vi.fn())).rejects.toThrow('bereits verbunden')
    const { heart } = radio('Puls', [0x180d])
    const pulse = vi.fn()
    const belt = await connectHeartRate(pulse, vi.fn())
    const { csc, drop } = radio('Kurbel', [0x1816])
    const cadence = vi.fn()
    const lost = vi.fn()
    const first = await connectCadence(cadence, lost)
    csc.notify(2, 1, 0, 0, 0)
    csc.notify(2, 2, 0, 0, 4)
    drop()
    await first.disconnect()
    expect(lost).toHaveBeenCalledOnce()
    const second = await connectCadence(cadence, lost)
    csc.notify(2, 3, 0, 0, 8)
    csc.notify(2, 5, 0, 0, 12)
    trainerRadio.bike.notify(0x40, 0, 0xc4, 9, 200, 0)
    heart.notify(0, 135)
    expect(watts.mock.calls).toStrictEqual([[{ powerW: 200, speedKmh: 25 }]])
    expect(pulse.mock.calls).toStrictEqual([[{ heartRateBpm: 135 }]])
    await trainer.disconnect()
    await belt.disconnect()
    for (let second = 0; second < 3; second++) {
      await vi.advanceTimersByTimeAsync(1000)
      csc.notify(2, 5, 0, 0, 12)
    }
    expect(lost).toHaveBeenCalledOnce()
    await second.disconnect()
    await second.disconnect()
    csc.notify(2, 5, 0, 0, 12)
    expect(lost).toHaveBeenCalledTimes(2)
    expect(cadence.mock.calls).toStrictEqual([
      [{ cadenceRpm: 60 }],
      [{ cadenceRpm: 120 }],
      [{ cadenceRpm: 0 }],
    ])
  })
})

describe('trainer fallback', () => {
  it('keeps watts streaming while a manual feature query overlaps the delayed CPS probe', async () => {
    const { properties, bike, power, control, lookup } = radio()
    const live = vi.fn()
    const connection = await connectTrainer(live, vi.fn())
    expect(properties.readValue).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3750)
    properties.readValue.mockImplementationOnce(
      () =>
        new Promise<DataView>((resolve) => {
          setTimeout(
            () => resolve(new DataView(Uint8Array.from([0, 64, 0, 0, 0, 32, 0, 0]).buffer)),
            520,
          )
        }),
    )
    const features = connection.readFeatures!()
    await vi.advanceTimersByTimeAsync(300)
    bike.notify(0x40, 0, 203, 0, 3, 0)
    expect(live).toHaveBeenLastCalledWith({ speedKmh: 2.03, powerW: 3 })
    expect(power.startNotifications).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(250)
    expect(await features).toMatchObject({ cadence: false, power: true, bikeSimulation: true })
    expect(power.startNotifications).toHaveBeenCalledOnce()
    expect(lookup).not.toHaveBeenCalledWith(0x1826, 0x2ad9)
    expect(control.writeValueWithResponse).not.toHaveBeenCalled()
    await connection.disconnect()
    expect(await connection.readFeatures!()).toBeUndefined()
  })
  it('still probes CPS when the feature service is absent, and never needs features for CPS', async () => {
    const { properties, power } = radio()
    properties.readValue.mockRejectedValueOnce(new Error('unsupported'))
    const connection = await connectTrainer(vi.fn(), vi.fn())
    expect(await connection.readFeatures!()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(4100)
    expect(power.startNotifications).toHaveBeenCalledOnce()
    await connection.disconnect()
    radio('Power meter', [0x1818])
    const cps = await connectTrainer(vi.fn(), vi.fn())
    expect(cps.readFeatures).toBeUndefined()
    await cps.disconnect()
  })
  it('keeps FTMS speed when a VANRYSEL trainer appends ten vendor bytes', async () => {
    const { bike, power } = radio('VANRYSEL-HT-Test')
    const data = vi.fn()
    const trainer = await connectTrainer(data, vi.fn())
    bike.notify(0x40, 0, 200, 0, 3, 0, 172, 0, 0, 0, 0, 0, 28, 0, 232, 3)
    await vi.advanceTimersByTimeAsync(5000)
    expect(data.mock.calls).toStrictEqual([[{ speedKmh: 2, powerW: 3 }]])
    // Missing cadence still justifies probing CPS. Its power may not replace fresh FTMS data.
    expect(power.startNotifications).toHaveBeenCalledOnce()
    bike.notify(0x40, 0, 100, 0, 1, 0, 80, 0, 0, 0, 0, 0, 28, 0, 232, 3)
    power.notify(0x01, 0, 68, 0, 0)
    expect(data.mock.calls.at(-1)).toStrictEqual([{ speedKmh: 1, powerW: 1 }])
    await trainer.disconnect()
  })
  it('uses CPS when FTMS is absent and starts each session with fresh crank counters', async () => {
    const { power } = radio('Power meter', [0x1818])
    const data = vi.fn()
    const first = await connectTrainer(data, vi.fn())
    expect(first.protocol).toBe('CPS')
    power.notify(0, 0, 100, 0)
    power.notify(0x20, 0, 105, 0, 1, 0, 0, 0)
    power.notify(0x20, 0, 110, 0, 2, 0, 0, 4)
    await first.disconnect()
    const second = await connectTrainer(data, vi.fn())
    power.notify(0x20, 0, 115, 0, 3, 0, 0, 8)
    expect(data.mock.calls).toStrictEqual([
      [{ powerW: 100 }],
      [{ powerW: 105 }],
      [{ powerW: 110, cadenceRpm: 60 }],
      [{ powerW: 115 }],
    ])
    await second.disconnect()
  })

  it('falls back after rejected FTMS notifications without leaving old listeners', async () => {
    const { bike, power } = radio()
    bike.startNotifications.mockRejectedValueOnce(new DOMException('Denied', 'NotSupportedError'))
    const data = vi.fn()
    const connection = await connectTrainer(data, vi.fn())
    expect(connection.protocol).toBe('CPS')
    bike.notify(0x41, 0, 200, 0)
    power.notify(0, 0, 240, 0)
    expect(data.mock.calls).toStrictEqual([[{ powerW: 240 }]])
    await connection.disconnect()
  })

  it('only supplements missing fields, yielding immediately when primary data return', async () => {
    const { bike, power } = radio()
    const data = vi.fn()
    const trainer = await connectTrainer(data, vi.fn())
    await vi.advanceTimersByTimeAsync(3000)
    bike.notify(0x45, 0, 180, 0, 200, 0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(power.startNotifications).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(3000)
    bike.notify(0x41, 0, 0, 0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(power.startNotifications).toHaveBeenCalledOnce()
    power.notify(0x20, 0, 90, 0, 1, 0, 0, 0)
    power.notify(0x20, 0, 95, 0, 2, 0, 0, 4)
    bike.notify(0x45, 0, 160, 0, 180, 0)
    power.notify(0x20, 0, 100, 0, 3, 0, 0, 8)
    await vi.advanceTimersByTimeAsync(5000)
    power.notify(0, 0, 190, 0)
    expect(data.mock.calls).toStrictEqual([
      [{ powerW: 200, cadenceRpm: 90 }],
      [{ powerW: 0 }],
      [{ cadenceRpm: 60 }],
      [{ powerW: 180, cadenceRpm: 80 }],
      [{ powerW: 190 }],
    ])
    await trainer.disconnect()
  })

  it('preserves working FTMS if supplementary CPS is unavailable', async () => {
    const { bike, gatt } = radio('Bike', [0x1826])
    const data = vi.fn()
    const trainer = await connectTrainer(data, vi.fn())
    await vi.advanceTimersByTimeAsync(20_000)
    expect(gatt.getPrimaryService.mock.calls).toStrictEqual([[0x1826], [0x1818]])
    bike.notify(0x41, 0, 63, 0)
    expect(data.mock.calls).toStrictEqual([[{ powerW: 63 }]])
    await trainer.disconnect()
  })
})

describe('GATT session lifecycle', () => {
  it.each(['local', 'remote'])('handles a %s disconnect once and drops late data', async (origin) => {
    const { bike, drop, gatt } = radio()
    const data = vi.fn()
    const disconnected = vi.fn()
    const trainer = await connectTrainer(data, disconnected)
    if (origin === 'remote') drop()
    await trainer.disconnect()
    await trainer.disconnect()
    drop()
    expect(disconnected).toHaveBeenCalledOnce()
    expect(gatt.disconnect).toHaveBeenCalledTimes(origin === 'remote' ? 0 : 1)
    expect(vi.getTimerCount()).toBe(0)
    const next = await connectTrainer(vi.fn(), vi.fn())
    bike.notify(0x41, 0, 100, 0)
    expect(data).not.toHaveBeenCalled()
    await next.disconnect()
    expect(disconnected).toHaveBeenCalledOnce()
  })

  it('protects an existing connection if the same device is selected twice', async () => {
    const { gatt } = radio()
    const trainer = await connectTrainer(vi.fn(), vi.fn())
    await expect(connectHeartRate(vi.fn(), vi.fn())).rejects.toThrow('bereits verbunden')
    expect(gatt.disconnect).not.toHaveBeenCalled()
    await trainer.disconnect()
  })

  it('cleans up a failed setup and permits a retry without a spurious disconnect', async () => {
    const { bike, power, gatt } = radio()
    const disconnected = vi.fn()
    bike.startNotifications.mockRejectedValueOnce(new Error('FTMS failed'))
    power.startNotifications.mockRejectedValueOnce(new Error('CPS failed'))
    await expect(connectTrainer(vi.fn(), disconnected)).rejects.toThrow('FTMS oder Cycling Power')
    expect(gatt.disconnect).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
    const retry = await connectTrainer(vi.fn(), vi.fn())
    await retry.disconnect()
    expect(disconnected).not.toHaveBeenCalled()
  })

  it.each(['timeout', 'drop'])(
    'cancels stalled setup on %s and ignores late completion',
    async (failure) => {
      const { bike, drop, gatt, power } = radio()
      let finish!: () => void
      bike.startNotifications.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve(bike)
          }),
      )
      const disconnected = vi.fn()
      const data = vi.fn()
      const reason = failure === 'drop' ? 'unterbrochen' : 'antwortet nicht'
      const rejected = expect(connectTrainer(data, disconnected)).rejects.toThrow(reason)
      await vi.advanceTimersByTimeAsync(1)
      if (failure === 'drop') drop()
      else await vi.advanceTimersByTimeAsync(15_000)
      await rejected
      finish()
      await vi.advanceTimersByTimeAsync(10_000)
      bike.notify(0x41, 0, 110, 0)
      expect(gatt.connected).toBe(false)
      expect(power.startNotifications).not.toHaveBeenCalled()
      expect(data).not.toHaveBeenCalled()
      expect(disconnected).not.toHaveBeenCalled()
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('closes a connection that Chrome only establishes after the setup timeout', async () => {
    const { gatt } = radio()
    const finish = stallConnect(gatt)
    const lost = vi.fn()
    const rejected = expect(connectTrainer(vi.fn(), lost)).rejects.toThrow('antwortet nicht')
    await vi.advanceTimersByTimeAsync(15_000)
    await rejected
    finish()
    await vi.advanceTimersByTimeAsync(0)
    expect(gatt.connected).toBe(false)
    expect(gatt.getPrimaryService).not.toHaveBeenCalled()
    expect(lost).not.toHaveBeenCalled()
    const retry = await connectTrainer(vi.fn(), vi.fn())
    await retry.disconnect()
  })

  it('leaves a newer session alone when the abandoned connect completes late', async () => {
    const { gatt, bike } = radio()
    const finish = stallConnect(gatt)
    const rejected = expect(connectTrainer(vi.fn(), vi.fn())).rejects.toThrow('antwortet nicht')
    await vi.advanceTimersByTimeAsync(15_000)
    await rejected
    const data = vi.fn()
    const lost = vi.fn()
    const retry = await connectTrainer(data, lost)
    finish()
    await vi.advanceTimersByTimeAsync(0)
    bike.notify(0x41, 0, 120, 0)
    expect(data.mock.calls).toStrictEqual([[{ powerW: 120 }]])
    expect(lost).not.toHaveBeenCalled()
    await retry.disconnect()
    expect(lost).toHaveBeenCalledOnce()
  })

  it.each(['silence', 'disconnect'])(
    'settles a feature query queued behind a stuck CPS probe after %s',
    async (end) => {
      const { power, properties } = radio()
      power.startNotifications.mockImplementationOnce(() => new Promise(() => {}))
      const trainer = await connectTrainer(vi.fn(), vi.fn())
      await vi.advanceTimersByTimeAsync(4000)
      expect(power.startNotifications).toHaveBeenCalledOnce()
      const settled = vi.fn()
      void trainer.readFeatures!().then(settled)
      await vi.advanceTimersByTimeAsync(1000)
      expect(properties.readValue).not.toHaveBeenCalled()
      if (end === 'disconnect') {
        await trainer.disconnect()
        await vi.advanceTimersByTimeAsync(0)
        expect(settled.mock.calls).toStrictEqual([[undefined]])
      } else {
        await vi.advanceTimersByTimeAsync(5000)
        expect(settled).toHaveBeenCalledWith(expect.objectContaining({ power: true }))
        await trainer.disconnect()
      }
      expect(vi.getTimerCount()).toBe(0)
    },
  )
})

describe('interrupted signals through telemetry', () => {
  const vendor = [172, 0, 90, 0, 80, 0, 28, 0, 232, 3]

  it('expires sporadic VANRYSEL data and starts clean after a drop and reconnect', async () => {
    const { bike, drop } = radio()
    const telemetry = new Telemetry()
    const now = () => telemetry.read(performance.now())
    const ingest = vi.fn((r) => telemetry.trainer.ingest(r, performance.now()))
    const first = await connectTrainer(ingest, () => telemetry.trainer.clear())
    bike.notify(0x40, 0, 0xc4, 9, 200, 0, ...vendor)
    await vi.advanceTimersByTimeAsync(4400)
    expect(now()).toEqual({ speedKmh: 25, powerW: 200 })
    // A truncated packet must not prolong the old values.
    bike.notify(0x40, 0, 0xc4, 9, 210, 0, ...vendor.slice(1))
    await vi.advanceTimersByTimeAsync(100)
    expect(now()).toEqual({})
    bike.notify(0x40, 0, 0xe8, 3, 90, 0, ...vendor)
    expect(now()).toEqual({ speedKmh: 10, powerW: 90 })

    drop()
    bike.notify(0x40, 0, 0xc4, 9, 220, 0, ...vendor)
    expect(now()).toEqual({})
    const second = await first.reconnect!(ingest, () => telemetry.trainer.clear())
    expect(now()).toEqual({})
    bike.notify(0x40, 0, 0, 0, 0, 0, ...vendor)
    expect(now()).toEqual({ speedKmh: 0, powerW: 0 })
    expect(ingest).toHaveBeenCalledTimes(3)
    await second.disconnect()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('switches between crank sensor and trainer cadence without reviving the old source', async () => {
    const { bike } = radio()
    const telemetry = new Telemetry()
    const rpm = () => telemetry.read(performance.now()).cadenceRpm
    const trainer = await connectTrainer(
      (r) => telemetry.trainer.ingest(r, performance.now()),
      () => telemetry.trainer.clear(),
    )
    const { csc, drop } = radio('Kurbel', [0x1816])
    const ingest = (r: object) => telemetry.cadence.ingest(r, performance.now())
    const clear = () => telemetry.cadence.clear()
    const first = await connectCadence(ingest, clear)
    bike.notify(0x45, 0, 160, 0, 200, 0)
    csc.notify(2, 1, 0, 0, 0)
    expect(rpm()).toBe(80)
    csc.notify(2, 2, 0, 0, 4)
    expect(rpm()).toBe(60)
    drop()
    expect(rpm()).toBe(80)
    const second = await first.reconnect!(ingest, clear)
    csc.notify(2, 9, 0, 0, 8)
    expect(rpm()).toBe(80)
    csc.notify(2, 11, 0, 0, 12)
    expect(rpm()).toBe(120)
    await vi.advanceTimersByTimeAsync(4400)
    bike.notify(0x45, 0, 170, 0, 200, 0)
    expect(rpm()).toBe(120)
    await vi.advanceTimersByTimeAsync(100)
    expect(rpm()).toBe(85)
    await second.disconnect()
    await trainer.disconnect()
  })

  it('lets the pulse expire without skin contact and resumes on the first valid beat', async () => {
    const { heart } = radio('Puls', [0x180d])
    const telemetry = new Telemetry()
    const bpm = () => telemetry.read(performance.now()).heartRateBpm
    const belt = await connectHeartRate(
      (r) => telemetry.heart.ingest(r, performance.now()),
      () => telemetry.heart.clear(),
    )
    heart.notify(0x06, 135)
    for (let second = 1; second <= 7; second++) {
      await vi.advanceTimersByTimeAsync(1000)
      // Belts can repeat the last value or send zero while the contact is lost.
      heart.notify(...(second % 2 ? [0x04, 135] : [0x06, 0]))
      expect(bpm()).toBe(second < 7 ? 135 : undefined)
    }
    heart.notify(0x06, 142)
    expect(bpm()).toBe(142)
    await belt.disconnect()
    expect(bpm()).toBeUndefined()
  })
})

describe('explicit reconnect to the chosen device', () => {
  it('waits for the call, then opens a fresh session without the chooser or old listeners', async () => {
    const { requestDevice, gatt, drop, bike, power, control } = radio()
    const getDevices = vi.fn()
    Object.assign(navigator.bluetooth, { getDevices })
    const oldData = vi.fn()
    const oldLost = vi.fn()
    const first = await connectTrainer(oldData, oldLost)
    drop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(gatt.connect).toHaveBeenCalledOnce()

    const data = vi.fn()
    const lost = vi.fn()
    const second = await first.reconnect!(data, lost)
    expect(second).toMatchObject({ name: 'VANRYSEL-HT', protocol: 'FTMS' })
    bike.notify(0x41, 0, 150, 0)
    expect(data.mock.calls).toStrictEqual([[{ powerW: 150 }]])
    expect(await second.readFeatures!()).toMatchObject({ power: true })
    // The ended session can neither close the new one nor report again.
    await first.disconnect()
    expect(gatt.connected).toBe(true)
    drop()
    bike.notify(0x41, 0, 160, 0)
    expect(data).toHaveBeenCalledOnce()
    expect(lost).toHaveBeenCalledOnce()
    expect(oldData).not.toHaveBeenCalled()
    expect(oldLost).toHaveBeenCalledOnce()
    expect(requestDevice).toHaveBeenCalledOnce()
    expect(getDevices).not.toHaveBeenCalled()
    for (const { writeValueWithResponse } of [bike, power, control])
      expect(writeValueWithResponse).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('survives several losses with one report each and a single live listener', async () => {
    const { requestDevice, drop, bike } = radio()
    let connection = await connectTrainer(vi.fn(), vi.fn())
    for (let round = 1; round <= 3; round++) {
      drop()
      const data = vi.fn()
      const lost = vi.fn()
      connection = await connection.reconnect!(data, lost)
      bike.notify(0x41, 0, round, 0)
      expect(data.mock.calls).toStrictEqual([[{ powerW: round }]])
      drop()
      drop()
      expect(lost).toHaveBeenCalledOnce()
      connection = await connection.reconnect!(vi.fn(), vi.fn())
    }
    expect(requestDevice).toHaveBeenCalledOnce()
    await connection.disconnect()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('reuses the CPS fallback and resets the crank counters', async () => {
    const { drop, power } = radio('Power meter', [0x1818])
    const first = await connectTrainer(vi.fn(), vi.fn())
    power.notify(0x20, 0, 100, 0, 1, 0, 0, 0)
    drop()
    const data = vi.fn()
    const second = await first.reconnect!(data, vi.fn())
    expect(second.protocol).toBe('CPS')
    power.notify(0x20, 0, 110, 0, 2, 0, 0, 4)
    power.notify(0x20, 0, 120, 0, 3, 0, 0, 8)
    expect(data.mock.calls).toStrictEqual([[{ powerW: 110 }], [{ powerW: 120, cadenceRpm: 60 }]])
    await second.disconnect()
  })

  it.each([
    { protocol: 'HRS', service: 0x180d, open: connectHeartRate },
    { protocol: 'CSC', service: 0x1816, open: connectCadence },
  ])('keeps the original $protocol role', async ({ protocol, service, open }) => {
    const { drop, requestDevice, gatt } = radio('Sensor', [service])
    const first = await open(vi.fn(), vi.fn())
    drop()
    const second = await first.reconnect!(vi.fn(), vi.fn())
    expect(second.protocol).toBe(protocol)
    expect(gatt.getPrimaryService.mock.calls).toStrictEqual([[service], [service]])
    expect(requestDevice).toHaveBeenCalledOnce()
    await second.disconnect()
  })

  it('times out once, closes a late link and allows both another attempt and the chooser', async () => {
    const { gatt, drop, requestDevice } = radio()
    const first = await connectTrainer(vi.fn(), vi.fn())
    drop()
    const finish = stallConnect(gatt)
    const lost = vi.fn()
    const rejected = expect(first.reconnect!(vi.fn(), lost)).rejects.toThrow('antwortet nicht')
    await vi.advanceTimersByTimeAsync(15_000)
    await rejected
    finish()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(gatt.connected).toBe(false)
    expect(gatt.connect).toHaveBeenCalledTimes(2)
    expect(lost).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    const second = await first.reconnect!(vi.fn(), vi.fn())
    await second.disconnect()
    expect(requestDevice).toHaveBeenCalledOnce()
    const picked = await connectTrainer(vi.fn(), vi.fn())
    expect(requestDevice).toHaveBeenCalledTimes(2)
    await picked.disconnect()
  })

  it('does not let an abandoned reconnect disturb a newer one', async () => {
    const { gatt, drop, bike } = radio()
    const first = await connectTrainer(vi.fn(), vi.fn())
    drop()
    const finish = stallConnect(gatt)
    const staleData = vi.fn()
    const rejected = expect(first.reconnect!(staleData, vi.fn())).rejects.toThrow('antwortet nicht')
    await vi.advanceTimersByTimeAsync(15_000)
    await rejected
    const data = vi.fn()
    const lost = vi.fn()
    const second = await first.reconnect!(data, lost)
    finish()
    await vi.advanceTimersByTimeAsync(0)
    bike.notify(0x41, 0, 120, 0)
    expect(data.mock.calls).toStrictEqual([[{ powerW: 120 }]])
    expect(staleData).not.toHaveBeenCalled()
    expect(lost).not.toHaveBeenCalled()
    await second.disconnect()
  })

  it('refuses a device that is live, still connecting or taken over by the chooser', async () => {
    const { gatt, drop, bike } = radio('Multi', [0x1826, 0x180d])
    const data = vi.fn()
    const first = await connectTrainer(data, vi.fn())
    const again = () => first.reconnect!(vi.fn(), vi.fn())
    await expect(again()).rejects.toThrow('bereits verbunden')
    bike.notify(0x41, 0, 90, 0)
    expect(data).toHaveBeenCalledOnce()
    drop()
    const pending = again()
    await expect(again()).rejects.toThrow('bereits verbunden')
    await (await pending).disconnect()
    const belt = await connectHeartRate(vi.fn(), vi.fn())
    gatt.disconnect.mockClear()
    await expect(again()).rejects.toThrow('bereits verbunden')
    expect(gatt.disconnect).not.toHaveBeenCalled()
    expect(gatt.connected).toBe(true)
    await belt.disconnect()
  })

  it('explains a revoked permission and leaves the choice to the normal picker', async () => {
    const { gatt, drop, requestDevice } = radio()
    const first = await connectTrainer(vi.fn(), vi.fn())
    drop()
    const cause = new DOMException('Origin is not allowed', 'SecurityError')
    gatt.connect.mockRejectedValueOnce(cause)
    const lost = vi.fn()
    await expect(first.reconnect!(vi.fn(), lost)).rejects.toMatchObject({
      message: expect.stringContaining('neu aus'),
      cause,
    })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(lost).not.toHaveBeenCalled()
    expect(requestDevice).toHaveBeenCalledOnce()
    expect(gatt.connect).toHaveBeenCalledTimes(2)
    const picked = await connectTrainer(vi.fn(), vi.fn())
    expect(requestDevice).toHaveBeenCalledTimes(2)
    await picked.disconnect()
  })
})
