/// <reference types="web-bluetooth" />

import { t } from '../i18n'
import type { TrainerFeatures } from './features'

// FTMS 1.0.1 §4.14 Supported Power Range, §4.16 Control Point, §4.17 Status.
const FTMS = 0x1826
const POWER_RANGE = 0x2ad8
const CONTROL_POINT = 0x2ad9
const MACHINE_STATUS = 0x2ada

const REQUEST_CONTROL = 0x00
const RESET = 0x01
const SET_TARGET_POWER = 0x05
const START_OR_RESUME = 0x07
const STOP_OR_PAUSE = 0x08
const RESPONSE = 0x80

const SUCCESS = 0x01
const NOT_SUPPORTED = 0x02
const INVALID_PARAMETER = 0x03
const OPERATION_FAILED = 0x04
const NOT_PERMITTED = 0x05

const LOOKUP_TIMEOUT_MS = 8_000
/** ATT transaction time. The first access can also wait for a pairing dialog of the OS. */
const ACCESS_TIMEOUT_MS = 30_000
/** Stricter than the 30 s of FTMP §4.4.14.3. The rider should not wait that long for an answer. */
const INDICATION_TIMEOUT_MS = 10_000
/** From the click to the last command that turns control on. Later, it takes a new click. */
const ACTIVATION_TIMEOUT_MS = 8_000
/** For the whole hand-back, including the command still in flight. Then the link is cut. */
const HANDBACK_TIMEOUT_MS = 3_000
/** How long the trainer may report another target. Covers late echoes of our own targets. */
const FOREIGN_TARGET_MS = 3_000
const FOREIGN_TARGET_TOLERANCE_W = 5
/** The same in total, however often we send new targets in the meantime. */
const FOREIGN_TARGET_TOTAL_MS = 10_000
/** Highest target to turn control on with. Later targets only follow the range of the trainer. */
export const FIRST_TARGET_LIMIT_W = 400

/** Whole watts. Both limits are on the grid of `stepW`. */
export type PowerRange = { minW: number; maxW: number; stepW: number }

export type ReadOnlyReason =
  | 'not-declared' // Feature bit 3 is off.
  | 'no-power-range'
  | 'no-control-point'
  | 'no-status' // Without it, a lost permission would go unnoticed.
  | 'no-answer'
  | 'disconnected'

export type PowerSupport =
  { supported: true; range: PowerRange } | { supported: false; reason: ReadOnlyReason }

export type EndReason =
  | 'released'
  | 'aborted'
  | 'expired' // Turning control on took too long. Never the reason of a running session.
  | 'permission-lost'
  | 'stopped-on-device'
  | 'reset-on-device'
  | 'overridden' // The trainer reports another kind of target or, for a while, another power.
  | 'timeout'
  | 'failed'
  | 'disconnected'

/** What is known about the resistance after control ended.
 * - `reset`: the trainer confirmed Reset, which also returns the permission.
 * - `stopped`: Reset was refused, but Stop was confirmed. The target can apply again.
 * - `not-held`: the trainer refused or withdrew the permission.
 * - `not-needed`: neither Start nor a target had been written. The link stays open.
 * - `unconfirmed`: unknown. The last target can still apply. The link is closed by then.
 * After `stopped` and `unconfirmed`, `activate` needs a new link. */
export type Handback = 'reset' | 'stopped' | 'not-held' | 'not-needed' | 'unconfirmed'

export type PowerSessionStatus = {
  phase: 'active' | 'releasing' | 'ended'
  /** Last target the trainer acknowledged. Not a measurement. Empty once control has ended. */
  confirmedW?: number
  /** Sent or waiting, not yet acknowledged. */
  requestedW?: number
  /** Highest target that may apply without proof. While a target is unanswered, that is the
   * higher one of it and the target before. After an end other than `reset`, it is the highest
   * one that may be left behind, even by an earlier link. Stays in the last status. */
  uncertainW?: number
  /** Last target reported by the trainer itself. Can lag behind or differ. */
  deviceW?: number
  reason?: EndReason
  handback?: Handback
}

export type TargetOutcome =
  | { result: 'confirmed'; targetW: number }
  /** Never sent, because a newer target replaced it. */
  | { result: 'superseded' }
  /** The session goes on with the previous target. */
  | { result: 'rejected'; cause: 'invalid-target' | 'invalid-parameter' | 'operation-failed' }
  | { result: 'ended'; reason: EndReason }

export interface PowerSession {
  readonly range: PowerRange
  readonly status: PowerSessionStatus
  /** Fits the target to the range, refuses one above it. Never throws. One command is in flight, the newest waits. */
  setTargetPower(watts: number): Promise<TargetOutcome>
  /** Idempotent. The session is over at once, the promise reports how the trainer answered.
   * Settles within three seconds. Without an answer by then, the link is cut. */
  release(): Promise<Handback>
}

export type ActivationOptions = {
  /** The native, trusted `click` that turns control on (`event.nativeEvent` in React).
   * Every event counts once, and only if it is newer than the link and the previous session. */
  event: Event
  /** At most `FIRST_TARGET_LIMIT_W` and the maximum of the trainer. */
  targetW: number
  /** Aborting it at any time ends control like `release`, also while it is being turned on. */
  signal: AbortSignal
  /** Every change after activation, the last one with phase `ended`. */
  onChange?: (status: PowerSessionStatus) => void
  /** The trainer confirmed a Reset of this attempt, so no earlier target applies any more.
   * Can come before a failure of `activate`, and even after it if the answer was late. */
  onReset?: () => void
}

export interface PowerControl {
  /** Tells trainers apart. The same for every link to one trainer until the page is reloaded.
   * Only a label for reports: it carries no permission and must not be stored. */
  readonly trainer?: symbol
  /** Reads only. Neither writes nor subscribes. */
  inspect(): Promise<PowerSupport>
  /** Call directly from the click that turns control on. Rejects with PowerControlError,
   * once it is known what became of the commands already written. */
  activate(options: ActivationOptions): Promise<PowerSession>
}

export type PowerControlErrorCode =
  'needs-gesture' | 'busy' | 'invalid-target' | 'unsupported' | 'denied' | 'needs-reconnect' | EndReason

const messages: Record<PowerControlErrorCode, string> = {
  'needs-gesture': t(
    'Die Wattsteuerung lässt sich nur mit einem eigenen, neuen Klick einschalten.',
    'Power control can only be turned on with a separate, new click.',
  ),
  busy: t(
    'Die Wattsteuerung ist schon aktiv oder wird gerade umgeschaltet.',
    'Power control is already active or being switched.',
  ),
  'invalid-target': t('Diese Zielleistung ist ungültig.', 'This target power is invalid.'),
  unsupported: t(
    'Diese Rolle lässt sich nicht nach Zielwatt steuern. Die Messwerte laufen weiter.',
    'This trainer cannot be controlled by target power. Readings continue.',
  ),
  denied: t(
    'Die Rolle gibt die Steuerung nicht frei. Trenne andere Trainings-Apps.',
    'The trainer does not grant control. Disconnect other training apps.',
  ),
  'needs-reconnect': t(
    'Die Rolle hat den letzten Befehl nicht sicher bestätigt. Trenne sie und verbinde sie neu.',
    'The trainer did not reliably confirm the last command. Disconnect and reconnect it.',
  ),
  released: t('Die Wattsteuerung wurde ausgeschaltet.', 'Power control has been turned off.'),
  aborted: t(
    'Das Einschalten der Wattsteuerung wurde abgebrochen.',
    'Turning on power control was cancelled.',
  ),
  expired: t(
    'Das Einschalten der Wattsteuerung hat zu lange gedauert. Versuche es erneut.',
    'Turning on power control took too long. Try again.',
  ),
  'permission-lost': t('Die Rolle hat die Steuerung entzogen.', 'The trainer withdrew control.'),
  'stopped-on-device': t(
    'Die Steuerung wurde an der Rolle angehalten.',
    'Control was stopped at the trainer.',
  ),
  'reset-on-device': t('Die Rolle wurde zurückgesetzt.', 'The trainer was reset.'),
  overridden: t(
    'Die Rolle folgt jetzt einer anderen Vorgabe.',
    'The trainer now follows a different target.',
  ),
  timeout: t('Die Rolle antwortet nicht.', 'The trainer does not respond.'),
  failed: t('Die Rolle hat den Befehl nicht angenommen.', 'The trainer did not accept the command.'),
  disconnected: t('Die Verbindung zur Rolle ist beendet.', 'The connection to the trainer has ended.'),
}

export class PowerControlError extends Error {
  readonly code: PowerControlErrorCode
  /** Only for `unsupported`. */
  readonly readOnly?: ReadOnlyReason
  /** Set if the attempt got far enough to need cleaning up. */
  readonly handback?: Handback
  /** A target that may still apply, see PowerSessionStatus. */
  readonly uncertainW?: number
  constructor(
    code: PowerControlErrorCode,
    more: {
      readOnly?: ReadOnlyReason
      handback?: Handback
      uncertainW?: number
      cause?: unknown
    } = {},
  ) {
    const cut = more.handback === 'unconfirmed' && code !== 'disconnected'
    super(
      messages[code] +
        (cut
          ? t(
              ' Die Verbindung wurde getrennt. Verbinde die Rolle neu.',
              ' The connection was closed. Reconnect the trainer.',
            )
          : ''),
      {
        cause: more.cause,
      },
    )
    this.name = 'PowerControlError'
    this.code = code
    this.readOnly = more.readOnly
    this.handback = more.handback
    this.uncertainW = more.uncertainW
  }
}

/** sint16 minimum, sint16 maximum, uint16 minimum increment, all in watts. */
export function parsePowerRange(data: DataView): PowerRange | undefined {
  if (data.byteLength !== 6) return
  const low = data.getInt16(0, true)
  const high = data.getInt16(2, true)
  const stepW = data.getUint16(4, true) || 1
  const minW = low < 0 ? low + Math.ceil(-low / stepW) * stepW : low
  const maxW = low + Math.floor((high - low) / stepW) * stepW
  if (maxW <= 0 || minW > maxW) return
  return { minW, maxW, stepW }
}

/** Nearest supported target. Undefined if negative, not finite or above the maximum. */
export function fitTargetPower({ minW, maxW, stepW }: PowerRange, watts: number) {
  if (!(watts >= 0 && watts <= maxW)) return
  return minW + Math.round((Math.max(minW, watts) - minW) / stepW) * stepW
}

type FaultKind = 'timeout' | 'disconnected' | 'access' | 'skipped'
class Fault extends Error {
  readonly kind: FaultKind
  constructor(kind: FaultKind, cause?: unknown) {
    super(kind, { cause })
    this.kind = kind
  }
}

type Link = {
  server: BluetoothRemoteGATTServer
  /** Aborted when the GATT session ends. */
  signal: AbortSignal
  /** Runs one GATT operation at a time, shared with the optional reads of the connection. */
  gatt: <T>(work: () => Promise<T>) => Promise<T>
  readFeatures: () => Promise<TrainerFeatures | undefined>
  /** Ends the GATT session at once. Aborts `signal` before the app hears of it. */
  disconnect: () => void
}

type Lease = {
  end(reason: EndReason): Promise<Handback>
  /** The link is gone. Completes the session before it returns. */
  lost(): void
  notice(status: DataView): void
}

/** Across all links, so one click cannot turn control on twice. */
const usedClicks = new WeakSet<Event>()

/** Highest target that may be left in a trainer, across its links. Only for the report.
 * Every activation clears the trainer first, since a reload or another app leaves no trace here. */
const leftBehind = new WeakMap<BluetoothRemoteGATTServer, number>()

/** One label per trainer, see PowerControl. The browser keeps one server object per device. */
const labels = new WeakMap<BluetoothRemoteGATTServer, symbol>()
function labelOf(server: BluetoothRemoteGATTServer) {
  const label = labels.get(server) ?? Symbol('trainer')
  labels.set(server, label)
  return label
}

const highest = (...watts: (number | undefined)[]) => {
  const known = watts.filter((value) => value !== undefined)
  return known.length ? Math.max(...known) : undefined
}

/** Target power for one GATT session. Nothing here writes before `activate`.
 * A new link starts with a new object, so no permission or target survives a reconnect. */
export function createPowerControl({ server, signal, gatt, readFeatures, disconnect }: Link) {
  let known: PowerSupport | undefined
  let probing: Promise<PowerSupport> | undefined
  let point: BluetoothRemoteGATTCharacteristic | undefined
  let status: BluetoothRemoteGATTCharacteristic | undefined
  const subscriptions = new Map<BluetoothRemoteGATTCharacteristic, Promise<unknown>>()
  let current: Lease | undefined
  let waiting: { op: number; answer: (code: number) => void } | undefined
  let lane: Promise<unknown> = Promise.resolve()
  // FTMP §4.4.14.3: after a timeout, no new procedure until a new link is established.
  // This also keeps a late answer from acknowledging a newer command.
  let unusable = false
  // The trainer kept or may resume the last target. Another Start could bring it back.
  let leftover = false
  /** `refused` and `returned` only if the trainer itself said so. */
  let permission: 'unknown' | 'held' | 'refused' | 'returned' = 'unknown'
  // A click before this moment meant something else, such as connecting or turning control off.
  let clicksFrom = performance.now()

  signal.addEventListener('abort', () => current?.lost(), { once: true })

  function within<T>(work: Promise<T>, ms: number) {
    return new Promise<T>((resolve, reject) => {
      const settle = (done: () => void) => {
        clearTimeout(timer)
        signal.removeEventListener('abort', gone)
        done()
      }
      const gone = () => settle(() => reject(new Fault('disconnected')))
      const timer = setTimeout(() => settle(() => reject(new Fault('timeout'))), ms)
      signal.addEventListener('abort', gone, { once: true })
      work.then(
        (value) => settle(() => resolve(value)),
        (cause) => settle(() => reject(cause instanceof Fault ? cause : new Fault('access', cause))),
      )
      if (signal.aborted) gone()
    })
  }

  function access<T>(work: () => Promise<T>, ms: number, permitted = () => true) {
    let expired = false
    const task = gatt(async () => {
      if (expired || signal.aborted || !permitted()) throw new Fault('skipped')
      return work()
    })
    return within(task, ms).finally(() => {
      expired = true
    })
  }

  /** One control point procedure at a time, from the write to its indication. */
  function procedure(bytes: number[], permitted: () => boolean) {
    const turn = lane.then(async () => {
      if (signal.aborted) throw new Fault('disconnected')
      if (unusable) throw new Fault('timeout')
      const [op] = bytes
      let sent = false
      let answer!: (code: number) => void
      const indication = new Promise<number>((resolve) => {
        answer = resolve
      })
      try {
        const write = () => {
          sent = true
          waiting = { op, answer }
          if (op === REQUEST_CONTROL) permission = 'unknown'
          return point!.writeValueWithResponse(Uint8Array.from(bytes))
        }
        // The indication can arrive before the browser settles the write. It proves the arrival.
        const code = await Promise.race([
          indication,
          access(write, ACCESS_TIMEOUT_MS, permitted).then(() =>
            within(indication, INDICATION_TIMEOUT_MS),
          ),
        ])
        if (op === REQUEST_CONTROL) permission = code === SUCCESS ? 'held' : 'refused'
        else if (code === NOT_PERMITTED) permission = 'refused'
        else if (op === RESET && code === SUCCESS) {
          permission = 'returned'
          leftBehind.delete(server)
        }
        return code
      } catch (cause) {
        if (sent && cause instanceof Fault && cause.kind === 'timeout') unusable = true
        throw cause
      } finally {
        waiting = undefined
      }
    })
    lane = turn.catch(() => {})
    return turn
  }

  const onIndication = () => {
    const data = point?.value
    if (!data || data.byteLength < 3 || data.getUint8(0) !== RESPONSE) return
    if (waiting && waiting.op === data.getUint8(1)) waiting.answer(data.getUint8(2))
  }
  const onStatus = () => {
    if (status?.value?.byteLength) current?.notice(status.value)
  }

  /** A subscription outlives an aborted activation, for instance during a pairing dialog.
   * The next one joins it instead of starting a second GATT operation. */
  function subscribe(characteristic: BluetoothRemoteGATTCharacteristic, listener: () => void) {
    const known = subscriptions.get(characteristic)
    if (known) return known
    characteristic.addEventListener('characteristicvaluechanged', listener, { signal })
    const start = () => characteristic.startNotifications()
    const started = access(start, ACCESS_TIMEOUT_MS, () => !!current)
    subscriptions.set(characteristic, started)
    started.catch(() => subscriptions.delete(characteristic))
    return started
  }

  async function probe(): Promise<PowerSupport> {
    const readOnly = (reason: ReadOnlyReason): PowerSupport => ({ supported: false, reason })
    const features = await readFeatures()
    if (signal.aborted) return readOnly('disconnected')
    if (!features) return readOnly('no-answer')
    if (!features.powerTarget) return (known = readOnly('not-declared'))
    let missing: ReadOnlyReason = 'no-control-point'
    try {
      const service = await access(() => server.getPrimaryService(FTMS), LOOKUP_TIMEOUT_MS)
      const find = (id: number) => access(() => service.getCharacteristic(id), LOOKUP_TIMEOUT_MS)
      const control = await find(CONTROL_POINT)
      if (!control.properties.write || !control.properties.indicate) return (known = readOnly(missing))
      missing = 'no-status'
      const machine = await find(MACHINE_STATUS)
      if (!machine.properties.notify) return (known = readOnly(missing))
      missing = 'no-power-range'
      const limits = await find(POWER_RANGE)
      const range = parsePowerRange(await access(() => limits.readValue(), LOOKUP_TIMEOUT_MS))
      if (!range) return (known = readOnly(missing))
      point = control
      status = machine
      return (known = { supported: true, range })
    } catch (fault) {
      if (signal.aborted) return readOnly('disconnected')
      const { cause } = fault as Fault
      if (cause instanceof Error && cause.name === 'NotFoundError') return (known = readOnly(missing))
      return readOnly('no-answer') // Not kept, so a later look can succeed.
    }
  }

  function inspect(): Promise<PowerSupport> {
    if (signal.aborted) return Promise.resolve({ supported: false, reason: 'disconnected' })
    if (known) return Promise.resolve(known)
    return (probing ??= probe().finally(() => {
      probing = undefined
    }))
  }

  async function activate(options: ActivationOptions) {
    const { event, targetW, signal: caller, onChange, onReset } = options
    // All of this runs before the first await. Connect, resume or timer code has no such click.
    const isClick = event instanceof Event && event.isTrusted && event.type === 'click'
    if (!isClick || usedClicks.has(event) || !(event.timeStamp > clicksFrom))
      throw new PowerControlError('needs-gesture')
    usedClicks.add(event)
    if (!globalThis.navigator?.userActivation?.isActive) throw new PowerControlError('needs-gesture')
    if (signal.aborted) throw new PowerControlError('disconnected')
    if (caller.aborted) throw new PowerControlError('aborted')
    // A command can outlive its session, for instance in a pairing dialog or after a lost permission.
    if (current || waiting) throw new PowerControlError('busy')
    if (unusable || leftover) throw new PowerControlError('needs-reconnect')
    if (!(targetW >= 0 && targetW <= FIRST_TARGET_LIMIT_W)) throw new PowerControlError('invalid-target')
    const deadline = event.timeStamp + ACTIVATION_TIMEOUT_MS
    if (performance.now() >= deadline) throw new PowerControlError('expired')

    type Job = { targetW: number; done: (outcome: TargetOutcome) => void }
    let phase: 'activating' | PowerSessionStatus['phase'] = 'activating'
    let written = false // From here on, the trainer may consider us in control.
    let applied = false // From here on, a target may apply because of us.
    let granted = false
    let resetRefused = false
    let confirmedW: number | undefined
    let previousW: number | undefined // Confirmed before `confirmedW`.
    let pendingW: number | undefined // Written, and its effect is not known.
    let leftW: number | undefined // Only once control has ended.
    let deviceW: number | undefined
    let toleranceW = FOREIGN_TARGET_TOLERANCE_W
    let reason: EndReason | undefined
    let handback: Handback | undefined
    let sending: Job | undefined
    let queued: Job | undefined
    let handbackTimer: ReturnType<typeof setTimeout> | undefined
    let foreignTimer: ReturnType<typeof setTimeout> | undefined // Set while the report differs.
    let foreignSince: number | undefined // First report of a target that is none of ours.
    let followingSince: number | undefined // Empty while such a target is the latest report.
    let settle!: (result: Handback) => void
    const over = new Promise<Handback>((resolve) => {
      settle = resolve
    })

    /** The highest target that can apply right now, as far as we know. */
    const possibleW = () =>
      highest(confirmedW, pendingW, foreignTimer && deviceW, leftBehind.get(server))
    const snapshot = (): PowerSessionStatus => ({
      phase: phase === 'activating' ? 'active' : phase,
      confirmedW,
      requestedW: (queued ?? sending)?.targetW,
      uncertainW: phase === 'ended' ? leftW : pendingW === undefined ? undefined : possibleW(),
      deviceW,
      reason,
      handback,
    })
    let announced = false
    const emit = () => {
      if (!announced) return
      try {
        onChange?.(snapshot())
      } catch (error) {
        // A broken display must not keep the trainer from being released.
        console.error(error)
      }
    }

    /** Reports the proof on its own, since the attempt can fail or end before the answer. */
    async function reset(permitted: () => boolean) {
      const code = await procedure([RESET], permitted)
      if (code === SUCCESS) {
        try {
          onReset?.()
        } catch (error) {
          console.error(error)
        }
      }
      return code
    }

    async function giveBack(): Promise<Handback> {
      // The link can outlive this session. Nothing may be written once the result is out.
      const permitted = () => phase !== 'ended'
      await lane // Its answer decides whether there is a permission to return.
      if (permission === 'returned') return 'reset'
      if (permission === 'refused') return 'not-held'
      // Without a grant, Reset or Stop could only hit the session of another app.
      if (permission === 'unknown' || resetRefused) return 'not-needed'
      try {
        const code = await reset(permitted)
        if (code === SUCCESS) return 'reset'
        if (code === NOT_PERMITTED) return 'not-held'
      } catch (fault) {
        if ((fault as Fault).kind !== 'access') return 'unconfirmed'
      }
      if (!applied) return 'not-needed'
      try {
        const code = await procedure([STOP_OR_PAUSE, 0x01], permitted)
        return code === SUCCESS ? 'stopped' : 'unconfirmed'
      } catch {
        return 'unconfirmed'
      }
    }

    /** First step of every end. False if control was already ending. */
    function begin(why: EndReason) {
      if (reason) return false
      reason = why
      phase = 'releasing'
      clearTimeout(activationTimer)
      clearTimeout(foreignTimer)
      caller.removeEventListener('abort', abort)
      for (const job of [sending, queued]) job?.done({ result: 'ended', reason })
      sending = queued = undefined
      return true
    }

    /** Last step of every end. The first result counts. */
    function finish(result: Handback) {
      if (phase === 'ended') return
      clearTimeout(handbackTimer)
      handback = result
      phase = 'ended'
      if (result === 'reset') leftBehind.delete(server)
      else leftW = possibleW()
      if (leftW !== undefined) leftBehind.set(server, leftW)
      confirmedW = undefined
      if (result === 'stopped' || result === 'unconfirmed') leftover = true
      clicksFrom = performance.now()
      current = undefined
      settle(result)
      emit()
    }

    /** The last resort against a target that keeps applying: the permission ends with the link.
     * If no target can apply because of us, the measurements are worth more than the permission. */
    function giveUp() {
      if (!applied) return finish('not-needed')
      try {
        disconnect() // Calls `lost` before the app hears of the disconnect.
      } catch (error) {
        console.error(error)
      }
      finish('unconfirmed')
    }

    function end(why: EndReason): Promise<Handback> {
      // `begin` comes before any callback, which may itself call release.
      if (!begin(why)) return over
      if (!written) finish('not-needed')
      else if (permission === 'refused') finish('not-held')
      else {
        handbackTimer = setTimeout(giveUp, HANDBACK_TIMEOUT_MS)
        void giveBack().then((result) => (result === 'unconfirmed' ? giveUp() : finish(result)))
        emit()
      }
      return over
    }
    const abort = () => void end('aborted')
    const expire = () => void end('expired')

    const deviceFollows = (watts: number | undefined) =>
      watts !== undefined && deviceW !== undefined && Math.abs(watts - deviceW) <= toleranceW
    function watchDevice() {
      clearTimeout(foreignTimer)
      let ms = FOREIGN_TARGET_MS
      if (foreignSince !== undefined && followingSince === undefined)
        ms = Math.min(ms, Math.max(0, foreignSince + FOREIGN_TARGET_TOTAL_MS - performance.now()))
      foreignTimer = setTimeout(() => {
        if (!deviceFollows(pendingW)) return void end('overridden')
        // Our own target, still waiting for its answer. That has its own timeout.
        followingSince ??= performance.now()
        watchDevice()
      }, ms)
    }
    function trustDevice() {
      clearTimeout(foreignTimer)
      foreignTimer = undefined
      followingSince ??= performance.now()
    }
    function compareDevice() {
      const now = performance.now()
      // A late echo of the target before is no foreign one, but must not last either.
      if ([confirmedW, pendingW, previousW].some(deviceFollows)) followingSince ??= now
      else {
        // Two apps that take turns: a short return to our target does not start a new count.
        const settled = followingSince !== undefined && now - followingSince >= FOREIGN_TARGET_MS
        if (foreignSince === undefined || settled) foreignSince = now
        followingSince = undefined
      }
      if (deviceFollows(confirmedW)) trustDevice()
      else if (!foreignTimer) watchDevice()
    }

    const lease: Lease = {
      end,
      lost() {
        begin('disconnected')
        finish(applied ? 'unconfirmed' : 'not-needed')
      },
      notice(data) {
        // Before the permission, a message still belongs to an earlier session or to someone else.
        if (!granted || reason) return
        const targeted = (confirmedW ?? pendingW) !== undefined
        // Only 0xFF takes the permission (§4.16.2.1). After any other end, return it.
        // Never resume on our own.
        switch (data.getUint8(0)) {
          case 0x01:
            // Before our first target, this is the late echo of our own Reset.
            if (targeted) void end('reset-on-device')
            break
          case 0x02:
          case 0x03:
            void end('stopped-on-device')
            break
          case 0x08:
            if (data.byteLength < 3) return
            deviceW = data.getInt16(1, true)
            if (targeted) compareDevice()
            emit()
            break
          case 0x05: // Speed
          case 0x06: // Incline
          case 0x07: // Resistance level
          case 0x09: // Heart rate
          case 0x12: // Indoor bike simulation
          case 0x14: // Spin-down, a calibration without any target
          case 0x15: // Cadence
            // Before our first target, it can be a default restored by our Reset.
            if (targeted) void end('overridden')
            break
          case 0xff:
            permission = 'refused'
            void end('permission-lost')
            break
        }
      },
    }

    async function send(watts: number, permitted: () => boolean): Promise<TargetOutcome> {
      try {
        const bytes = [SET_TARGET_POWER, watts & 0xff, (watts >> 8) & 0xff]
        const code = await procedure(bytes, () => {
          if (!permitted()) return false
          pendingW = watts
          return true
        })
        // The answer also counts while handing back. Afterwards the last status is final.
        if (handback === undefined) {
          if ([SUCCESS, INVALID_PARAMETER, OPERATION_FAILED, NOT_PERMITTED].includes(code))
            pendingW = undefined
          if (code === SUCCESS) {
            previousW = confirmedW
            confirmedW = watts
          }
        }
        if (reason) return { result: 'ended', reason }
        if (code === SUCCESS) {
          if (foreignTimer) {
            if (deviceFollows(watts)) trustDevice()
            else watchDevice() // Time for the echo of the new target.
          }
          return { result: 'confirmed', targetW: watts }
        }
        if (code === INVALID_PARAMETER) return { result: 'rejected', cause: 'invalid-parameter' }
        if (code === OPERATION_FAILED) return { result: 'rejected', cause: 'operation-failed' }
        void end(code === NOT_PERMITTED ? 'permission-lost' : 'failed')
      } catch (fault) {
        fail(fault)
      }
      return { result: 'ended', reason: reason! }
    }

    /** Without effect if control is already ending, as after an abort or a lost link. */
    function fail(fault: unknown) {
      void end(fault instanceof Fault && fault.kind === 'timeout' ? 'timeout' : 'failed')
    }

    async function pump() {
      while (!sending && queued) {
        const job = (sending = queued)
        queued = undefined
        const outcome = await send(job.targetW, () => phase === 'active')
        if (sending === job) sending = undefined
        job.done(outcome)
        if (!reason) emit()
      }
    }

    const activating = () => phase === 'activating'
    /** Asked right before each write. A throttled timer must not extend the time limit. */
    const inTime = () => {
      if (activating() && performance.now() >= deadline) expire()
      return activating()
    }
    let refusal: { code: PowerControlErrorCode; readOnly?: ReadOnlyReason } | undefined
    const stop = (code: PowerControlErrorCode, readOnly?: ReadOnlyReason) => {
      refusal ??= { code, readOnly }
      return new Fault('skipped')
    }

    const proceed = () => {
      if (!activating()) throw new Fault('skipped')
    }
    async function requestControl() {
      const code = await procedure([REQUEST_CONTROL], () => inTime() && (written = true))
      proceed()
      if (code !== SUCCESS) throw stop(code === NOT_PERMITTED ? 'denied' : 'failed')
    }

    async function turnOn(): Promise<PowerSession> {
      const support = await inspect()
      proceed()
      if (!support.supported) throw stop('unsupported', support.reason)
      const { range } = support
      toleranceW = Math.max(toleranceW, range.stepW)
      const firstW = fitTargetPower(range, targetW)
      if (firstW === undefined || firstW > FIRST_TARGET_LIMIT_W) throw stop('invalid-target')
      await subscribe(status!, onStatus)
      proceed()
      await subscribe(point!, onIndication)
      proceed()

      // Start could bring back a target that survived an earlier link, a reload or another app.
      // Reset needs the permission and ends it (§4.16.2.1), so request it again afterwards.
      // A trainer that does not confirm Reset could not be turned off reliably either.
      await requestControl()
      const cleared = await reset(inTime)
      proceed()
      if (cleared === NOT_PERMITTED) throw stop('permission-lost')
      if (cleared !== SUCCESS) {
        resetRefused = true
        throw stop('failed')
      }
      await requestControl()
      granted = true

      // The trainer is idle after Reset. If it is running nevertheless, it answers
      // Operation Failed (§4.16.2.22). Some answer Not Supported. The target decides then.
      const start = await procedure([START_OR_RESUME], () => inTime() && (applied = true))
      proceed()
      if (start === NOT_PERMITTED) throw stop('permission-lost')
      if (![SUCCESS, OPERATION_FAILED, NOT_SUPPORTED].includes(start)) throw stop('failed')

      const first = await send(firstW, inTime)
      proceed()
      if (first.result === 'rejected') throw stop('failed')
      clearTimeout(activationTimer)
      phase = 'active'
      announced = true
      return {
        range,
        get status() {
          return snapshot()
        },
        setTargetPower(watts) {
          if (reason) return Promise.resolve({ result: 'ended', reason })
          const fitted = fitTargetPower(range, watts)
          if (fitted === undefined)
            return Promise.resolve({ result: 'rejected', cause: 'invalid-target' })
          return new Promise((done) => {
            queued?.done({ result: 'superseded' })
            queued = { targetW: fitted, done }
            void pump()
            emit()
          })
        },
        release: () => end('released'),
      }
    }

    current = lease
    const activationTimer = setTimeout(expire, deadline - performance.now())
    caller.addEventListener('abort', abort, { once: true })
    let cause: unknown
    const turningOn = turnOn().catch((fault: unknown) => {
      cause = fault
      fail(fault)
      return over
    })
    // An end does not wait for a step that hangs, such as a pairing dialog.
    const result = await Promise.race([turningOn, over])
    if (typeof result === 'object') return result
    throw new PowerControlError(refusal?.code ?? reason!, {
      readOnly: refusal?.readOnly,
      handback: result,
      uncertainW: leftW,
      cause,
    })
  }

  /** Before an intended disconnect. Undefined if there is nothing to return. */
  function close(): Promise<unknown> | undefined {
    return current?.end('disconnected')
  }

  /** While true, an optional GATT access could delay the command that turns the trainer off. */
  const busy = () => !!current || !!waiting

  const control: PowerControl = { trainer: labelOf(server), inspect, activate }
  return { control, close, busy }
}
