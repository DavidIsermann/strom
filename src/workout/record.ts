import { signalBounds } from './bounds'
import { copyPhase, phaseProblems, type EasyPhase, type Goal, type Phase, type Plan } from './plan'

/** Bounds for everything that grows during a ride, so that a checkpoint stays small. */
export const recordBounds = Object.freeze({
  /** Older requests drop out. Their numbers go on, so a gap at the beginning stays visible. */
  requests: 200,
  /** `change.now` and `change.plan` are refused from here on. Sections are never dropped. */
  sections: 100,
})
/** Main part, cooldown and free riding can still follow after the last permitted change or plan. */
const maxStoredSections = recordBounds.sections + 3

const phaseNames = ['warmup', 'main', 'cooldown', 'free'] as const
const origins = ['plan', 'rider', 'change'] as const
const offReasons = [
  'not-engaged',
  'rider',
  'free-phase',
  'completed',
  'paused',
  'disconnected',
  'device-ended',
  'clock-gap',
  'power-stale',
  'standstill',
  'stall',
  'pulse-lost',
  'device-refused',
  'device-silent',
  'limit-too-low',
  'restored',
] as const
const targetReasons = ['goal', 'pulse-low', 'pulse-high', 'limits'] as const

export type PhaseName = keyof Plan | 'free'
export type OffReason = (typeof offReasons)[number]
export type RequestReason = (typeof targetReasons)[number] | OffReason
/** `to` is absent on the running section. Times are active seconds of the ride. */
export type Section = {
  phase: PhaseName
  goal: Goal
  seconds?: number
  begunBy: (typeof origins)[number]
  from: number
  to?: number
}
export type Measured = { powerW?: number; heartRateBpm?: number }
/** What the controller asked for. Says nothing about what the trainer did. */
export type Request = {
  /** Counts from 1 without gaps. */
  seq: number
  /** `null` releases the trainer from any target. */
  watts: number | null
  previousWatts: number | null
  reason: RequestReason
  activeSeconds: number
  phase: PhaseName
  /** Live readings at that moment, for a traceable decision. */
  measured: Measured
}

/**
 * The versioned format for the journal, plain JSON of bounded size. It holds no control, no
 * confirmed limit and no trainer, because none of them may survive a reload.
 */
export type StoredWorkout = {
  /** 3 only if another plan followed and broke the order of phases, so that every other ride stays
   * readable for older versions of the app. */
  version: 2 | 3
  /** Phases still to come. */
  main?: Phase
  cooldown?: EasyPhase
  /** Chronological, without gaps. The last one is running. */
  sections: Section[]
  /** The latest `recordBounds.requests`. */
  requests: Request[]
  clock: number
  /** Upper bounds for switching on again and for a cooldown. */
  ceilingWatts: number | null
  heldWatts: number | null
}
/** The first part that was unusable. */
export type StoredProblem = 'version' | 'plan' | 'sections' | 'requests' | 'limits'
export type Decoded = { ok: true; workout: StoredWorkout } | { ok: false; problem: StoredProblem }

const object = (n: unknown): n is Record<string, unknown> =>
  typeof n === 'object' && n !== null && !Array.isArray(n)
const time = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0
const target = (n: unknown): n is number | null =>
  n === null || (time(n) && n > 0 && n <= signalBounds.maxTargetWatts)
const one = <T>(list: readonly T[], n: unknown): n is T => list.includes(n as T)

function decodePhase<N extends keyof Plan>(name: N, value: unknown): Plan[N] | undefined {
  if (!object(value) || phaseProblems(name, value as Phase).length) return
  return copyPhase(value as Phase) as Plan[N]
}

/** Whether the phases stand in the order of a single plan. Otherwise the workout needs version 3. */
export function singlePlan(sections: readonly Pick<Section, 'phase' | 'begunBy'>[]) {
  return sections.every(({ phase, begunBy }, i) => {
    if (!i) return true
    const forward = phaseNames.indexOf(phase) - phaseNames.indexOf(sections[i - 1].phase)
    return forward > 0 || (!forward && begunBy === 'change')
  })
}

/**
 * Whether another plan began with `section`, right after the ridden `previous`. The order of phases
 * tells most of them. For a later phase the origin does, if a single plan cannot lead to it: on the
 * planned end the next phase always begins by itself, at any other time only the rider begins one.
 * A cooldown right after a warm-up skips the main part, which is up to the rider at any time.
 */
export function startsPlan(previous: Section, section: Section) {
  const { phase, begunBy, from } = section
  // Even if a plan was left before anything of it was ridden.
  if (phase === 'free') return false
  if (!singlePlan([previous, section])) return true
  const onTime = previous.seconds !== undefined && from === previous.from + previous.seconds
  const skipsMain = previous.phase === 'warmup' && phase === 'cooldown'
  return begunBy === (onTime && !skipsMain ? 'rider' : 'plan')
}

function decodeSections(value: unknown, clock: number): Section[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > maxStoredSections) return
  const sections: Section[] = []
  for (const [i, entry] of value.entries()) {
    if (!object(entry)) return
    const { phase, begunBy, from, to } = entry
    if (!one(phaseNames, phase) || !one(origins, begunBy) || !time(from)) return
    const plain =
      phase === 'free'
        ? object(entry.goal) && entry.goal.kind === 'free' && entry.seconds === undefined
          ? copyPhase({ goal: { kind: 'free' } })
          : undefined
        : decodePhase(phase, entry)
    if (!plain) return
    const previous = sections[i - 1]
    if (previous && previous.to !== from) return
    const running = i === value.length - 1
    if (running ? to !== undefined || clock < from : !time(to) || to <= from) return
    if (plain.seconds !== undefined && (running ? clock : (to as number)) > from + plain.seconds) return
    sections.push({ ...plain, phase, begunBy, from, ...(!running && { to: to as number }) })
  }
  return sections
}

function decodeMeasured(value: unknown): Measured | undefined {
  if (!object(value)) return
  const { powerW, heartRateBpm } = value
  const measured: Measured = {}
  if (powerW !== undefined) {
    if (!time(powerW) || powerW > signalBounds.maxPowerW) return
    measured.powerW = powerW
  }
  if (heartRateBpm !== undefined) {
    if (!time(heartRateBpm) || !heartRateBpm || heartRateBpm > signalBounds.maxHeartRateBpm) return
    measured.heartRateBpm = heartRateBpm
  }
  return measured
}

function decodeRequests(value: unknown, begin: number, clock: number): Request[] | undefined {
  if (!Array.isArray(value) || value.length > recordBounds.requests) return
  const requests: Request[] = []
  for (const entry of value) {
    if (!object(entry)) return
    const { seq, watts, previousWatts, reason, activeSeconds, phase } = entry
    const previous = requests[requests.length - 1]
    const measured = decodeMeasured(entry.measured)
    if (!Number.isInteger(seq) || (seq as number) < 1 || (seq as number) > signalBounds.maxSeq) return
    if (previous && seq !== previous.seq + 1) return
    if (!target(watts) || !target(previousWatts) || watts === previousWatts) return
    if (previous ? previousWatts !== previous.watts : seq === 1 && previousWatts !== null) return
    if (!(watts === null ? one(offReasons, reason) : one(targetReasons, reason))) return
    if (!time(activeSeconds) || activeSeconds > clock) return
    if (activeSeconds < (previous?.activeSeconds ?? begin)) return
    if (!one(phaseNames, phase) || !measured) return
    requests.push({
      seq: seq as number,
      watts,
      previousWatts,
      reason: reason as RequestReason,
      activeSeconds,
      phase,
      measured,
    })
  }
  return requests
}

/**
 * Checks a value from the journal or an imported file and returns a copy with the known fields
 * only. Never throws and never repairs: a workout is either usable as a whole or not at all.
 */
export function decodeWorkout(value: unknown): Decoded {
  const bad = (problem: StoredProblem): Decoded => ({ ok: false, problem })
  if (!object(value) || (value.version !== 2 && value.version !== 3)) return bad('version')
  const { version, clock, ceilingWatts, heldWatts } = value
  if (!time(clock) || clock > signalBounds.maxRideSeconds) return bad('sections')
  const sections = decodeSections(value.sections, clock)
  if (!sections || (version === 2 && !singlePlan(sections))) return bad('sections')
  const running = sections[sections.length - 1]
  const main = value.main === undefined ? undefined : decodePhase('main', value.main)
  const cooldown = value.cooldown === undefined ? undefined : decodePhase('cooldown', value.cooldown)
  // Exactly the warm-up still has a main part ahead of it.
  if (!main !== (running.phase !== 'warmup')) return bad('plan')
  if (value.cooldown !== undefined && (!cooldown || one(['cooldown', 'free'], running.phase)))
    return bad('plan')
  const requests = decodeRequests(value.requests, sections[0].from, clock)
  if (!requests || (running.goal.kind === 'free' && requests[requests.length - 1]?.watts))
    return bad('requests')
  if (!target(ceilingWatts) || !target(heldWatts)) return bad('limits')
  return {
    ok: true,
    workout: {
      version,
      ...(main && { main }),
      ...(cooldown && { cooldown }),
      sections,
      requests,
      clock,
      ceilingWatts,
      heldWatts,
    },
  }
}
