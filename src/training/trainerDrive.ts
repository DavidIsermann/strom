import { t } from '../i18n'
import {
  FIRST_TARGET_LIMIT_W,
  PowerControlError,
  type Handback,
  type PowerControl,
  type PowerSession,
  type PowerSessionStatus,
  type PowerSupport,
} from '../sensors'
import {
  createWorkout,
  dispatch,
  restoreWorkout,
  storeWorkout,
  view,
  type Event as WorkoutEvent,
  type Plan,
  type Refusal,
  type SectionRef,
  type Tick,
  type WorkoutState,
} from '../workout'

/** Only changes a rider can make. Answers and measurements come from the link and the clock. */
export type WorkoutCommand = Extract<
  WorkoutEvent,
  { type: 'limit' | 'next' | 'cooldown' | 'change' | 'free' }
>
export type DriveRefusal = Refusal | 'unsupported' | 'already-active'
type Interval = {
  owner: number
  radio: PowerControl
  signal: AbortController
  sent: number
  session?: PowerSession
  closing: boolean
}
type Notice = { id: number; seq: number; watts: number; previousWatts: number }
/** "latest" also identifies the rider's trainer after a dropout or during a demo.
 * Undefined once a trainer without power control was paired: it may be the same one or another. */
export type UncertainTarget = { watts: number; connected: boolean; latest: boolean | undefined }
/** Without a label, every link counts as another trainer: rather warn too long than too briefly. */
const trainerOf = (radio: PowerControl): symbol | PowerControl => radio.trainer ?? radio
const handbackOk = (value: Handback) =>
  value === 'reset' || value === 'not-needed' || value === 'not-held'
/** For a return that is open without any known watts, once another link is up. */
const OPEN_RETURN = t(
  'Eine zuvor gesteuerte Rolle hat die Freigabe nicht bestätigt. Prüfe den Widerstand.',
  'A trainer controlled earlier has not confirmed the release. Check the resistance.',
)

/**
 * The sole bridge from the pure workout machine to the FTMS control point.
 * A ride can change while its trainer is still handing back control. The old interval
 * owns that final answer, but never the requests of a new workout or a new connection.
 */
export class TrainerDrive {
  private state?: WorkoutState
  private radio?: PowerControl
  /** The latest link, also after it is gone. A demo ride can detach and reattach the same one.
   * Empty after pairing a trainer without power control, which nothing can identify. */
  private link?: PowerControl
  private interval?: Interval
  private owner = 0
  private check?: Promise<void>
  private notice?: Notice
  private hideAt = 0
  private changeId = 0
  support?: PowerSupport
  error?: string
  handback?: Handback
  /** Per trainer. Only an answer of that very trainer removes its entry. */
  private readonly left = new Map<symbol | PowerControl, number>()
  constructor(private readonly redraw: () => void) {}

  get view() {
    return this.state && view(this.state)
  }
  get available() {
    return !!this.radio
  }
  get checking() {
    return !!this.check
  }
  get releasing() {
    return !!this.interval?.closing
  }
  get starting() {
    return !!this.interval && !this.releasing && !this.interval.session
  }
  /** Every target that may still apply, the highest first. */
  get uncertainTargets(): UncertainTarget[] {
    const here = this.radio && trainerOf(this.radio)
    const latest = this.link && trainerOf(this.link)
    return [...this.left]
      .map(([trainer, watts]) => ({
        watts,
        connected: trainer === here,
        latest: latest && trainer === latest,
      }))
      .sort((a, b) => b.watts - a.watts)
  }
  /** The highest of them. May belong to a trainer other than the connected one. */
  get uncertainW(): number | undefined {
    return this.uncertainTargets[0]?.watts
  }
  get targetChange() {
    return this.notice
  }
  get programmed() {
    return !!this.state
  }
  snapshot() {
    return this.state && storeWorkout(this.state)
  }

  prepare(plan?: Plan, activeSeconds = 0) {
    this.stop()
    this.owner++
    this.state = plan && createWorkout(plan, activeSeconds)
    this.notice = undefined
    this.settleError()
  }

  /** Forgets the message unless it still explains the state of the connected (or lost) trainer. */
  private settleError() {
    const uncertain = this.link && this.left.has(trainerOf(this.link))
    if (!uncertain && !this.releasing && this.handback !== 'unconfirmed' && this.handback !== 'stopped')
      this.error = undefined
  }

  restore(data: unknown, activeSeconds: number) {
    this.prepare()
    const result = restoreWorkout(data, activeSeconds)
    if (result.ok) this.state = result.state
    return result.ok
  }

  /** The rider chose this trainer. Unlike `connect(undefined)` after a dropout or for a demo,
   * a trainer without power control then takes the place of the latest one. */
  pair(radio?: PowerControl) {
    this.connect(radio)
    if (radio || !this.link) return
    const known = this.left.has(trainerOf(this.link))
    this.link = undefined
    // Advice to reconnect would now point at the new trainer. The warning itself stays.
    this.error = known || !this.handback || handbackOk(this.handback) ? undefined : OPEN_RETURN
  }

  /** Attaches or detaches a link. Without one, the latest trainer remains the rider's trainer. */
  connect(radio?: PowerControl) {
    if (this.radio === radio) return
    const last = this.state?.last
    if (last) this.measure({ ...last, connected: false, powerW: undefined })
    this.stop()
    this.owner++
    this.radio = radio
    this.support = undefined
    this.check = undefined
    if (radio && radio !== this.link) {
      // The new link is what the message asked for. A target left behind stays in `left`.
      this.link = radio
      this.error = undefined
      this.handback = undefined
    } else this.settleError()
  }

  /** Read capabilities while the editor is open. Never request control as part of this read. */
  inspect(): Promise<void> {
    const radio = this.radio
    if (!radio || this.interval || this.support?.supported) return Promise.resolve()
    if (this.check) return this.check
    const check = Promise.resolve()
      .then(() => radio.inspect())
      .catch((): PowerSupport => ({ supported: false, reason: 'no-answer' }))
      .then((support) => {
        if (this.check !== check || this.radio !== radio) return
        this.check = undefined
        this.support = support
        this.redraw()
      })
    this.check = check
    this.redraw()
    return check
  }

  measure(tick: Tick, beforeEdit = false) {
    if (!this.state) return
    if (this.notice && tick.atMs >= this.hideAt) this.notice = undefined
    this.state = dispatch(this.state, { type: 'tick', ...tick, beforeEdit }).state
    this.forward()
  }

  command(event: WorkoutCommand): Refusal | undefined {
    if (!this.state) return 'finished'
    const result = dispatch(this.state, event)
    this.state = result.state
    this.forward()
    return result.refused
  }

  stop(reason: 'rider' | 'pulse-lost' | 'clock-gap' = 'rider') {
    this.notice = undefined
    if (this.state) this.state = dispatch(this.state, { type: 'disengage', reason }).state
    this.forward()
  }

  /** Dry run against the exact section and the *displayed* limit, including trainer rounding. */
  offer(
    at: SectionRef,
    acceptedMaxWatts: number,
    atMs: number,
  ): { refused: DriveRefusal } | { state: WorkoutState; seq: number; watts: number } {
    if (!this.state) return { refused: 'finished' }
    if (this.releasing) return { refused: 'release-pending' }
    if (this.interval || this.state.control.on) return { refused: 'already-active' }
    if (!this.radio || !this.support?.supported) return { refused: 'unsupported' }
    if (!Number.isInteger(acceptedMaxWatts) || acceptedMaxWatts > FIRST_TARGET_LIMIT_W)
      return { refused: 'invalid-limits' }
    const { minW, maxW, stepW } = this.support.range
    const result = dispatch(this.state, {
      type: 'engage',
      at,
      acceptedMaxWatts,
      atMs,
      device: { minWatts: minW, maxWatts: maxW, stepWatts: stepW },
    })
    if (result.refused) return { refused: result.refused }
    const { seq, watts } = view(result.state).requested
    if (!watts || watts > acceptedMaxWatts) return { refused: 'invalid-limits' }
    return { state: result.state, seq, watts }
  }

  /** Called synchronously by the native click, even when resuming an old target. */
  activate(
    event: Event,
    at: SectionRef,
    cap: number,
    atMs: number,
    shownW?: number,
  ): DriveRefusal | undefined {
    const radio = this.radio
    const first = this.offer(at, cap, atMs)
    if ('refused' in first) return first.refused
    if (!radio) return 'disconnected'
    if (shownW !== undefined && shownW !== first.watts) return 'outdated'
    const interval: Interval = {
      owner: this.owner,
      radio,
      signal: new AbortController(),
      sent: first.seq,
      closing: false,
    }
    this.state = first.state
    this.interval = interval
    this.error = undefined
    this.notice = undefined
    const open = async () => {
      try {
        const session = await radio.activate({
          event,
          signal: interval.signal.signal,
          targetW: first.watts,
          onChange: (status) => this.status(interval, status),
          // Proof about the trainer itself, whatever became of this interval.
          onReset: () => {
            if (this.left.delete(trainerOf(radio))) this.redraw()
          },
        })
        interval.session = session
        if (!this.current(interval) || interval.closing) {
          this.release(interval, session)
          return
        }
        if (session.status.phase !== 'active') {
          this.status(interval, session.status)
          return
        }
        this.answer(interval, first.seq, session.status.confirmedW === first.watts)
      } catch (e) {
        if (this.interval !== interval) return
        const failure =
          e instanceof PowerControlError
            ? e
            : new PowerControlError('failed', { handback: 'unconfirmed' })
        const lost = failure.code === 'disconnected'
        if (this.link === radio) {
          if (!interval.closing || !['aborted', 'released'].includes(failure.code))
            this.error = failure.message
          if (failure.readOnly) this.support = { supported: false, reason: failure.readOnly }
        }
        if (lost) this.linkLost(interval)
        this.complete(interval, failure.handback, failure.uncertainW, {
          unusedOk: failure.code !== 'needs-reconnect',
          lost,
        })
      }
    }
    void open()
    this.redraw()
  }

  private current(interval: Interval) {
    return this.interval === interval && interval.owner === this.owner
  }

  /** The machine then names the lost link as the reason and expects no more answers. */
  private linkLost(interval: Interval) {
    if (!this.current(interval) || !this.state?.last) return
    const { last } = this.state
    this.state = dispatch(this.state, {
      type: 'tick',
      ...last,
      connected: false,
      powerW: undefined,
    }).state
  }

  private forward() {
    const interval = this.interval
    if (!interval || interval.closing) return
    if (!this.state?.control.on || !this.current(interval)) {
      this.notice = undefined
      interval.closing = true
      interval.signal.abort()
      if (interval.session && this.interval === interval) this.release(interval, interval.session)
      return
    }
    const session = interval.session
    const request = this.state.requests.at(-1)
    // A newer request makes the last change history, even before the trainer answers.
    if (this.notice && request?.seq !== this.notice.seq) this.notice = undefined
    if (!session || !request || request.watts === null || request.seq <= interval.sent) return
    const { seq, watts } = request
    interval.sent = seq
    void session.setTargetPower(watts).then(
      (out) => {
        if (!this.current(interval) || interval.closing || out.result === 'superseded') return
        if (out.result === 'ended') {
          this.status(interval, session.status)
          if (!interval.closing && this.interval === interval) this.stop()
          return
        }
        this.answer(interval, seq, out.result === 'confirmed' && out.targetW === watts)
      },
      () => this.answer(interval, seq, false),
    )
  }

  private answer(interval: Interval, seq: number, ok: boolean) {
    if (!this.current(interval) || !this.state || interval.closing) return
    const prev = this.state.confirmed?.watts
    this.state = dispatch(this.state, { type: 'answer', seq, ok }).state
    if (ok) {
      this.handback = undefined
      this.left.delete(trainerOf(interval.radio))
      const request = this.state.requests.at(-1)
      if (
        request?.seq === seq &&
        request.watts &&
        prev &&
        prev !== request.watts &&
        (request.reason === 'pulse-high' || request.reason === 'pulse-low')
      ) {
        this.notice = { id: ++this.changeId, seq, watts: request.watts, previousWatts: prev }
        this.hideAt = (this.state.last?.atMs ?? 0) + 6000
      }
    } else
      this.error = t(
        'Die Rolle hat das Wattziel nicht bestätigt. Die Steuerung wird beendet.',
        'The trainer did not confirm the power target. Control is being ended.',
      )
    this.forward()
    this.redraw()
  }

  private status(interval: Interval, status: PowerSessionStatus) {
    if (this.interval !== interval || status.phase === 'active') return
    if (!interval.closing && status.reason) this.error = new PowerControlError(status.reason).message
    const lost = !interval.closing && status.phase === 'ended' && status.reason === 'disconnected'
    interval.closing = true
    this.notice = undefined
    if (lost) this.linkLost(interval)
    if (this.current(interval) && this.state?.control.on)
      this.state = dispatch(this.state, { type: 'ended' }).state
    if (status.phase === 'ended')
      this.complete(interval, status.handback ?? 'unconfirmed', status.uncertainW, { lost })
    else this.redraw()
  }

  private release(interval: Interval, session: PowerSession) {
    void session.release().then(
      (result) => this.complete(interval, result, session.status.uncertainW),
      () => this.complete(interval, 'unconfirmed', session.status.uncertainW),
    )
  }

  private complete(
    interval: Interval,
    handback?: Handback,
    uncertainW?: number,
    { unusedOk = true, lost = false } = {},
  ) {
    if (this.interval !== interval) return
    const trainer = trainerOf(interval.radio)
    if (handback === 'reset') this.left.delete(trainer)
    else if (uncertainW !== undefined)
      this.left.set(trainer, Math.max(uncertainW, this.left.get(trainer) ?? 0))
    const ok = handback ? handbackOk(handback) : unusedOk
    // An old link can answer after a new one is up. Its advice would be wrong there.
    if (this.link === interval.radio) {
      if (handback) this.handback = handback
      // A lost link has nothing to separate. The message about the loss stays.
      if (!ok && !lost)
        this.error = t(
          'Freigabe nicht bestätigt. Trenne und verbinde die Rolle neu.',
          'Release not confirmed. Disconnect and reconnect the trainer.',
        )
    } else if (!this.link && handback) {
      this.handback = handback
      if (!ok && !this.left.has(trainer)) this.error = OPEN_RETURN
    }
    if (this.current(interval) && this.state) {
      if (this.state.control.on) this.state = dispatch(this.state, { type: 'ended' }).state
      const request = view(this.state).requested
      if (request.watts === null && request.answer === 'pending')
        this.state = dispatch(this.state, { type: 'answer', seq: request.seq, ok }).state
    }
    this.interval = undefined
    this.notice = undefined
    this.redraw()
  }
}
