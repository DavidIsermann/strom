import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TrainerDrive } from '../training/trainerDrive'
import { connectTrainer, FIRST_TARGET_LIMIT_W, type PowerSessionStatus } from './index'
import { fitTargetPower, parsePowerRange } from './power'

const REQUEST = [0x00]
const RESET = [0x01]
const START = [0x07]
const STOP = [0x08, 0x01]
const LOST = -1
const target = (watts: number) => [0x05, watts & 0xff, watts >> 8]
/** Clears what an earlier link may have left before Start can bring it back. */
const CLEAR = [REQUEST, RESET, REQUEST]
const turnedOn = (watts: number) => [...CLEAR, START, target(watts)]
const bytes = (...values: number[]) => new DataView(Uint8Array.from(values).buffer)
const flush = () => vi.advanceTimersByTimeAsync(0)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/** What the browser dispatches for a real click. A script cannot set `isTrusted`. */
function click(init: { type?: string; isTrusted?: boolean; timeStamp?: number } = {}): Event {
  vi.advanceTimersByTime(1) // Two events never share a time stamp here.
  const facts = { type: 'click', isTrusted: true, timeStamp: performance.now(), ...init }
  return Object.create(
    Event.prototype,
    Object.fromEntries(Object.entries(facts).map(([key, value]) => [key, { value }])),
  )
}
const press = () => ({ event: click(), signal: new AbortController().signal })

class Characteristic extends EventTarget {
  value?: DataView
  subscribed = false
  properties: { write?: boolean; indicate?: boolean; notify?: boolean }
  constructor(properties = {}) {
    super()
    this.properties = properties
  }
  startNotifications = vi.fn(async () => {
    this.subscribed = true
    return this
  })
  readValue = vi.fn(async (): Promise<DataView> => bytes())
  writeValueWithResponse = vi.fn(async (_: Uint8Array): Promise<void> => {})
  notify(...values: number[]) {
    this.value = bytes(...values)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}

/** A trainer that enforces §4.16: indications on, permission first, one procedure at a time. */
function trainer({ features = 0x2008, range = [0, 0, 0x58, 2, 1, 0], without = [] as number[] } = {}) {
  const bike = new Characteristic({ notify: true })
  const feature = new Characteristic()
  feature.readValue.mockResolvedValue(bytes(2, 64, 0, 0, features & 0xff, features >> 8, 0, 0))
  const limits = new Characteristic()
  limits.readValue.mockResolvedValue(bytes(...range))
  const point = new Characteristic({ write: true, indicate: true })
  const status = new Characteristic({ notify: true })
  const power = new Characteristic({ notify: true })
  const log: number[][] = []
  const machine = {
    log,
    permitted: false,
    running: false,
    targetW: undefined as number | undefined,
    busy: false,
    /** Overrides the next answer to an op code. `null` stays silent, `LOST` also takes effect. */
    replies: new Map<number, (number | null)[]>(),
    delay: 0,
    answer(op: number, code: number) {
      machine.busy = false
      point.notify(0x80, op, code)
    },
    writes: () => log.map((entry) => [...entry]),
  }
  point.writeValueWithResponse.mockImplementation(async (value) => {
    const command = [...value]
    if (!point.subscribed) throw new DOMException('CCCD improperly configured', 'NotSupportedError')
    if (machine.busy) throw new DOMException('Procedure already in progress', 'NotSupportedError')
    log.push(command)
    machine.busy = true
    const [op] = command
    const forced = machine.replies.get(op)?.shift()
    if (forced === null) return
    let code = forced ?? 1
    if (forced === undefined || forced === LOST) {
      if (op === 0) machine.permitted = true
      else if (!machine.permitted) code = 5
      else if (op === 7) {
        code = machine.running ? 4 : 1
        machine.running = true
      } else if (op === 5) machine.targetW = new DataView(value.buffer).getInt16(1, true)
      else if (op === 1) {
        machine.permitted = false
        machine.targetW = undefined
      } else if (op === 8) machine.running = false
    }
    if (forced === LOST) return
    if (machine.delay) setTimeout(() => machine.answer(op, code), machine.delay)
    else machine.answer(op, code) // Before the write settles, as Chrome may do it.
  })
  const table = new Map<number, Characteristic>([
    [0x2ad2, bike],
    [0x2acc, feature],
    [0x2ad8, limits],
    [0x2ad9, point],
    [0x2ada, status],
  ])
  for (const id of without) table.delete(id)
  const device = Object.assign(new EventTarget(), { name: 'Testrolle' })
  const drop = () => {
    gatt.connected = false
    device.dispatchEvent(new Event('gattserverdisconnected'))
  }
  const gatt = {
    connected: false,
    connect: vi.fn(async () => {
      // CCCDs and permission belong to the link.
      machine.busy = machine.permitted = point.subscribed = false
      gatt.connected = true
    }),
    disconnect: vi.fn(drop),
    getPrimaryService: vi.fn(async (service: number) => ({
      getCharacteristic: async (id: number) => {
        const found = service === 0x1818 ? power : table.get(id)
        if (!found) throw new DOMException('Missing characteristic', 'NotFoundError')
        return found
      },
    })),
  }
  const userActivation = { isActive: true }
  vi.stubGlobal('navigator', {
    bluetooth: { requestDevice: async () => Object.assign(device, { gatt }) },
    userActivation,
  })
  return { machine, bike, feature, limits, point, status, power, gatt, drop, userActivation }
}

async function active(options: Parameters<typeof trainer>[0] = {}, targetW = 150) {
  const rig = trainer(options)
  const data = vi.fn()
  const lost = vi.fn()
  const connection = await connectTrainer(data, lost)
  const changes: PowerSessionStatus[] = []
  const caller = new AbortController()
  const session = await connection.powerControl!.activate({
    ...press(),
    targetW,
    signal: caller.signal,
    onChange: (status) => changes.push(status),
  })
  rig.machine.log.length = 0
  return { ...rig, connection, session, changes, caller, data, lost }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('isSecureContext', true)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('supported power range', () => {
  it('reads signed little-endian watts and keeps the limits on the step grid', () => {
    expect(parsePowerRange(bytes(0, 0, 0x58, 2, 1, 0))).toEqual({ minW: 0, maxW: 600, stepW: 1 })
    expect(parsePowerRange(bytes(25, 0, 0xf4, 1, 10, 0))).toEqual({ minW: 25, maxW: 495, stepW: 10 })
    expect(parsePowerRange(bytes(0xfc, 0xff, 100, 0, 10, 0))).toEqual({ minW: 6, maxW: 96, stepW: 10 })
    expect(parsePowerRange(bytes(0, 0, 200, 0, 0, 0))).toEqual({ minW: 0, maxW: 200, stepW: 1 })
    for (const broken of [[], [0, 0, 1, 0], [0, 0, 0, 0, 1, 0], [200, 0, 100, 0, 1, 0]])
      expect(parsePowerRange(bytes(...broken))).toBeUndefined()
  })
  it('fits targets and refuses nonsense', () => {
    const range = { minW: 25, maxW: 495, stepW: 10 }
    const fit = (watts: number) => fitTargetPower(range, watts)
    expect([0, 29, 31, 200, 494, 495].map(fit)).toEqual([25, 25, 35, 205, 495, 495])
    for (const watts of [-1, 496, 1e9, NaN, Infinity]) expect(fit(watts)).toBeUndefined()
  })
})

describe('reading only', () => {
  it('neither writes nor subscribes on connect, inspect, telemetry or reconnect', async () => {
    const { machine, point, status, bike, drop } = trainer()
    const data = vi.fn()
    const first = await connectTrainer(data, vi.fn())
    const range = { minW: 0, maxW: 600, stepW: 1 }
    expect(await first.powerControl!.inspect()).toEqual({ supported: true, range })
    bike.notify(0x41, 0, 200, 0)
    await vi.advanceTimersByTimeAsync(60_000)
    drop()
    const second = await first.reconnect!(data, vi.fn())
    await second.powerControl!.inspect()
    await second.disconnect()
    expect(data).toHaveBeenCalledOnce()
    expect(machine.log).toEqual([])
    expect(status.startNotifications).not.toHaveBeenCalled()
    expect(point.startNotifications).not.toHaveBeenCalled()
    expect(await first.powerControl!.inspect()).toEqual({ supported: false, reason: 'disconnected' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([
    { reason: 'not-declared', options: { features: 0x2000 } },
    { reason: 'no-control-point', options: { without: [0x2ad9] } },
    { reason: 'no-status', options: { without: [0x2ada] } },
    { reason: 'no-power-range', options: { without: [0x2ad8] } },
    { reason: 'no-power-range', options: { range: [0, 0, 0, 0, 1, 0] } },
    { reason: 'no-answer', options: { without: [0x2acc] } },
  ])('stays read-only: $reason', async ({ reason, options }) => {
    const { machine, bike, point } = trainer(options)
    const data = vi.fn()
    const connection = await connectTrainer(data, vi.fn())
    const control = connection.powerControl!
    expect(await control.inspect()).toEqual({ supported: false, reason })
    await expect(control.activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      name: 'PowerControlError',
      code: 'unsupported',
      readOnly: reason,
      handback: 'not-needed',
    })
    expect(machine.log).toEqual([])
    expect(point.startNotifications).not.toHaveBeenCalled()
    bike.notify(0x41, 0, 90, 0)
    expect(data).toHaveBeenCalledWith({ powerW: 90 })
    await connection.disconnect()
  })

  it('refuses a control point that cannot indicate', async () => {
    const { point } = trainer()
    point.properties = { write: true, notify: true }
    const { powerControl, disconnect } = await connectTrainer(vi.fn(), vi.fn())
    expect(await powerControl!.inspect()).toEqual({ supported: false, reason: 'no-control-point' })
    await disconnect()
  })

  it('does not keep a transient lookup failure', async () => {
    const { limits } = trainer()
    limits.readValue.mockRejectedValueOnce(new DOMException('GATT busy', 'NetworkError'))
    const { powerControl, disconnect } = await connectTrainer(vi.fn(), vi.fn())
    expect(await powerControl!.inspect()).toEqual({ supported: false, reason: 'no-answer' })
    expect(await powerControl!.inspect()).toMatchObject({ supported: true })
    await disconnect()
  })
})

describe('activation', () => {
  it('needs a fresh gesture, a usable target and a free slot', async () => {
    const { machine, userActivation } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    userActivation.isActive = false
    await expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({ code: 'needs-gesture' })
    userActivation.isActive = true
    await expect(activate({ ...press(), targetW: NaN })).rejects.toMatchObject({
      code: 'invalid-target',
    })
    await expect(
      activate({ ...press(), targetW: 100, signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({
      code: 'aborted',
    })
    expect(machine.log).toEqual([])
    const first = activate({ ...press(), targetW: 100 })
    await expect(activate({ ...press(), targetW: 300 })).rejects.toMatchObject({ code: 'busy' })
    await first
    await expect(activate({ ...press(), targetW: 300 })).rejects.toMatchObject({ code: 'busy' })
    expect(machine.writes()).toEqual(turnedOn(100))
    await connection.disconnect()
  })

  it('enables status and indications first, then requests, starts and sets the fitted target', async () => {
    const { machine, point, status } = trainer({ range: [50, 0, 0x58, 2, 5, 0] })
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const session = await connection.powerControl!.activate({ ...press(), targetW: 258 })
    expect(machine.writes()).toEqual(turnedOn(260))
    expect(machine.targetW).toBe(260)
    expect(session.status).toMatchObject({ phase: 'active', confirmedW: 260 })
    const order = (mock: { mock: { invocationCallOrder: number[] } }) => mock.mock.invocationCallOrder[0]
    expect(order(status.startNotifications)).toBeLessThan(order(point.startNotifications))
    expect(order(point.startNotifications)).toBeLessThan(order(point.writeValueWithResponse))
    await connection.disconnect()
  })

  it.each([4, 2])('treats answer %i to Start as already running', async (code) => {
    const { machine } = trainer()
    machine.replies.set(7, [code])
    const connection = await connectTrainer(vi.fn(), vi.fn())
    await connection.powerControl!.activate({ ...press(), targetW: 120 })
    expect(machine.targetW).toBe(120)
    await connection.disconnect()
  })

  it.each([
    { name: 'a refused permission', op: 0, code: 5, error: 'denied', handback: 'not-held', after: [] },
    { name: 'a failed start', op: 7, code: 3, error: 'failed', handback: 'reset', after: [RESET] },
    { name: 'a refused target', op: 5, code: 4, error: 'failed', handback: 'reset', after: [RESET] },
    {
      name: 'a lost permission',
      op: 5,
      code: 5,
      error: 'permission-lost',
      handback: 'not-held',
      after: [],
    },
  ])('cleans up after $name', async ({ op, code, error, handback, after }) => {
    const { machine } = trainer()
    machine.replies.set(op, [code])
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    const onChange = vi.fn()
    await expect(activate({ ...press(), targetW: 120, onChange })).rejects.toMatchObject({
      code: error,
      handback,
    })
    const sent = machine.writes()
    expect(sent.slice(sent.findIndex(([o]) => o === op) + 1)).toEqual(after)
    expect(onChange).not.toHaveBeenCalled()
    await activate({ ...press(), targetW: 100 }) // A second deliberate attempt is possible.
    await connection.disconnect()
  })

  it('ignores status messages of an earlier session until it holds the permission itself', async () => {
    const { machine, status, session, connection } = await active()
    await session.release()
    machine.delay = 200
    const attempt = connection.powerControl!.activate({ ...press(), targetW: 130 })
    await vi.advanceTimersByTimeAsync(100)
    status.notify(0x01)
    status.notify(0xff)
    await vi.advanceTimersByTimeAsync(1000)
    expect((await attempt).status).toMatchObject({ phase: 'active', confirmedW: 130 })
    machine.delay = 0
    await connection.disconnect()
  })

  it('writes nothing if aborted while the pairing dialog is open', async () => {
    const { machine, point } = trainer()
    let confirm!: () => void
    point.startNotifications.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          confirm = () => resolve(point)
        }),
    )
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const caller = new AbortController()
    const attempt = connection.powerControl!.activate({
      ...press(),
      targetW: 100,
      signal: caller.signal,
    })
    const rejected = expect(attempt).rejects.toMatchObject({ code: 'aborted', handback: 'not-needed' })
    await vi.advanceTimersByTimeAsync(2000)
    caller.abort()
    confirm()
    await rejected
    await vi.advanceTimersByTimeAsync(60_000)
    expect(machine.log).toEqual([])
    await connection.disconnect()
  })

  it('lets the next click join a pairing dialog that is still open', async () => {
    const { machine, point } = trainer()
    let confirm!: () => void
    point.startNotifications.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          confirm = () => {
            point.subscribed = true
            resolve(point)
          }
        }),
    )
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    const first = expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: 'expired',
      handback: 'not-needed',
    })
    await wait(8_000)
    await first // Without waiting for the dialog.
    const second = activate({ ...press(), targetW: 110 })
    await wait(1_000)
    expect(machine.log).toEqual([])
    confirm()
    await second
    expect(point.startNotifications).toHaveBeenCalledOnce()
    expect(machine.writes()).toEqual(turnedOn(110))
    await connection.disconnect()
  })

  it('accepts one new, real click per activation', async () => {
    const early = click()
    const { machine } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    const { signal } = new AbortController()
    const refused = (event: Event) =>
      expect(activate({ event, signal, targetW: 100 })).rejects.toMatchObject({ code: 'needs-gesture' })
    await refused(early) // For instance the click on "connect".
    await refused(new Event('click')) // element.click() and dispatchEvent are not trusted.
    await refused(click({ type: 'pointermove' }))
    await refused({ nativeEvent: click(), type: 'click', isTrusted: true } as unknown as Event)
    await refused(undefined as unknown as Event)
    expect(machine.log).toEqual([])
    const event = click()
    const session = await activate({ event, signal, targetW: 100 })
    const off = click()
    await wait(10)
    await session.release()
    machine.log.length = 0
    await refused(event)
    await refused(off)
    expect(machine.log).toEqual([])
    await (await activate({ event: click(), signal, targetW: 100 })).release()
    await connection.disconnect()
    const next = await connection.reconnect!(vi.fn(), vi.fn())
    await expect(next.powerControl!.activate({ event, signal, targetW: 100 })).rejects.toMatchObject({
      code: 'needs-gesture',
    })
    await next.disconnect()
  })

  it('counts the time limit from the click, not from the call', async () => {
    const { machine } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const options = press()
    await wait(8_000)
    await expect(connection.powerControl!.activate({ ...options, targetW: 100 })).rejects.toMatchObject({
      code: 'expired',
    })
    expect(machine.log).toEqual([])
    await connection.disconnect()
  })

  it('checks the time right before a write, even if the timer is late', async () => {
    const { machine, point } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const start = performance.now()
    point.startNotifications.mockImplementationOnce(async () => {
      point.subscribed = true
      vi.spyOn(performance, 'now').mockReturnValue(start + 60_000)
      return point
    })
    await expect(connection.powerControl!.activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: 'expired',
      handback: 'not-needed',
    })
    expect(machine.log).toEqual([])
    vi.mocked(performance.now).mockRestore()
    await connection.disconnect()
  })

  it.each([
    { op: 0, sent: [REQUEST, RESET] },
    { op: 7, sent: [...CLEAR, START, RESET] },
    { op: 5, sent: [...turnedOn(100), RESET] },
  ])('hands back after an abort while op code $op is in flight', async ({ op, sent }) => {
    const { machine, gatt } = trainer()
    machine.delay = 200
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const caller = new AbortController()
    const onChange = vi.fn()
    const options = { event: click(), targetW: 100, signal: caller.signal, onChange }
    const rejected = expect(connection.powerControl!.activate(options)).rejects.toMatchObject({
      code: 'aborted',
      handback: 'reset',
      uncertainW: undefined,
    })
    await wait([0, 1, 0, 7, 5].indexOf(op) * 200 + 100)
    expect(machine.log.at(-1)![0]).toBe(op)
    caller.abort()
    await wait(1_000)
    await rejected
    expect(machine.writes()).toEqual(sent)
    expect(machine).toMatchObject({ permitted: false, targetW: undefined })
    expect(onChange).not.toHaveBeenCalled()
    expect(gatt.connected).toBe(true)
    await connection.disconnect()
  })

  it.each([7, 5])('cuts the link if op code %i hangs and the caller aborts', async (op) => {
    const { machine, gatt } = trainer()
    machine.replies.set(op, [null])
    const lost = vi.fn()
    const connection = await connectTrainer(vi.fn(), lost)
    const caller = new AbortController()
    const options = { event: click(), targetW: 100, signal: caller.signal }
    const rejected = expect(connection.powerControl!.activate(options)).rejects.toMatchObject({
      code: 'aborted',
      handback: 'unconfirmed',
      uncertainW: op === 5 ? 100 : undefined,
      message: expect.stringContaining('Die Verbindung wurde getrennt.'),
    })
    await wait(100)
    caller.abort()
    await wait(3_000)
    await rejected
    expect(machine.log.at(-1)![0]).toBe(op)
    expect(gatt.connected).toBe(false)
    expect(lost).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses up a click even if the attempt is refused at once', async () => {
    const { machine } = trainer() // Its maximum of 600 W is above the limit for the first target.
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    const options = press()
    await expect(activate({ ...options, targetW: FIRST_TARGET_LIMIT_W + 1 })).rejects.toMatchObject({
      code: 'invalid-target',
    })
    await expect(activate({ ...options, targetW: 100 })).rejects.toMatchObject({ code: 'needs-gesture' })
    expect(machine.log).toEqual([])
    await connection.disconnect()
  })

  it('refuses a first target that the minimum of the trainer would raise above the limit', async () => {
    const { machine } = trainer({ range: [0xf4, 1, 0x58, 2, 1, 0] }) // 500 to 600 W
    const connection = await connectTrainer(vi.fn(), vi.fn())
    await expect(connection.powerControl!.activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: 'invalid-target',
      handback: 'not-needed',
    })
    expect(machine.log).toEqual([])
    await connection.disconnect()
  })

  it('refuses a first target above the limits instead of capping it', async () => {
    const { machine } = trainer({ range: [0, 0, 200, 0, 1, 0] })
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    for (const targetW of [201, FIRST_TARGET_LIMIT_W + 1, 1e9])
      await expect(activate({ ...press(), targetW })).rejects.toMatchObject({ code: 'invalid-target' })
    expect(machine.log).toEqual([])
    const session = await activate({ ...press(), targetW: 200 })
    expect(await session.setTargetPower(201)).toEqual({ result: 'rejected', cause: 'invalid-target' })
    expect(session.status.confirmedW).toBe(200)
    await connection.disconnect()
  })

  it('returns a permission that arrives after the abort', async () => {
    const { machine } = trainer()
    machine.delay = 400
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const caller = new AbortController()
    const attempt = connection.powerControl!.activate({
      ...press(),
      targetW: 100,
      signal: caller.signal,
    })
    const rejected = expect(attempt).rejects.toMatchObject({ code: 'aborted', handback: 'reset' })
    await vi.advanceTimersByTimeAsync(100)
    caller.abort()
    await vi.advanceTimersByTimeAsync(1000)
    await rejected
    expect(machine.writes()).toEqual([REQUEST, RESET])
    await connection.disconnect()
  })
})

describe('targets', () => {
  it('keeps one command in flight and sends only the newest waiting target', async () => {
    const { machine, session, changes, connection } = await active()
    machine.delay = 200
    const outcomes = [160, 170, 180, 190].map((watts) => session.setTargetPower(watts))
    expect(session.status).toMatchObject({ confirmedW: 150, requestedW: 190 })
    await vi.advanceTimersByTimeAsync(400)
    expect(await Promise.all(outcomes)).toEqual([
      { result: 'confirmed', targetW: 160 },
      { result: 'superseded' },
      { result: 'superseded' },
      { result: 'confirmed', targetW: 190 },
    ])
    expect(machine.writes()).toEqual([target(160), target(190)])
    expect(changes.at(-1)).toMatchObject({ phase: 'active', confirmedW: 190, requestedW: undefined })
    machine.delay = 0
    await connection.disconnect()
  })

  it('keeps the session and the previous target after a rejected one', async () => {
    const { machine, session, connection } = await active()
    machine.replies.set(5, [3, 4])
    expect(await session.setTargetPower(200)).toEqual({ result: 'rejected', cause: 'invalid-parameter' })
    expect(await session.setTargetPower(200)).toEqual({ result: 'rejected', cause: 'operation-failed' })
    expect(await session.setTargetPower(-5)).toEqual({ result: 'rejected', cause: 'invalid-target' })
    expect(machine.log).toHaveLength(2)
    expect(session.status).toMatchObject({ phase: 'active', confirmedW: 150, requestedW: undefined })
    expect(await session.setTargetPower(210)).toEqual({ result: 'confirmed', targetW: 210 })
    await connection.disconnect()
  })

  it('ignores indications that are malformed or answer another command', async () => {
    const { machine, point, session, connection } = await active()
    machine.replies.set(5, [null])
    const settled = vi.fn()
    void session.setTargetPower(200).then(settled)
    await flush()
    point.notify(0x80, 0x05)
    point.notify(0x80, 0x00, 1)
    point.notify(0x05, 0x05, 1)
    await flush()
    expect(settled).not.toHaveBeenCalled()
    machine.answer(5, 1)
    await flush()
    expect(settled).toHaveBeenCalledWith({ result: 'confirmed', targetW: 200 })
    machine.answer(5, 4) // Nobody is waiting anymore.
    expect(session.status.confirmedW).toBe(200)
    await connection.disconnect()
  })

  it('takes the indication as proof even if the browser never settles the write', async () => {
    const { machine, point, session, connection } = await active()
    point.writeValueWithResponse.mockImplementationOnce(() => {
      point.notify(0x80, 5, 1)
      return new Promise(() => {})
    })
    expect(await session.setTargetPower(175)).toEqual({ result: 'confirmed', targetW: 175 })
    expect(session.status).toMatchObject({ confirmedW: 175, uncertainW: undefined })
    const next = session.setTargetPower(180) // Waits until the hanging write gives up its turn.
    await wait(5_000)
    expect(await next).toEqual({ result: 'confirmed', targetW: 180 })
    await wait(60_000)
    expect(session.status.phase).toBe('active')
    expect(machine.writes()).toEqual([target(180)])
    await connection.disconnect()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('optional GATT accesses', () => {
  it('keeps the CPS probe away while control is on, and catches up afterwards', async () => {
    const { machine, power, gatt, session, connection } = await active()
    power.startNotifications.mockImplementation(() => new Promise(() => {}))
    gatt.getPrimaryService.mockClear()
    await wait(30_000)
    expect(gatt.getPrimaryService).not.toHaveBeenCalled()
    const handback = session.release()
    await flush()
    expect(await handback).toBe('reset') // Not held up by the probe.
    expect(machine.writes()).toEqual([RESET])
    await wait(4_000)
    expect(power.startNotifications).toHaveBeenCalledOnce()
    await connection.disconnect()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['lookup', 'subscription'])('turns on and off despite a hanging CPS %s', async (kind) => {
    const { machine, power, gatt } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const hang = () => new Promise<never>(() => {})
    if (kind === 'lookup') gatt.getPrimaryService.mockImplementationOnce(hang)
    else power.startNotifications.mockImplementationOnce(hang)
    await wait(4_000)
    const attempt = connection.powerControl!.activate({ ...press(), targetW: 100 })
    await wait(5_000) // The probe loses its turn.
    const session = await attempt
    expect(machine.writes()).toEqual(turnedOn(100))
    const handback = session.release()
    await flush()
    expect(await handback).toBe('reset')
    await connection.disconnect()
  })

  it('does not let a late CPS lookup go on between two commands', async () => {
    const { power, gatt } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    let found!: () => void
    const service = { getCharacteristic: vi.fn(async () => power) }
    gatt.getPrimaryService.mockImplementationOnce(
      () => new Promise((resolve) => (found = () => resolve(service))),
    )
    await wait(4_000)
    const attempt = connection.powerControl!.activate({ ...press(), targetW: 100 })
    await wait(5_000)
    const session = await attempt
    found()
    await wait(20_000)
    expect(service.getCharacteristic).not.toHaveBeenCalled()
    await session.release()
    await wait(4_000)
    expect(power.startNotifications).toHaveBeenCalledOnce()
    await connection.disconnect()
  })

  it('gives up a hanging feature lookup for good', async () => {
    const { gatt, point } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    let found!: () => void
    const service = { getCharacteristic: vi.fn(async () => point) }
    gatt.getPrimaryService.mockImplementationOnce(
      () => new Promise((resolve) => (found = () => resolve(service))),
    )
    const support = connection.powerControl!.inspect()
    await wait(2_400)
    expect(await support).toEqual({ supported: false, reason: 'no-answer' })
    found()
    await flush()
    expect(service.getCharacteristic).not.toHaveBeenCalled()
    await connection.disconnect()
  })
})

describe('turning on without a grant', () => {
  it.each([2, 4, 5])('writes nothing more after answer %i to Request Control', async (code) => {
    const { machine, bike, gatt } = trainer()
    // The permission belongs to someone else, whom Reset or Stop could hit.
    machine.replies.set(0, [code]).set(1, [2]).set(8, [2])
    const data = vi.fn()
    const lost = vi.fn()
    const connection = await connectTrainer(data, lost)
    const { activate } = connection.powerControl!
    await expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: code === 5 ? 'denied' : 'failed',
      handback: 'not-held',
      uncertainW: undefined,
    })
    await wait(60_000)
    expect(machine.writes()).toEqual([REQUEST])
    expect(gatt.connected).toBe(true)
    expect(lost).not.toHaveBeenCalled()
    bike.notify(0x41, 0, 90, 0)
    expect(data).toHaveBeenCalledWith({ powerW: 90 })
    machine.replies.clear()
    await activate({ ...press(), targetW: 100 })
    await connection.disconnect()
  })

  it('keeps measuring if the browser rejects the write, as after a refused pairing', async () => {
    const { machine, point, gatt } = trainer()
    point.writeValueWithResponse.mockRejectedValue(new DOMException('Not paired', 'NetworkError'))
    const connection = await connectTrainer(vi.fn(), vi.fn())
    await expect(connection.powerControl!.activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: 'failed',
      handback: 'not-needed',
    })
    await wait(60_000)
    expect(point.writeValueWithResponse).toHaveBeenCalledOnce() // No second pairing dialog.
    expect(machine.log).toEqual([])
    expect(gatt.connected).toBe(true)
    await connection.disconnect()
  })

  it('survives a pairing dialog on the first write and takes the next click', async () => {
    const { machine, point, gatt } = trainer()
    let confirm!: () => void
    const write = point.writeValueWithResponse.getMockImplementation()!
    point.writeValueWithResponse.mockImplementationOnce(
      (value) => new Promise((resolve) => (confirm = () => resolve(write(value)))),
    )
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const { activate } = connection.powerControl!
    const first = expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: 'expired',
      handback: 'not-needed',
    })
    await wait(11_000)
    await first
    await expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({ code: 'busy' })
    await wait(4_000)
    confirm()
    await wait(10_000)
    expect(machine.writes()).toEqual([REQUEST]) // A late grant alone starts nothing.
    expect(gatt.connected).toBe(true)
    await activate({ ...press(), targetW: 110 })
    expect(machine.writes()).toEqual([REQUEST, ...turnedOn(110)])
    await connection.disconnect()
  })

  it.each([0, 1])(
    'keeps measuring if op code %i stays unanswered, but asks for a new link',
    async (op) => {
      const { machine, gatt } = trainer()
      machine.replies.set(op, [null])
      const connection = await connectTrainer(vi.fn(), vi.fn())
      const { activate } = connection.powerControl!
      const rejected = expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
        code: 'expired',
        handback: 'not-needed',
      })
      await wait(11_000)
      await rejected
      const sent = machine.writes()
      await wait(60_000)
      expect(gatt.connected).toBe(true)
      await expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
        code: 'needs-reconnect',
      })
      expect(machine.writes()).toEqual(sent)
      await connection.disconnect()
      expect(vi.getTimerCount()).toBe(0)
    },
  )
})

describe('targets left behind', () => {
  /** 350 W that the trainer keeps, although the link is gone. */
  async function left() {
    const rig = await active({}, 350)
    rig.machine.replies.set(1, [null])
    const handback = rig.session.release()
    await wait(3_000)
    expect(await handback).toBe('unconfirmed')
    expect(rig.machine).toMatchObject({ running: true, targetW: 350 })
    const next = await rig.connection.reconnect!(vi.fn(), vi.fn())
    rig.machine.log.length = 0
    return { ...rig, next }
  }

  it('clears the old target before Start, even if the new one stays unanswered', async () => {
    const { machine, next, gatt } = await left()
    expect(machine.log).toEqual([]) // Reconnecting alone writes nothing.
    machine.replies.set(5, [null])
    const rejected = expect(
      next.powerControl!.activate({ ...press(), targetW: 80 }),
    ).rejects.toMatchObject({ handback: 'unconfirmed', uncertainW: 80 })
    await flush()
    expect(machine.writes()).toEqual(turnedOn(80))
    expect(machine.targetW).toBeUndefined()
    await wait(11_000)
    await rejected
    expect(gatt.connected).toBe(false)
  })

  it.each([2, 3, 4])(
    'does not start if Reset is answered with %i, and names the old target',
    async (code) => {
      const { machine, next, gatt } = await left()
      machine.replies.set(1, [code])
      await expect(next.powerControl!.activate({ ...press(), targetW: 80 })).rejects.toMatchObject({
        code: 'failed',
        handback: 'not-needed',
        uncertainW: 350,
      })
      await wait(60_000)
      expect(machine.writes()).toEqual([REQUEST, RESET])
      expect(gatt.connected).toBe(true)
      await next.disconnect()
    },
  )

  it('names the old target if the permission is refused, and forgets it after a Reset', async () => {
    const { machine, next } = await left()
    const { activate } = next.powerControl!
    machine.replies.set(0, [5, 1, 5])
    const attempt = () => activate({ ...press(), targetW: 80 })
    await expect(attempt()).rejects.toMatchObject({ code: 'denied', uncertainW: 350 })
    machine.permitted = true
    await expect(attempt()).rejects.toMatchObject({ code: 'denied', uncertainW: undefined })
    expect(machine.writes()).toEqual([REQUEST, ...CLEAR])
    await next.disconnect()
  })

  it('ignores the echo of its own Reset until the first target is written', async () => {
    const { machine, status } = trainer()
    machine.delay = 200
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const attempt = connection.powerControl!.activate({ ...press(), targetW: 100 })
    await wait(700)
    expect(machine.writes().at(-1)).toEqual(START)
    status.notify(0x01)
    status.notify(0x07, 0)
    status.notify(0x08, 0, 0)
    await wait(300)
    expect((await attempt).status).toMatchObject({ phase: 'active', confirmedW: 100 })
    machine.delay = 0
    await connection.disconnect()
  })
})

describe('ending control', () => {
  it('releases once with Reset, keeps measuring and needs a new activation', async () => {
    const { machine, session, changes, connection, bike, data, userActivation } = await active()
    const first = session.release()
    expect(session.status).toMatchObject({ phase: 'releasing', reason: 'released' })
    expect(await session.setTargetPower(300)).toEqual({ result: 'ended', reason: 'released' })
    expect([await first, await session.release()]).toEqual(['reset', 'reset'])
    expect(machine.writes()).toEqual([RESET])
    expect(changes.map(({ phase }) => phase)).toEqual(['releasing', 'ended'])
    bike.notify(0x41, 0, 130, 0)
    expect(data).toHaveBeenLastCalledWith({ powerW: 130 })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(machine.log).toHaveLength(1)
    userActivation.isActive = false
    const again = () => connection.powerControl!.activate({ ...press(), targetW: 110 })
    await expect(again()).rejects.toMatchObject({ code: 'needs-gesture' })
    userActivation.isActive = true
    const next = await again()
    expect(await session.setTargetPower(400)).toMatchObject({ result: 'ended' })
    expect(machine.targetW).toBe(110)
    expect(next.status.phase).toBe('active')
    await connection.disconnect()
  })

  it('waits for the command in flight, then resets and drops the waiting target', async () => {
    const { machine, session, connection } = await active()
    machine.delay = 300
    const outcomes = [session.setTargetPower(200), session.setTargetPower(250)]
    await vi.advanceTimersByTimeAsync(100)
    const handback = session.release()
    const ended = { result: 'ended', reason: 'released' }
    expect(await Promise.all(outcomes)).toEqual([ended, ended])
    await vi.advanceTimersByTimeAsync(1000)
    expect(await handback).toBe('reset')
    expect(machine.writes()).toEqual([target(200), RESET])
    await connection.disconnect()
  })

  it.each([
    { name: 'Stop after a refused Reset', reset: 4, stop: 1, handback: 'stopped', sent: [RESET, STOP] },
    {
      name: 'nothing after two refusals',
      reset: 4,
      stop: 4,
      handback: 'unconfirmed',
      sent: [RESET, STOP],
    },
    { name: 'a permission already gone', reset: 5, stop: 1, handback: 'not-held', sent: [RESET] },
  ])('reports $name', async ({ reset, stop, handback, sent }) => {
    const { machine, session, connection, gatt } = await active()
    machine.replies.set(1, [reset]).set(8, [stop])
    expect(await session.release()).toBe(handback)
    expect(machine.writes()).toEqual(sent)
    expect(session.status).toMatchObject({ confirmedW: undefined, uncertainW: 150 })
    expect(gatt.connected).toBe(handback !== 'unconfirmed')
    const again = connection.powerControl!.activate({ ...press(), targetW: 80 })
    if (handback === 'not-held') await again
    else {
      const code = handback === 'stopped' ? 'needs-reconnect' : 'disconnected'
      await expect(again).rejects.toMatchObject({ code })
      expect(machine.writes()).toEqual(sent)
      await connection.disconnect()
      const next = await connection.reconnect!(vi.fn(), vi.fn())
      await next.powerControl!.activate({ ...press(), targetW: 80 })
      expect(machine.targetW).toBe(80)
      await next.disconnect()
    }
    await connection.disconnect()
  })

  it.each([
    {
      name: 'permission lost',
      packet: [0xff],
      reason: 'permission-lost',
      handback: 'not-held',
      sent: [],
    },
    { name: 'a reset', packet: [0x01], reason: 'reset-on-device', handback: 'reset', sent: [RESET] },
    ...[0x05, 0x06, 0x07, 0x09].map((op) => ({
      name: `target type ${op}`,
      packet: [op, 50, 0],
      reason: 'overridden',
      handback: 'reset',
      sent: [RESET],
    })),
    {
      name: 'grade simulation',
      packet: [0x12, 0, 0, 0, 0, 0, 0],
      reason: 'overridden',
      handback: 'reset',
      sent: [RESET],
    },
    {
      name: 'a pause',
      packet: [0x02, 2],
      reason: 'stopped-on-device',
      handback: 'reset',
      sent: [RESET],
    },
    {
      name: 'the safety key',
      packet: [0x03],
      reason: 'stopped-on-device',
      handback: 'reset',
      sent: [RESET],
    },
  ])('ends on $name reported by the trainer and never resumes', async (row) => {
    const { machine, status, session, changes, connection } = await active()
    machine.replies.set(5, [null])
    const outcome = session.setTargetPower(220)
    await flush()
    status.notify(...row.packet)
    expect(await outcome).toEqual({ result: 'ended', reason: row.reason })
    machine.targetW = 220
    machine.answer(5, 1)
    status.notify(0x04) // "Started by user" is no consent for us.
    await vi.advanceTimersByTimeAsync(60_000)
    expect(machine.writes()).toEqual([target(220), ...row.sent])
    const uncertainW = row.handback === 'reset' ? undefined : 220
    const last = { phase: 'ended', reason: row.reason, handback: row.handback, uncertainW }
    expect(changes.at(-1)).toMatchObject({ ...last, confirmedW: undefined })
    if (row.handback === 'reset') expect(machine).toMatchObject({ permitted: false, targetW: undefined })
    expect(changes.filter(({ phase }) => phase === 'ended')).toHaveLength(1)
    await connection.disconnect()
  })

  it('reports device targets without mistaking a late echo for a loss', async () => {
    const { status, session, changes, connection } = await active()
    status.notify(0x04)
    status.notify(0x08, 140, 0)
    status.notify(0x08)
    expect(changes).toHaveLength(1)
    expect(session.status).toMatchObject({ phase: 'active', confirmedW: 150, deviceW: 140 })
    await wait(2_900)
    status.notify(0x08, 153, 0) // Rounded by the trainer.
    await wait(60_000)
    expect(session.status).toMatchObject({ phase: 'active', deviceW: 153 })
    await connection.disconnect()
  })

  it('ends when the trainer keeps following another power', async () => {
    const { machine, status, session, connection } = await active()
    status.notify(0x08, 0x90, 1)
    await wait(2_000)
    status.notify(0x08, 0x90, 1) // Repeating it does not extend the time.
    await wait(999)
    expect(session.status).toMatchObject({ phase: 'active', deviceW: 400 })
    await wait(1)
    expect(session.status).toMatchObject({ phase: 'ended', reason: 'overridden', handback: 'reset' })
    expect(machine.writes()).toEqual([RESET])
    await connection.disconnect()
  })

  it('gives every new target time for its echo', async () => {
    const { machine, status, session, connection } = await active()
    await session.setTargetPower(200)
    status.notify(0x08, 150, 0)
    await wait(2_000)
    machine.delay = 2_000
    const outcome = session.setTargetPower(250)
    await wait(500)
    status.notify(0x08, 250, 0) // The echo comes before the answer.
    await wait(1_500)
    expect(await outcome).toEqual({ result: 'confirmed', targetW: 250 })
    await wait(10_000)
    expect(session.status).toMatchObject({ phase: 'active', confirmedW: 250 })
    machine.delay = 0
    await connection.disconnect()
  })

  it('ends when a target is no longer permitted', async () => {
    const { machine, session, connection } = await active()
    machine.permitted = false
    expect(await session.setTargetPower(180)).toEqual({ result: 'ended', reason: 'permission-lost' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(machine.log).toHaveLength(1)
    await connection.disconnect()
  })

  it('resets after a failed write, because the target may have arrived', async () => {
    const { machine, point, session, connection } = await active()
    point.writeValueWithResponse.mockRejectedValueOnce(
      new DOMException('GATT error', 'NotSupportedError'),
    )
    expect(await session.setTargetPower(180)).toEqual({ result: 'ended', reason: 'failed' })
    expect(await session.release()).toBe('reset')
    expect(machine.writes()).toEqual([RESET])
    await connection.disconnect()
  })

  it.each(['indication', 'write'])('cuts the link after a missing %s', async (kind) => {
    const { machine, point, session, changes, connection, gatt, lost } = await active()
    if (kind === 'write')
      point.writeValueWithResponse.mockImplementationOnce(() => new Promise(() => {}))
    else machine.replies.set(5, [null])
    const outcome = session.setTargetPower(230)
    await flush()
    expect(session.status).toMatchObject({ confirmedW: 150, requestedW: 230, uncertainW: 230 })
    lost.mockImplementation(() => expect(session.status.phase).toBe('ended'))
    await wait(kind === 'write' ? 30_000 : 10_000)
    expect(await outcome).toEqual({ result: 'ended', reason: 'timeout' })
    const last = { phase: 'ended', reason: 'timeout', handback: 'unconfirmed', uncertainW: 230 }
    expect(session.status).toMatchObject({ ...last, confirmedW: undefined })
    expect(changes.at(-1)).toEqual(session.status)
    expect(gatt.connected).toBe(false)
    expect(lost).toHaveBeenCalledOnce()
    machine.answer(5, 1)
    expect(session.status).toMatchObject(last)
    expect(machine.writes()).toEqual(kind === 'write' ? [] : [target(230)])
    const { activate } = connection.powerControl!
    await expect(activate({ ...press(), targetW: 100 })).rejects.toMatchObject({ code: 'disconnected' })
    const next = await connection.reconnect!(vi.fn(), vi.fn())
    machine.log.length = 0
    await wait(60_000)
    expect(machine.log).toEqual([])
    await next.powerControl!.activate({ ...press(), targetW: 100 })
    expect(machine.targetW).toBe(100)
    await next.disconnect()
  })

  it.each(['indication', 'write', 'answer to Reset'])(
    'turns off within three seconds without %s',
    async (kind) => {
      const { machine, point, session, gatt, lost } = await active()
      if (kind === 'write')
        point.writeValueWithResponse.mockImplementationOnce(() => new Promise(() => {}))
      else machine.replies.set(kind === 'indication' ? 5 : 1, [null])
      void session.setTargetPower(230)
      await wait(100)
      const handback = vi.fn()
      void session.release().then(handback)
      await wait(2_999)
      expect(handback).not.toHaveBeenCalled()
      expect(gatt.connected).toBe(true)
      await wait(1)
      expect(handback).toHaveBeenCalledWith('unconfirmed')
      expect(gatt.connected).toBe(false)
      expect(lost).toHaveBeenCalledOnce()
      expect(session.status).toMatchObject({ reason: 'released', uncertainW: 230 })
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('does not start Reset after the command in flight has timed out', async () => {
    const { machine, session, gatt } = await active()
    machine.replies.set(5, [null])
    void session.setTargetPower(230)
    await wait(9_000)
    const handback = session.release()
    await wait(1_000)
    expect(await handback).toBe('unconfirmed')
    expect(machine.writes()).toEqual([target(230)])
    expect(gatt.connected).toBe(false)
  })

  it('takes an acknowledgement during the hand-back into account', async () => {
    const { machine, session, connection } = await active()
    machine.replies.set(1, [4])
    machine.delay = 200
    void session.setTargetPower(230)
    await wait(100)
    const handback = session.release()
    await wait(1_000)
    expect(await handback).toBe('stopped')
    expect(session.status).toMatchObject({ confirmedW: undefined, uncertainW: 230 })
    await connection.disconnect()
  })

  it('releases through the caller signal and tolerates callbacks that release or throw', async () => {
    const { machine } = trainer()
    const connection = await connectTrainer(vi.fn(), vi.fn())
    const caller = new AbortController()
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const session = await connection.powerControl!.activate({
      ...press(),
      targetW: 100,
      signal: caller.signal,
      onChange: () => {
        void session.release()
        throw new Error('broken display')
      },
    })
    caller.abort()
    expect(await session.release()).toBe('reset')
    expect(session.status).toMatchObject({ phase: 'ended', reason: 'aborted' })
    expect(machine.writes()).toEqual([...turnedOn(100), RESET])
    quiet.mockRestore()
    await connection.disconnect()
  })
})

describe('highest possible target', () => {
  it('names the old target while a lower one is unanswered, and afterwards', async () => {
    const { machine, session, connection } = await active({}, 350)
    machine.replies.set(5, [null])
    void session.setTargetPower(80)
    await flush()
    expect(session.status).toMatchObject({ confirmedW: 350, requestedW: 80, uncertainW: 350 })
    await wait(10_000)
    expect(session.status).toMatchObject({ handback: 'unconfirmed', uncertainW: 350 })
    await connection.disconnect()
  })

  it('names the lower one once the trainer has confirmed it', async () => {
    const { machine, session, connection } = await active({}, 350)
    await session.setTargetPower(80)
    machine.replies.set(1, [4])
    expect(await session.release()).toBe('stopped')
    expect(session.status.uncertainW).toBe(80)
    await connection.disconnect()
  })

  it('includes a higher target that the trainer reports', async () => {
    const { machine, status, session, connection } = await active()
    machine.replies.set(1, [4])
    status.notify(0x08, 0x90, 1)
    await wait(3_000)
    expect(session.status).toMatchObject({ reason: 'overridden', handback: 'stopped', uncertainW: 400 })
    await connection.disconnect()
  })
})

describe('foreign targets', () => {
  it.each(['steady', 'alternating'])(
    'does not let frequent own targets hide %s foreign ones',
    async (kind) => {
      const { status, session, connection } = await active()
      const start = performance.now()
      let watts = 150
      while (session.status.phase === 'active' && performance.now() - start < 60_000) {
        status.notify(0x08, 0x90, 1)
        await wait(1_000)
        watts = 310 - watts
        await session.setTargetPower(watts)
        if (kind === 'alternating') status.notify(0x08, watts, 0)
        await wait(1_000)
      }
      expect(session.status).toMatchObject({ phase: 'ended', reason: 'overridden' })
      expect(performance.now() - start).toBeLessThanOrEqual(12_000)
      await connection.disconnect()
    },
  )

  it('tolerates a trainer that always reports the target before', async () => {
    const { status, session, connection } = await active()
    let before = 150
    for (let watts = 160; watts <= 400; watts += 10) {
      await session.setTargetPower(watts)
      status.notify(0x08, before & 0xff, before >> 8)
      before = watts
      await wait(2_000)
    }
    expect(session.status).toMatchObject({ phase: 'active', confirmedW: 400 })
    await connection.disconnect()
  })

  it.each([0x14, 0x15])('ends on status %i, a spin-down or a cadence target', async (op) => {
    const { machine, status, session, connection } = await active()
    status.notify(op, 1, 0)
    await flush()
    expect(session.status).toMatchObject({ reason: 'overridden', handback: 'reset' })
    expect(machine.writes()).toEqual([RESET])
    await connection.disconnect()
  })
})

describe('permission lost with an open target', () => {
  it('takes a new click once the old answer has arrived', async () => {
    const { machine, status, session, connection, gatt } = await active()
    machine.replies.set(5, [null])
    void session.setTargetPower(220)
    await flush()
    status.notify(0xff)
    const again = () => connection.powerControl!.activate({ ...press(), targetW: 100 })
    await expect(again()).rejects.toMatchObject({ code: 'busy' })
    machine.answer(5, 1)
    await flush()
    expect((await again()).status.confirmedW).toBe(100)
    expect(gatt.connected).toBe(true)
    await connection.disconnect()
  })

  it('asks for a new link if the answer never arrives', async () => {
    const { machine, status, session, connection } = await active()
    machine.replies.set(5, [null])
    void session.setTargetPower(220)
    await flush()
    status.notify(0xff)
    await wait(10_000)
    await expect(connection.powerControl!.activate({ ...press(), targetW: 100 })).rejects.toMatchObject({
      code: 'needs-reconnect',
    })
    expect(machine.writes()).toEqual([target(220)])
    await connection.disconnect()
  })
})

describe('random sequences', () => {
  /** Small seeded generator, so a failure can be repeated. */
  const dice = (seed: number) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 32
  }

  it('keeps its promises for 300 mixtures of delays, refusals, silence and aborts', async () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 300; seed++) {
      const random = dice(seed)
      const pick = <T>(...options: T[]) => options[Math.floor(random() * options.length)]
      const { machine, gatt, drop } = trainer()
      // What an earlier page load has left. Nobody here can know of it.
      Object.assign(machine, { targetW: 390, delay: pick(0, 50, 700) })
      const lost = vi.fn()
      const connection = await connectTrainer(vi.fn(), lost)
      const answers = () => Array.from({ length: 4 }, () => pick(1, 1, 1, 1, 1, 2, 4, 5, null, LOST))
      // An honest trainer: Success only for what it has done, so Success is left to the machine.
      for (const op of [0, 1, 5, 7, 8])
        machine.replies.set(
          op,
          answers().map((code) => (code === 1 ? undefined! : code)),
        )
      const caller = new AbortController()
      setTimeout(() => caller.abort(), pick(20, 300, 2_500, 20_000))
      if (random() < 0.1) setTimeout(drop, pick(100, 3_000))
      const changes: PowerSessionStatus[] = []
      const end = {
        handback: undefined as string | undefined,
        uncertainW: undefined as number | undefined,
      }
      const attempt = connection
        .powerControl!.activate({
          ...press(),
          targetW: 300,
          signal: caller.signal,
          onChange: (status) => changes.push(status),
        })
        .then(
          async (session) => {
            for (const watts of [80, 250, 120]) await session.setTargetPower(watts)
            await session.release()
            Object.assign(end, session.status)
          },
          (error) => Object.assign(end, error),
        )
      await wait(60_000)
      await attempt
      const context = `seed ${seed}, ${end.handback}, ${JSON.stringify(machine.writes())}`
      const sent = machine.writes()
      const started = sent.findIndex(([op]) => op === 7)
      seen.add(end.handback!)
      if (started >= 0) expect(sent.slice(0, started), context).toEqual(CLEAR)
      else expect(sent, context).not.toContainEqual(STOP)
      if (end.handback === 'reset') expect(machine.targetW, context).toBeUndefined()
      else if (started >= 0 && machine.targetW !== undefined)
        expect(end.uncertainW, context).toBeGreaterThanOrEqual(machine.targetW)
      if (end.handback === 'unconfirmed') expect(gatt.connected, context).toBe(false)
      expect(changes.filter(({ phase }) => phase === 'ended').length, context).toBeLessThanOrEqual(1)
      await wait(60_000)
      expect(machine.writes(), context).toEqual(sent)
      await connection.disconnect()
      expect(lost, context).toHaveBeenCalledOnce()
      expect(vi.getTimerCount(), context).toBe(0)
    }
    expect([...seen].sort()).toEqual(['not-held', 'not-needed', 'reset', 'stopped', 'unconfirmed'])
  })
})

describe('end of the link', () => {
  it('drops everything on a loss and stays off after a reconnect', async () => {
    const { machine, session, connection, changes, lost, drop, status, point } = await active()
    machine.delay = 300
    const outcomes = [session.setTargetPower(200), session.setTargetPower(210)]
    await vi.advanceTimersByTimeAsync(100)
    lost.mockImplementation(() => expect(session.status.phase).toBe('ended'))
    drop()
    const ended = { result: 'ended', reason: 'disconnected' }
    expect(await Promise.all(outcomes)).toEqual([ended, ended])
    expect(changes.at(-1)).toMatchObject({ phase: 'ended', handback: 'unconfirmed' })
    expect(lost).toHaveBeenCalledOnce()
    const next = await connection.reconnect!(vi.fn(), vi.fn())
    status.notify(0x08, 1, 0)
    point.notify(0x80, 5, 1)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(machine.writes()).toEqual([target(200)])
    expect(session.status).toMatchObject({ uncertainW: 200, deviceW: undefined })
    await next.disconnect()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('returns control before an intended disconnect and mutes late measurements', async () => {
    const { machine, connection, session, gatt, bike, data, lost } = await active()
    machine.delay = 200
    const done = connection.disconnect()
    bike.notify(0x41, 0, 99, 0)
    expect(gatt.connected).toBe(true)
    await vi.advanceTimersByTimeAsync(200)
    await done
    expect(machine.writes()).toEqual([RESET])
    expect(gatt.connected).toBe(false)
    expect(session.status).toMatchObject({ reason: 'disconnected', handback: 'reset' })
    expect(data).not.toHaveBeenCalled()
    expect(lost).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('disconnects after three seconds even if the trainer does not answer', async () => {
    const { machine, connection, session, gatt } = await active()
    machine.replies.set(1, [null])
    const done = connection.disconnect()
    await vi.advanceTimersByTimeAsync(2900)
    expect(gatt.connected).toBe(true)
    await vi.advanceTimersByTimeAsync(100)
    await done
    expect(gatt.connected).toBe(false)
    expect(session.status).toMatchObject({ phase: 'ended', handback: 'unconfirmed' })
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['a loss', 'the time limit'])(
    'ends the session before onDisconnect, with %s during the hand-back',
    async (cause) => {
      const { machine, session, lost, drop, connection } = await active()
      machine.replies.set(1, [null])
      const phases: string[] = []
      lost.mockImplementation(() => phases.push(session.status.phase))
      const handback = session.release()
      await wait(100)
      expect(session.status.phase).toBe('releasing')
      if (cause === 'a loss') drop()
      else {
        const done = connection.disconnect()
        await wait(2_900) // The time already spent counts.
        await done
      }
      expect(await handback).toBe('unconfirmed')
      expect(phases).toEqual(['ended'])
      expect(session.status).toMatchObject({ reason: 'released', uncertainW: 150 })
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('ends everything once when all ways out are taken together', async () => {
    const { machine, session, connection, caller, changes, lost } = await active()
    machine.delay = 100
    void session.setTargetPower(200)
    void session.setTargetPower(210)
    caller.abort()
    void session.release()
    const done = [connection.disconnect(), connection.disconnect()]
    await wait(5_000)
    await Promise.all(done)
    expect(machine.writes()).toEqual([RESET])
    expect(changes.filter(({ phase }) => phase === 'ended')).toHaveLength(1)
    expect(lost).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('offers no control for a plain power meter', async () => {
    const { bike } = trainer()
    bike.startNotifications.mockRejectedValueOnce(new DOMException('Denied', 'NotSupportedError'))
    const connection = await connectTrainer(vi.fn(), vi.fn())
    expect(connection.protocol).toBe('CPS')
    expect(connection.powerControl).toBeUndefined()
    await connection.disconnect()
  })
})

describe('proof of a Reset', () => {
  it('labels a trainer the same on every link, and differently from another one', async () => {
    const { drop } = trainer()
    const first = await connectTrainer(vi.fn(), vi.fn())
    drop()
    const again = await first.reconnect!(vi.fn(), vi.fn())
    trainer()
    const other = await connectTrainer(vi.fn(), vi.fn())
    expect(first.powerControl!.trainer).toBeTypeOf('symbol')
    expect(again.powerControl!.trainer).toBe(first.powerControl!.trainer)
    expect(other.powerControl!.trainer).not.toBe(first.powerControl!.trainer)
    await again.disconnect()
    await other.disconnect()
  })

  it('reports only a confirmed Reset, even if the attempt ended before the answer', async () => {
    const { machine } = trainer()
    const { powerControl, disconnect } = await connectTrainer(vi.fn(), vi.fn())
    const onReset = vi.fn()
    machine.replies.set(1, [2, null])
    const attempt = () => powerControl!.activate({ ...press(), targetW: 80, onReset })
    await expect(attempt()).rejects.toMatchObject({ code: 'failed' })
    expect(onReset).not.toHaveBeenCalled()
    const caller = new AbortController()
    const late = expect(
      powerControl!.activate({ ...press(), signal: caller.signal, targetW: 80, onReset }),
    ).rejects.toMatchObject({ code: 'aborted', handback: 'not-needed' })
    await flush()
    caller.abort()
    await wait(3_000)
    await late
    expect(onReset).not.toHaveBeenCalled()
    machine.answer(1, 1)
    await flush()
    expect(onReset).toHaveBeenCalledOnce()
    await disconnect()
  })
})

/** The bridge of the app on top of the simulated trainer, without any mock in between. */
describe('warning about a target left behind, per trainer', () => {
  const engage = async (drive: TrainerDrive, cap = 200) => {
    await drive.inspect()
    const event = click()
    const atMs = performance.now()
    drive.measure({ atMs, activeSeconds: 0, connected: true, riding: true, powerW: 120 })
    expect(drive.activate(event, drive.view!.section, cap, atMs)).toBeUndefined()
    await flush()
  }
  const plan = (watts: number) => ({ main: { goal: { kind: 'power' as const, watts } } })
  /** The app attaches every link like this. */
  const attach = async (drive: TrainerDrive, open: () => ReturnType<typeof connectTrainer>) => {
    const connection = await open()
    drive.connect(connection.powerControl)
    return connection
  }
  /** Trainer A holds 150 W after a radio loss. */
  async function lostAt150() {
    const rig = trainer()
    const drive = new TrainerDrive(vi.fn())
    const lost = () => drive.connect(undefined)
    const connection = await attach(drive, () => connectTrainer(vi.fn(), lost))
    drive.prepare(plan(150))
    await engage(drive)
    expect(drive.view!.confirmed?.watts).toBe(150)
    rig.drop()
    await flush()
    expect(rig.machine.targetW).toBe(150)
    return { ...rig, drive, again: () => attach(drive, () => connection.reconnect!(vi.fn(), lost)) }
  }

  it('names the lost link as the reason and drops the message on the new one', async () => {
    const { drive, again, machine } = await lostAt150()
    expect(drive.view!.control).toEqual({ on: false, reason: 'disconnected' })
    expect(drive.error).toBe('Die Verbindung zur Rolle ist beendet.')
    expect(drive.uncertainTargets).toEqual([{ watts: 150, connected: false, latest: true }])
    machine.log.length = 0
    const connection = await again()
    await drive.inspect()
    expect(drive.error).toBeUndefined()
    expect(drive.handback).toBeUndefined()
    expect(drive.uncertainTargets).toEqual([{ watts: 150, connected: true, latest: true }])
    expect(drive.view!.control.on).toBe(false)
    expect(machine.log).toEqual([]) // Only a new click may write.
    await engage(drive)
    expect(drive.view!.confirmed?.watts).toBe(150)
    expect(drive.uncertainW).toBeUndefined()
    await connection.disconnect()
  })

  it('keeps the warning of trainer A while B is controlled and released', async () => {
    const { drive, again, machine: a } = await lostAt150()
    const { machine: b } = trainer()
    const other = await attach(drive, () => connectTrainer(vi.fn(), () => drive.connect(undefined)))
    drive.prepare(plan(120))
    await engage(drive)
    expect(b.targetW).toBe(120)
    expect(a.targetW).toBe(150)
    expect(drive.uncertainW).toBe(150)
    expect(drive.uncertainTargets).toEqual([{ watts: 150, connected: false, latest: false }])
    drive.stop()
    await flush()
    expect(drive.handback).toBe('reset')
    expect(drive.uncertainW).toBe(150)
    await other.disconnect()
    const back = await again()
    await engage(drive)
    expect(a.targetW).toBe(120)
    expect(drive.uncertainW).toBeUndefined()
    await back.disconnect()
  })

  it('does not claim to know the trainer behind a paired CPS link, until its own link is back', async () => {
    const { drive, again, machine: a, bike } = await lostAt150()
    a.log.length = 0
    // The very same trainer, this time without FTMS.
    bike.startNotifications.mockRejectedValueOnce(new DOMException('Denied', 'NotSupportedError'))
    const reading = await connectTrainer(vi.fn(), () => drive.connect(undefined))
    expect(reading.protocol).toBe('CPS')
    drive.pair(reading.powerControl)
    expect(drive.error).toBeUndefined()
    expect(drive.handback).toBe('unconfirmed')
    expect(drive.uncertainTargets).toStrictEqual([{ watts: 150, connected: false, latest: undefined }])
    await reading.disconnect()
    expect(drive.uncertainTargets).toStrictEqual([{ watts: 150, connected: false, latest: undefined }])
    expect(a.log).toEqual([])
    const back = await again()
    expect(drive.uncertainTargets).toStrictEqual([{ watts: 150, connected: true, latest: true }])
    await engage(drive)
    expect(drive.uncertainTargets).toEqual([])
    await back.disconnect()
  })

  it('warns until the Reset is confirmed, then stops even if the activation fails', async () => {
    const { machine, status } = trainer()
    const drive = new TrainerDrive(vi.fn())
    const connection = await attach(drive, () => connectTrainer(vi.fn(), vi.fn()))
    drive.prepare(plan(150))
    await engage(drive)
    status.notify(0xff)
    await flush()
    expect(drive.uncertainW).toBe(150)

    machine.replies.set(1, [2]) // Refused: nothing is proven.
    await engage(drive)
    expect(drive.uncertainW).toBe(150)

    machine.replies.set(1, [null]) // Pending, then confirmed. The second request is refused.
    machine.replies.set(0, [LOST, 5])
    await engage(drive)
    machine.answer(0, 1)
    await flush()
    expect(machine.writes().at(-1)).toEqual(RESET)
    expect(drive.uncertainW).toBe(150)
    machine.targetW = undefined
    machine.answer(1, 1)
    await flush()
    expect(drive.view!.control.on).toBe(false)
    expect(drive.handback).toBe('not-held')
    expect(drive.uncertainW).toBeUndefined()
    await connection.disconnect()
  })
})
