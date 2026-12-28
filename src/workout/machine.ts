import { signalBounds } from './bounds'
import {
  copyPhase,
  pacingBounds,
  phaseProblems,
  planProblems,
  type EasyPhase,
  type Goal,
  type Phase,
  type Plan,
  type PulseGoal,
} from './plan'
import {
  decodeWorkout,
  recordBounds,
  singlePlan,
  startsPlan,
  type Measured,
  type OffReason,
  type PhaseName,
  type Request,
  type RequestReason,
  type Section,
  type StoredProblem,
  type StoredWorkout,
} from './record'

/** Safety timings of the controller itself, in seconds. */
export const timing = Object.freeze({
  /** Longest interval between two ticks that still counts as observed. Matches the app's power lifetime. */
  gapSeconds: 4.5,
  /** Tolerated drift between monotonic time and active riding time per tick. */
  driftSeconds: 1,
  /** Age of the last tick up to which its readings may justify switching on. */
  commandSeconds: 1,
  /** Age of a pulse reading up to which it may justify more watts. Older ones still hold and lower. */
  pulseFreshSeconds: 3,
  /** Zero watts under a request. The pedals may stand still while the flywheel turns. */
  standstillSeconds: 10,
  /** Less than half of the request, zero included. */
  stallSeconds: 20,
  /** On top of the seven seconds after which the app itself drops a pulse reading. */
  pulseLossSeconds: 15,
  /** A request without any answer from the trainer. */
  answerSeconds: 10,
  /** The same for the first target after switching on, which can wait for a pairing dialog. */
  activationSeconds: 45,
})
/** Coarser trainers cannot follow small pulse steps. */
const maxDeviceStepWatts = 10
/** A trainer may be unable to brake this little at speed. More than requested is no defiance then. */
const lowLoadWatts = 50

export type Device = { minWatts: number; maxWatts: number; stepWatts: number }
/** The rider confirms `acceptedMaxWatts` together with every switch-on. */
export type Limits = { acceptedMaxWatts: number; device: Device }

export type Tick = {
  /** Monotonic, e.g. performance.now(). */
  atMs: number
  /** Active riding time, `Workout.frame.seconds`. Stands still while paused. */
  activeSeconds: number
  riding: boolean
  /** The data connection to the trainer, not the permission to control it. */
  connected: boolean
  /** Only live readings, `undefined` once expired. Zero watts is a reading. */
  powerW?: number
  heartRateBpm?: number
  /** Time since the sensor delivered this pulse. Without it the pulse never justifies more watts. */
  heartRateAgeSeconds?: number
}

/** The section a command was meant for, `view.section` at the time the rider saw it. */
export type SectionRef = { phase: PhaseName; from: number }

export type Event =
  | ({ type: 'tick'; beforeEdit?: boolean } & Tick)
  /** Only from a click. Requests the first target at once or refuses. `atMs` as in `tick`. */
  | ({ type: 'engage'; at: SectionRef; atMs: number } & Limits)
  /** Lower the accepted watts while switched on. Needs neither a click nor turning pedals. */
  | { type: 'limit'; acceptedMaxWatts: number }
  | { type: 'disengage'; reason?: 'rider' | 'pulse-lost' | 'clock-gap' }
  /** End the current phase now. */
  | { type: 'next'; at: SectionRef }
  /** Start the cooldown now. `phase` replaces the planned one. */
  | { type: 'cooldown'; at: SectionRef; phase?: EasyPhase }
  /** From now on only. `now` replaces the rest of the running phase, `seconds` counts from now. */
  | {
      type: 'change'
      at: SectionRef
      now?: Phase
      main?: Phase
      cooldown?: EasyPhase | null
      plan?: undefined
    }
  /** Once the plan is over: begin another one now, always switched off. Ridden sections stay. */
  | {
      type: 'change'
      at: SectionRef
      plan: Plan
      now?: undefined
      main?: undefined
      cooldown?: undefined
    }
  /** Leave the plan and ride on without any request. */
  | { type: 'free' }
  /** The trainer's answer to the request with this number. */
  | { type: 'answer'; seq: number; ok: boolean }
  /** The trainer or the transport ended the control, e.g. by the stop button of the trainer. */
  | { type: 'ended' }

export type Refusal =
  | 'finished'
  /** The section the command was meant for is over. */
  | 'outdated'
  | 'wrong-phase'
  | 'no-cooldown'
  | 'invalid-plan'
  | 'too-many-changes'
  | 'invalid-limits'
  /** The pulse steps are smaller than the grid of the trainer. */
  | 'coarse-device'
  | 'not-engaged'
  | 'free-phase'
  | 'disconnected'
  /** The last release is unanswered. */
  | 'release-pending'
  /** The last release was refused. Only a new connection to the trainer helps. */
  | 'needs-reconnect'
  /** No recent tick. */
  | 'stale'
  | 'not-riding'
  | 'no-power'
  /** No pulse, or none fresh enough. */
  | 'no-pulse'
  | 'above-zone'

/** Why a wanted increase is not happening right now. */
export type Hold =
  | 'pulse-missing'
  | 'pulse-stale'
  | 'above-zone'
  | 'not-pedalling'
  | 'unanswered'
  | 'not-following'
  | 'at-limit'
export type LimitedBy = 'accepted' | 'device-max' | 'device-min' | 'earlier-request'

type Regulation = {
  /** Set once the present request is the starting point of this pulse phase. */
  started: boolean
  mode: 'raising' | 'holding' | 'lowering'
  /** Uninterrupted qualifying time below the zone. `null` restarts it without counting a gap. */
  lowSeconds: number | null
  lowJoules: number
  highSeconds: number
  hold: Hold | null
}
type Silence = { standstill: number; stall: number; pulse: number; answer: number }

/**
 * Treat it as opaque and read it through `view`, `sections` and `requests`.
 * While the control is on, the latest request is always a target, never `null`.
 */
export type WorkoutState = {
  /** The planned main part, only during the warm-up. */
  readonly main?: Phase
  readonly cooldown?: EasyPhase
  /** Chronological, without gaps. The last one is running. */
  readonly sections: readonly Section[]
  /** The latest `recordBounds.requests` in order. */
  readonly requests: readonly Request[]
  readonly clock: number
  readonly last: Tick | null
  readonly control: { on: true; limits: Limits } | { on: false; reason: OffReason }
  readonly confirmed: { seq: number; watts: number | null } | null
  readonly refusedSeq: number | null
  /** Unanswered requests up to here went to a connection that no longer exists. */
  readonly lostSeq: number
  /** Upper bound for the start of a pulse phase and for a whole cooldown. */
  readonly ceilingWatts: number | null
  /** Last target of this phase, kept after switching off as the bound for a cooldown and for a reduction. */
  readonly heldWatts: number | null
  readonly regulation: Regulation
  readonly silence: Silence
}
export type Outcome = { state: WorkoutState; refused?: Refusal }
export type Restored =
  | { ok: true; state: WorkoutState }
  /** `riding-time`: the workout is ahead of the ride, so they were not stored together. */
  | { ok: false; problem: StoredProblem | 'riding-time' }

const idle: Regulation = {
  started: false,
  mode: 'raising',
  lowSeconds: null,
  lowJoules: 0,
  highSeconds: 0,
  hold: null,
}
const heard: Silence = { standstill: 0, stall: 0, pulse: 0, answer: 0 }
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const ridingTime = (n: unknown): n is number => finite(n) && n >= 0 && n <= signalBounds.maxRideSeconds

/** Starts with the first phase at `activeSeconds` and without any control over the trainer. */
export function createWorkout(plan: Plan, activeSeconds = 0): WorkoutState {
  if (planProblems(plan).length) throw new RangeError('Invalid workout plan')
  if (!ridingTime(activeSeconds)) throw new RangeError('Invalid riding time')
  const { warmup, main, cooldown } = plan
  const first: Section = {
    ...copyPhase(warmup ?? main),
    phase: warmup ? 'warmup' : 'main',
    begunBy: 'plan',
    from: activeSeconds,
  }
  return {
    main: warmup && copyPhase(main),
    cooldown: cooldown && copyPhase(cooldown),
    sections: [first],
    requests: [],
    clock: activeSeconds,
    last: null,
    control: { on: false, reason: 'not-engaged' },
    confirmed: null,
    refusedSeq: null,
    lostSeq: 0,
    ceilingWatts: null,
    heldWatts: null,
    regulation: idle,
    silence: heard,
  }
}

/** What belongs into the journal, in the same entry as the ride itself. Leaves the state alone. */
export function storeWorkout(s: WorkoutState): StoredWorkout {
  const { ceilingWatts, heldWatts } = switchOff(s, 'restored')
  return {
    version: singlePlan(s.sections) ? 2 : 3,
    ...(s.main && { main: s.main }),
    ...(s.cooldown && { cooldown: s.cooldown }),
    sections: [...s.sections],
    requests: [...s.requests],
    clock: s.clock,
    ceilingWatts,
    heldWatts,
  }
}

/**
 * Continue a stored workout after a reload, always switched off. `stored` may be anything.
 * `activeSeconds` is the restored riding time. Phases that ended in between end on schedule.
 */
export function restoreWorkout(stored: unknown, activeSeconds: number): Restored {
  const decoded = decodeWorkout(stored)
  if (!decoded.ok) return decoded
  const { version: _, ...workout } = decoded.workout
  if (!ridingTime(activeSeconds) || activeSeconds < workout.clock)
    return { ok: false, problem: 'riding-time' }
  const off: WorkoutState = {
    ...workout,
    last: null,
    control: { on: false, reason: 'restored' },
    confirmed: null,
    refusedSeq: null,
    lostSeq: 0,
    regulation: idle,
    silence: heard,
  }
  // The connection ended together with the page, so nobody will answer this release.
  const released = disconnect(request(off, null, 'restored'))
  return { ok: true, state: passBoundaries({ ...released, clock: activeSeconds }) }
}

const running = (s: WorkoutState) => s.sections[s.sections.length - 1]
const finished = (s: WorkoutState) => running(s).phase === 'free'
const latest = (s: WorkoutState): Request | undefined => s.requests[s.requests.length - 1]
const requested = (s: WorkoutState) => latest(s)?.watts ?? null
const unanswered = (s: WorkoutState) =>
  (latest(s)?.seq ?? 0) > Math.max(s.confirmed?.seq ?? 0, s.lostSeq)

/** Permission and answers end with the connection. */
function disconnect(s: WorkoutState): WorkoutState {
  return unanswered(s) ? { ...s, lostSeq: latest(s)!.seq, confirmed: null } : s
}

function measured({ last }: WorkoutState): Measured {
  const live: Measured = {}
  if (last?.powerW !== undefined) live.powerW = last.powerW
  if (last?.heartRateBpm !== undefined) live.heartRateBpm = last.heartRateBpm
  return live
}

function request(s: WorkoutState, watts: number | null, reason: RequestReason): WorkoutState {
  const previousWatts = requested(s)
  if (watts === previousWatts) return s
  const next: Request = {
    seq: (latest(s)?.seq ?? 0) + 1,
    watts,
    previousWatts,
    reason,
    activeSeconds: s.clock,
    phase: running(s).phase,
    measured: measured(s),
  }
  const raised = watts !== null && watts > (previousWatts ?? 0)
  return {
    ...s,
    requests: [...s.requests.slice(1 - recordBounds.requests), next],
    silence: raised ? { ...s.silence, stall: 0 } : s.silence,
  }
}

function switchOff(s: WorkoutState, reason: OffReason): WorkoutState {
  if (!s.control.on) return s
  const current = requested(s)
  return {
    ...request(s, null, reason),
    control: { on: false, reason },
    // Switching on again must not start above the level the controller had already chosen.
    ceilingWatts: s.regulation.started ? current : s.ceilingWatts,
    heldWatts: current,
    regulation: idle,
    silence: heard,
  }
}

/** `section`, if need be with the origin by which `startsPlan` recognises it as a new plan. */
function markPlan(previous: Section, section: Section): Section {
  const marks = [section.begunBy, 'rider', 'plan'] as const
  const begunBy = marks.find((mark) => startsPlan(previous, { ...section, begunBy: mark }))
  return begunBy ? { ...section, begunBy } : section
}

function enter(
  s: WorkoutState,
  section: Section,
  ceilingWatts: number | null,
  anotherPlan = false,
): WorkoutState {
  const ending = running(s)
  const past = s.sections.slice(0, -1)
  // Several commands at the same instant leave no empty sections behind.
  const empty = ending.from >= section.from
  if (!empty) past.push({ ...ending, to: section.from })
  const previous: Section | undefined = past[past.length - 1]
  // Whatever replaces the empty start of a plan is its start now.
  const begins = previous && (anotherPlan || (empty && startsPlan(previous, ending)))
  const entered = begins ? markPlan(previous, section) : section
  const next = { ...s, sections: [...past, entered], ceilingWatts, regulation: idle }
  // Without a target there is nothing to control. The next one needs a new click.
  if (section.goal.kind !== 'free') return next
  return switchOff(next, section.phase === 'free' ? 'completed' : 'free-phase')
}

function enterNext(s: WorkoutState, from: number, begunBy: Section['begunBy']): WorkoutState {
  const { main, cooldown } = s
  const next = { ...s, main: undefined }
  if (main) {
    return { ...enter(next, { ...main, phase: 'main', begunBy, from }, null), heldWatts: null }
  }
  if (cooldown) {
    // A cooldown never asks for more than the phase before it did, switched off or not.
    const most = requested(s) ?? s.heldWatts
    return enter(
      { ...next, cooldown: undefined },
      { ...cooldown, phase: 'cooldown', begunBy, from },
      most,
    )
  }
  return enter(next, { goal: { kind: 'free' }, phase: 'free', begunBy, from }, null)
}

/** Boundaries sit exactly on the planned second, even if the clock is already further. */
function passBoundaries(s: WorkoutState): WorkoutState {
  for (;;) {
    const { from, seconds } = running(s)
    if (seconds === undefined || s.clock < from + seconds) return s
    s = enterNext(s, from + seconds, 'plan')
  }
}

const topLimit = ({ acceptedMaxWatts, device }: Limits): LimitedBy =>
  acceptedMaxWatts <= device.maxWatts ? 'accepted' : 'device-max'
type Fit = { watts: number; limitedBy: LimitedBy | null }
const top = ({ acceptedMaxWatts, device }: Limits) => Math.min(acceptedMaxWatts, device.maxWatts)
/** Zero watts is no target, even if a trainer reports it as its minimum. */
const bottom = ({ minWatts, stepWatts }: Device) => minWatts || stepWatts
/** Always rounds down, so the grid of the trainer cannot exceed a limit either. */
function fit(watts: number, limits: Limits): Fit {
  const { stepWatts } = limits.device
  const least = bottom(limits.device)
  const most = top(limits)
  if (watts < least) return { watts: least, limitedBy: 'device-min' }
  const steps = Math.floor((Math.min(watts, most) - least) / stepWatts + 1e-9)
  return { watts: least + steps * stepWatts, limitedBy: watts <= most ? null : topLimit(limits) }
}
/** Lowest watts of the trainer that the pulse regulation may lower to. */
function pulseBottom({ device }: Limits) {
  const least = bottom(device)
  const steps = Math.ceil((pacingBounds.minPulseWatts - least) / device.stepWatts - 1e-9)
  return least + Math.max(0, steps) * device.stepWatts
}
/** A grid above the chosen step would either block every increase or exceed the step. */
const tooCoarse = ({ stepWatts }: Device, ...goals: (Goal | undefined)[]) =>
  goals.some((goal) => goal?.kind === 'pulse' && stepWatts > goal.pacing.stepUpWatts)

/** Coasting shows as zero or as watts fading far below the request. */
function pedalling(s: WorkoutState) {
  const watts = s.last?.powerW ?? 0
  return watts > 0 && watts >= (requested(s) ?? 0) / 2
}
/** The pulse to decide on. An implausibly low reading counts as none, `last` still keeps it. */
function controlPulse({ last }: WorkoutState) {
  const bpm = last?.heartRateBpm
  return bpm !== undefined && bpm >= signalBounds.minControlBpm ? bpm : undefined
}
const fresh = (s: WorkoutState) => (s.last?.heartRateAgeSeconds ?? Infinity) <= timing.pulseFreshSeconds

function regulate(s: WorkoutState, dt: number): WorkoutState {
  if (!s.control.on) return s
  const { limits } = s.control
  const { goal } = running(s)
  if (goal.kind === 'free') return switchOff(s, 'free-phase')
  if (goal.kind === 'pulse') return regulatePulse(s, goal, limits, dt)
  const wanted = fit(Math.min(goal.watts, s.ceilingWatts ?? Infinity), limits).watts
  let hold: Hold | null = null
  if (wanted > (requested(s) ?? 0)) {
    if (!pedalling(s)) hold = 'not-pedalling'
    else if (unanswered(s)) hold = 'unanswered'
  }
  const state = { ...s, regulation: { ...s.regulation, hold } }
  return hold ? state : request(state, wanted, 'goal')
}

function beginPulse(s: WorkoutState, goal: PulseGoal, limits: Limits): WorkoutState {
  const bpm = controlPulse(s)
  const current = requested(s)
  const start = fit(Math.min(goal.startWatts, s.ceilingWatts ?? Infinity), limits).watts
  let hold: Hold | null = null
  if (start > (current ?? 0)) {
    if (bpm === undefined) hold = 'pulse-missing'
    else if (bpm > goal.max) hold = 'above-zone'
    else if (!fresh(s)) hold = 'pulse-stale'
    else if (!pedalling(s)) hold = 'not-pedalling'
    else if (unanswered(s)) hold = 'unanswered'
  }
  if (!hold) return { ...request(s, start, 'goal'), regulation: { ...idle, started: true } }
  // Too high already: work downwards from the present request instead of the planned start.
  const started = hold === 'above-zone' && current !== null
  return { ...s, regulation: { ...idle, started, hold } }
}

function regulatePulse(s: WorkoutState, goal: PulseGoal, limits: Limits, dt: number): WorkoutState {
  if (!s.regulation.started) return beginPulse(s, goal, limits)
  const { min, max, pacing } = goal
  const bpm = controlPulse(s)
  const current = requested(s)!
  let { mode, lowSeconds, lowJoules, highSeconds } = s.regulation
  if (bpm !== undefined) {
    if (bpm > max) mode = 'lowering'
    else if (mode === 'lowering' && bpm <= max - pacing.hysteresisBpm) mode = 'holding'
    else if (mode === 'raising' && bpm >= min) mode = 'holding'
    if (mode === 'holding' && bpm < min - pacing.hysteresisBpm) mode = 'raising'
    // Runs back instead of restarting, so single low beats cannot suppress a reduction.
    highSeconds = mode === 'lowering' ? highSeconds + dt : Math.max(0, highSeconds - dt)
  }
  const set = (next: Partial<Regulation>): WorkoutState => ({
    ...s,
    regulation: { started: true, mode, lowSeconds, lowJoules, highSeconds, hold: null, ...next },
  })
  /** One step at most. The time that led to it is spent, however long it was. */
  const step = (watts: number, reason: RequestReason) =>
    request(set({ lowSeconds: 0, lowJoules: 0, highSeconds: 0 }), watts, reason)

  if (bpm === undefined) return set({ lowSeconds: null, lowJoules: 0, hold: 'pulse-missing' })
  if (mode === 'lowering') {
    const least = pulseBottom(limits)
    if (current <= least)
      return set({ lowSeconds: null, lowJoules: 0, highSeconds: 0, hold: 'at-limit' })
    if (highSeconds < pacing.downSeconds) return set({ lowSeconds: null, lowJoules: 0 })
    return step(Math.max(least, fit(current - pacing.stepDownWatts, limits).watts), 'pulse-high')
  }
  if (mode === 'holding') return set({ lowSeconds: null, lowJoules: 0 })
  if (!pedalling(s)) return set({ lowSeconds: null, lowJoules: 0, hold: 'not-pedalling' })
  // Counted from the actual request, so that rounding never adds up to more than one step.
  const higher = fit(current + pacing.stepUpWatts, limits).watts
  if (higher <= current) return set({ lowSeconds: null, lowJoules: 0, hold: 'at-limit' })

  // The interval before the first qualifying tick was not observed as qualifying.
  lowJoules = lowSeconds === null ? 0 : lowJoules + s.last!.powerW! * dt
  lowSeconds = lowSeconds === null ? 0 : lowSeconds + dt
  if (lowSeconds < pacing.upSeconds) {
    return set({
      lowSeconds,
      lowJoules,
      hold: s.regulation.hold === 'not-following' ? 'not-following' : null,
    })
  }
  // More watts are pointless while the measured power ignores the request.
  const mean = lowJoules / lowSeconds
  const tolerance = Math.max(10, current * 0.2)
  if (mean < current - tolerance || mean > Math.max(lowLoadWatts, current + tolerance))
    return set({ lowSeconds: 0, lowJoules: 0, hold: 'not-following' })
  if (unanswered(s)) return set({ lowSeconds, lowJoules, hold: 'unanswered' })
  if (!fresh(s)) return set({ lowSeconds, lowJoules, hold: 'pulse-stale' })
  return step(higher, 'pulse-low')
}

/** Switched on, but the trainer has not accepted any target yet. */
const activating = (s: WorkoutState) => (s.confirmed?.watts ?? null) === null

/** Everything that ends the control without asking the rider. The order decides the shown reason. */
function fault(s: WorkoutState, observed: boolean): OffReason | undefined {
  const { connected, riding, powerW } = s.last!
  if (!connected) return 'disconnected'
  if (!riding) return 'paused'
  if (!observed) return 'clock-gap'
  if (powerW === undefined) return 'power-stale'
  const { standstill, stall, pulse, answer } = s.silence
  if (standstill >= timing.standstillSeconds) return 'standstill'
  if (stall >= timing.stallSeconds) return 'stall'
  if (pulse >= timing.pulseLossSeconds) return 'pulse-lost'
  if (answer >= (activating(s) ? timing.activationSeconds : timing.answerSeconds)) return 'device-silent'
}

function listen(s: WorkoutState, dt: number): Silence {
  const { powerW } = s.last!
  const target = requested(s)!
  const { standstill, stall, pulse, answer } = s.silence
  // Before the first answer no target is in force that the rider could fall short of.
  const short = !activating(s) && powerW !== undefined && powerW < target / 2
  return {
    standstill: powerW === 0 ? standstill + dt : 0,
    stall: short ? stall + dt : 0,
    pulse: running(s).goal.kind === 'pulse' && controlPulse(s) === undefined ? pulse + dt : 0,
    answer: unanswered(s) ? answer + dt : 0,
  }
}

function tick(s: WorkoutState, now: Tick, beforeEdit = false): WorkoutState {
  const { last } = s
  const elapsed = last ? (now.atMs - last.atMs) / 1000 : 0
  const ridden = now.activeSeconds - s.clock
  const observed =
    finite(now.atMs) &&
    ridingTime(now.activeSeconds) &&
    elapsed >= 0 &&
    elapsed <= timing.gapSeconds &&
    ridden >= 0 &&
    (!last || Math.abs(ridden - elapsed) <= timing.driftSeconds)
  const { atMs, riding, connected, powerW, heartRateBpm, heartRateAgeSeconds: age } = now
  // Never backwards. Finished sections stay where they are.
  const clock = ridden > 0 && ridingTime(now.activeSeconds) ? now.activeSeconds : s.clock
  let state: WorkoutState = {
    ...s,
    clock,
    last: {
      atMs: finite(atMs) ? atMs : (last?.atMs ?? 0),
      activeSeconds: clock,
      riding,
      connected,
      powerW: finite(powerW) && powerW >= 0 && powerW <= signalBounds.maxPowerW ? powerW : undefined,
      heartRateBpm:
        finite(heartRateBpm) && heartRateBpm > 0 && heartRateBpm <= signalBounds.maxHeartRateBpm
          ? heartRateBpm
          : undefined,
      heartRateAgeSeconds: finite(age) && age >= 0 ? age : undefined,
    },
  }
  if (state.control.on) {
    const silence = listen(state, observed ? elapsed : 0)
    const reason = fault({ ...state, silence }, observed)
    state = reason ? switchOff(state, reason) : { ...state, silence }
  }
  if (!connected) state = disconnect(state)
  // A click belongs to its exact time and to the section that is still active then.
  // Expire stale inputs and pass phase boundaries first. Wait until the edit is
  // applied before asking for watts so no old increase races a manual reduction.
  const current = passBoundaries(state)
  return beforeEdit ? current : regulate(current, observed ? elapsed : 0)
}

function validLimits({ acceptedMaxWatts, device }: Limits) {
  const { minWatts, maxWatts, stepWatts } = device
  return (
    [acceptedMaxWatts, minWatts, maxWatts, stepWatts].every(finite) &&
    minWatts >= 0 &&
    stepWatts >= signalBounds.minDeviceStepWatts &&
    stepWatts <= maxDeviceStepWatts &&
    Math.max(acceptedMaxWatts, maxWatts) <= signalBounds.maxTargetWatts &&
    maxWatts >= bottom(device) &&
    // Even the lowest setting of the trainer would exceed what the rider accepted.
    acceptedMaxWatts >= bottom(device)
  )
}

const sameDevice = (a: Device, b: Device) =>
  a.minWatts === b.minWatts && a.maxWatts === b.maxWatts && a.stepWatts === b.stepWatts

const refusals: Partial<Record<Hold, Refusal>> = {
  'pulse-missing': 'no-pulse',
  'pulse-stale': 'no-pulse',
  'above-zone': 'above-zone',
}

function engage(s: WorkoutState, event: Extract<Event, { type: 'engage' }>): Outcome {
  const { control, last } = s
  const { acceptedMaxWatts, device, atMs } = event
  const refuse = (refused: Refusal): Outcome => ({ state: s, refused })
  if (control.on) {
    // A second confirmation may only move the rider's limit, not swap the trainer underneath a target.
    if (!sameDevice(device, control.limits.device)) return refuse('invalid-limits')
    if (acceptedMaxWatts <= control.limits.acceptedMaxWatts) return limit(s, acceptedMaxWatts)
  }
  const { goal } = running(s)
  if (!validLimits(event)) return refuse('invalid-limits')
  if (goal.kind === 'free') return refuse('free-phase')
  if (tooCoarse(device, goal, s.main?.goal)) return refuse('coarse-device')
  if (!last?.connected) return refuse('disconnected')
  if (!control.on && unanswered(s))
    return refuse(s.refusedSeq === latest(s)!.seq ? 'needs-reconnect' : 'release-pending')
  const lag = (atMs - last.atMs) / 1000
  if (!(lag >= 0 && lag <= timing.commandSeconds)) return refuse('stale')
  if (!last.riding) return refuse('not-riding')
  if (!last.powerW) return refuse('no-power')
  const limits = { acceptedMaxWatts, device: { ...device } }
  const state: WorkoutState = { ...s, control: { on: true, limits } }
  if (control.on) return { state }
  const heartRateAgeSeconds = (last.heartRateAgeSeconds ?? Infinity) + lag
  const started = regulate({ ...state, last: { ...last, heartRateAgeSeconds } }, 0)
  // The transport needs a target within the same click. Waiting for one would only lose it.
  if (requested(started) === null) return refuse(refusals[started.regulation.hold!] ?? 'no-power')
  return { state: { ...started, last } }
}

/** Never raises anything, so it needs no check of riding, pulse or power. */
function limit(s: WorkoutState, acceptedMaxWatts: number): Outcome {
  if (!s.control.on) return { state: s, refused: 'not-engaged' }
  const { limits } = s.control
  if (!finite(acceptedMaxWatts) || acceptedMaxWatts <= 0 || acceptedMaxWatts > limits.acceptedMaxWatts)
    return { state: s, refused: 'invalid-limits' }
  // The trainer cannot brake this little. Letting go is the only way to stay below.
  if (acceptedMaxWatts < bottom(limits.device)) return { state: switchOff(s, 'limit-too-low') }
  const lower = { ...limits, acceptedMaxWatts }
  const watts = Math.min(requested(s)!, fit(acceptedMaxWatts, lower).watts)
  return { state: request({ ...s, control: { on: true, limits: lower } }, watts, 'limits') }
}

const goalWatts = (goal: Goal) =>
  goal.kind === 'power' ? goal.watts : goal.kind === 'pulse' ? goal.startWatts : null

/** As in `createWorkout`: no bound and no watts of the earlier plan reach into the new one. */
function anotherPlan(s: WorkoutState, plan: Plan): Outcome {
  if (!finished(s)) return { state: s, refused: 'wrong-phase' }
  if (planProblems(plan).length) return { state: s, refused: 'invalid-plan' }
  if (s.sections.length >= recordBounds.sections) return { state: s, refused: 'too-many-changes' }
  const { warmup, main, cooldown } = plan
  const first: Section = {
    ...copyPhase(warmup ?? main),
    phase: warmup ? 'warmup' : 'main',
    begunBy: 'rider',
    from: s.clock,
  }
  const next: WorkoutState = {
    ...s,
    main: warmup && copyPhase(main),
    cooldown: cooldown && copyPhase(cooldown),
    control: { on: false, reason: 'not-engaged' },
    heldWatts: null,
  }
  return { state: enter(next, first, null, true) }
}

function change(s: WorkoutState, event: Extract<Event, { type: 'change' }>): Outcome {
  if (event.plan) return anotherPlan(s, event.plan)
  const { now, main, cooldown } = event
  const { phase, goal } = running(s)
  const refuse = (refused: Refusal): Outcome => ({ state: s, refused })
  if (phase === 'free') return refuse('finished')
  if ((main && phase !== 'warmup') || (cooldown !== undefined && phase === 'cooldown'))
    return refuse('wrong-phase')
  const problems = [
    ...(now ? phaseProblems(phase, now) : []),
    ...(main ? phaseProblems('main', main) : []),
    ...(cooldown ? phaseProblems('cooldown', cooldown) : []),
  ]
  if (problems.length) return refuse('invalid-plan')
  if (s.control.on && tooCoarse(s.control.limits.device, now?.goal, main?.goal))
    return refuse('coarse-device')
  if (now && s.sections.length >= recordBounds.sections) return refuse('too-many-changes')
  const state: WorkoutState = {
    ...s,
    main: main ? copyPhase(main) : s.main,
    cooldown: cooldown === undefined ? s.cooldown : cooldown ? copyPhase(cooldown) : undefined,
  }
  if (!now) return { state }
  const section: Section = { ...copyPhase(now), phase, begunBy: 'change', from: s.clock }
  const next = enter(state, section, changedCeiling(s, section.goal))
  const { regulation } = s
  if (
    !regulation.started ||
    section.goal.kind !== 'pulse' ||
    goalWatts(section.goal) !== goalWatts(goal)
  )
    return { state: next }
  // The regulated watts stay the starting point, above the planned start as well as below it.
  // Only a new duration does not even disturb the waiting times. Both goals come from `copyPhase`.
  const sameGoal = JSON.stringify(section.goal) === JSON.stringify(goal)
  return { state: { ...next, regulation: sameGoal ? regulation : { ...idle, started: true } } }
}

/** Only a higher figure is a wish for more watts. Anything else keeps the bound of the present section. */
function changedCeiling(s: WorkoutState, next: Goal): number | null {
  const { goal } = running(s)
  const old = goalWatts(goal)
  const figure = goalWatts(next)
  if (old === null || figure === null || figure > old) return null
  // The start of a pulse phase says nothing about its present watts, so fixed watts are a new choice.
  if (goal.kind === 'pulse' && next.kind === 'power') return null
  const ceiling = s.regulation.started ? requested(s) : s.ceilingWatts
  if (figure === old) return ceiling
  // An increase that is still waiting must not follow a reduction either. While switched off every
  // increase is waiting, and the last target of the phase takes the place of the present one.
  const present = s.control.on ? requested(s) : s.heldWatts
  const bounded = Math.min(figure, ceiling ?? Infinity)
  const wanted = s.control.on ? fit(bounded, s.control.limits).watts : bounded
  return present !== null && wanted > present ? present : ceiling
}

function answer(s: WorkoutState, seq: number, ok: boolean): WorkoutState {
  const known = s.requests.find((request) => request.seq === seq)
  // Neither a repeated answer nor one from an earlier connection says anything about now.
  if (!known || seq <= Math.max(s.confirmed?.seq ?? 0, s.lostSeq) || seq === s.refusedSeq) return s
  if (ok) return { ...s, confirmed: { seq, watts: known.watts }, silence: { ...s.silence, answer: 0 } }
  // Late refusals of an abandoned request do not matter once the control is off.
  if (!s.control.on) return seq === latest(s)!.seq ? { ...s, refusedSeq: seq } : s
  return switchOff({ ...s, refusedSeq: seq }, 'device-refused')
}

function meantFor(s: WorkoutState, at: SectionRef | undefined) {
  const { phase, from } = running(s)
  return at?.phase === phase && at.from === from
}

/**
 * The whole machine. Pure: neither clock, device nor storage is touched and `state` stays intact.
 * Higher targets only arise in a `tick`, or in `engage` from the readings of a tick just before.
 */
export function dispatch(state: WorkoutState, event: Event): Outcome {
  const { type } = event
  if (type === 'engage' || type === 'next' || type === 'cooldown' || type === 'change') {
    const another = type === 'change' && event.plan
    if (finished(state) && !another) return { state, refused: 'finished' }
    if (!meantFor(state, event.at)) return { state, refused: 'outdated' }
  }
  switch (event.type) {
    case 'tick':
      return { state: tick(state, event, event.beforeEdit) }
    case 'engage':
      return engage(state, event)
    case 'limit':
      return limit(state, event.acceptedMaxWatts)
    case 'disengage':
      return { state: switchOff(state, event.reason ?? 'rider') }
    case 'next':
      return { state: enterNext(state, state.clock, 'rider') }
    case 'cooldown': {
      if (running(state).phase === 'cooldown') return { state, refused: 'wrong-phase' }
      const cooldown = event.phase ?? state.cooldown
      if (!cooldown) return { state, refused: 'no-cooldown' }
      if (phaseProblems('cooldown', cooldown).length) return { state, refused: 'invalid-plan' }
      const next = { ...state, main: undefined, cooldown: copyPhase(cooldown) }
      return { state: enterNext(next, state.clock, 'rider') }
    }
    case 'change':
      return change(state, event)
    case 'free': {
      if (finished(state)) return { state, refused: 'finished' }
      const off = { ...switchOff(state, 'rider'), main: undefined, cooldown: undefined }
      return { state: enterNext(off, state.clock, 'rider') }
    }
    case 'answer':
      return { state: answer(state, event.seq, event.ok) }
    case 'ended':
      return { state: switchOff(state, 'device-ended') }
  }
}

export type WorkoutView = {
  phase: PhaseName
  /** Pass it back as `at` with every command that is meant for this section. */
  section: SectionRef
  goal: Goal
  elapsedSeconds: number
  /** `null` if the phase has no planned end. */
  remainingSeconds: number | null
  /** The rider has to end this phase, e.g. by starting the cooldown. */
  endsManually: boolean
  next: PhaseName | null
  /** To announce a jump of the watts, or that a new click will be needed. */
  nextGoal: Goal | null
  control: { on: true; acceptedMaxWatts: number } | { on: false; reason: OffReason }
  /** Asked for by the app. `watts: null` means no target. `lost`: the connection ended first. */
  requested: {
    seq: number
    watts: number | null
    answer: 'none' | 'pending' | 'confirmed' | 'refused' | 'lost'
  }
  /** Last request the trainer acknowledged, which is still no proof of any effect. */
  confirmed: { seq: number; watts: number | null } | null
  /** Live sensor values of the last tick. The only actual measurements here. */
  measured: Measured
  /** Direction of the pulse regulation, `null` outside of it. */
  pulse: Regulation['mode'] | null
  hold: Hold | null
  limitedBy: LimitedBy | null
}

export function view(s: WorkoutState): WorkoutView {
  const { phase, goal, from, seconds } = running(s)
  const { control, regulation, ceilingWatts } = s
  const last = latest(s)
  let limitedBy: LimitedBy | null = null
  if (control.on && goal.kind === 'power') {
    const capped = ceilingWatts !== null && ceilingWatts < goal.watts
    limitedBy =
      fit(capped ? ceilingWatts : goal.watts, control.limits).limitedBy ??
      (capped ? 'earlier-request' : null)
  } else if (control.on && regulation.hold === 'at-limit') {
    limitedBy = regulation.mode === 'lowering' ? 'device-min' : topLimit(control.limits)
  }
  const next = phase === 'free' ? null : s.main ? 'main' : s.cooldown ? 'cooldown' : 'free'
  return {
    phase,
    section: { phase, from },
    goal,
    elapsedSeconds: s.clock - from,
    remainingSeconds: seconds === undefined ? null : from + seconds - s.clock,
    endsManually: phase !== 'free' && seconds === undefined,
    next,
    nextGoal: next && ((s.main ?? s.cooldown)?.goal ?? { kind: 'free' }),
    control: control.on ? { on: true, acceptedMaxWatts: control.limits.acceptedMaxWatts } : control,
    requested: {
      seq: last?.seq ?? 0,
      watts: last?.watts ?? null,
      answer: !last
        ? 'none'
        : last.seq <= s.lostSeq
          ? 'lost'
          : !unanswered(s)
            ? 'confirmed'
            : s.refusedSeq === last.seq
              ? 'refused'
              : 'pending',
    },
    confirmed: s.confirmed,
    measured: measured(s),
    pulse: control.on && goal.kind === 'pulse' && regulation.started ? regulation.mode : null,
    hold: control.on ? regulation.hold : null,
    limitedBy,
  }
}
