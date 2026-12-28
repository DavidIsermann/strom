import { t } from '../i18n'
import type { Circuit } from '../world/course'
import { clamp } from './lanes'
import { fixed } from './format'

export const goalKinds = ['minutes', 'km', 'laps'] as const
export type GoalKind = (typeof goalKinds)[number]
export type Goal = { targetMinutes: number; targetKm: number }
export const noGoal: Goal = { targetMinutes: 0, targetKm: 0 }

export type Scale = { readonly min: number; readonly max: number }
/** The three goal lanes share one time scale in minutes. This one serves usual rides. */
export const span: Scale = { min: 5, max: 120 }
/** For planned goals that end before the usual scale begins. */
const short: Scale = { min: 0, max: 10 }
/** The same bounds as in the profile. */
const limits = { minutes: 720, km: 500 } as const
const slack = 1e-6
/** Before the first recorded ride. */
export const usualPace = 0.4

/** Whole laps to the metre, so that the goal lies on the line where the lap ends. */
const lapKm = (laps: number, course: Circuit) => (laps * course.length) / 1000
/** A distance for a field with a 100 m step. Whole laps are finer than that. The field shows them
 * rounded, and the goal itself stays exact until the rider types another one. */
export const fieldKm = (km: number) => Math.round(km * 10) / 10

/** Only the lap lane sets whole laps. A typed distance close to a lap stays a distance. */
function lapsOf(km: number, course: Circuit) {
  const laps = Math.round(km / (course.length / 1000))
  return laps > 0 && Math.abs(lapKm(laps, course) - km) < slack ? laps : undefined
}

export function readGoal({ targetMinutes, targetKm }: Goal, course: Circuit, pace: number) {
  const laps = targetKm ? lapsOf(targetKm, course) : undefined
  const kind: GoalKind | null = targetMinutes ? 'minutes' : laps ? 'laps' : targetKm ? 'km' : null
  const km = targetKm || targetMinutes * pace
  return {
    kind,
    minutes: targetMinutes || km / pace,
    km,
    laps: laps ?? km / (course.length / 1000),
  }
}

function scaleFor(minutes: number): Scale {
  if (!minutes || (minutes > span.min - slack && minutes < span.max + slack)) return span
  if (minutes < span.min) return short
  let max = span.max * 2
  while (minutes > max + slack) max *= 2
  return { min: span.min, max }
}
/** The usual scale, or a wider or finer one when the goal lies outside it. */
export const goalScale = (goal: Goal, course: Circuit, pace: number) =>
  scaleFor(readGoal(goal, course, pace).minutes)

/** Steps of a lane in its own unit, and the first and last step on a scale. */
function grid(kind: GoalKind, scale: Scale, course: Circuit, pace: number) {
  const lap = course.length / 1000
  const perMinute = { minutes: 1, km: pace, laps: pace / lap }[kind]
  const limit = { ...limits, laps: limits.km / lap }[kind]
  const step = (scale === short ? { minutes: 1, km: 0.1, laps: 1 } : { minutes: 5, km: 1, laps: 1 })[
    kind
  ]
  const low = Math.max(1, Math.ceil((scale.min * perMinute) / step - slack))
  const high = Math.floor(Math.min(limit, scale.max * perMinute) / step + slack)
  return { perMinute, limit, step, low, high: Math.max(low, high) }
}
/** The arrow keys may leave a long scale. Only the bounds of the profile stop them. */
const keyScale = (scale: Scale): Scale =>
  scale.max > span.max ? { min: scale.min, max: Infinity } : scale

/** Largest value a lane can be set to, in its own unit. */
export function goalMost(kind: GoalKind, scale: Scale, course: Circuit, pace: number) {
  const { high, step } = grid(kind, keyScale(scale), course, pace)
  return +(high * step).toFixed(1)
}

/** Snap a point on the shared scale to the unit of the lane. */
export function goalAt(
  kind: GoalKind,
  minutes: number,
  course: Circuit,
  pace: number,
  scale = span,
): Goal {
  const { perMinute, step, low, high } = grid(kind, scale, course, pace)
  const n = clamp(Math.round((minutes * perMinute) / step), low, high)
  if (kind === 'minutes') return { targetMinutes: n * step, targetKm: 0 }
  return { targetMinutes: 0, targetKm: kind === 'laps' ? lapKm(n, course) : +(n * step).toFixed(1) }
}

/** The next step of the lane in the given direction. At the end of its range the goal stays as it is. */
export function stepGoal(kind: GoalKind, goal: Goal, by: 1 | -1, course: Circuit, pace: number): Goal {
  const now = readGoal(goal, course, pace)
  const { perMinute } = grid(kind, span, course, pace)
  const from = now.kind ? now[kind] : kind === 'laps' ? 0 : 20 * perMinute
  const scale = scaleFor(from / perMinute)
  const { step } = grid(kind, scale, course, pace)
  const n = by > 0 ? Math.floor(from / step + slack) + 1 : Math.ceil(from / step - slack) - 1
  const next = goalAt(kind, (n * step) / perMinute, course, pace, keyScale(scale))
  if (now.kind && (readGoal(next, course, pace)[kind] - from) * by <= 0)
    return { targetMinutes: goal.targetMinutes, targetKm: goal.targetKm }
  return next
}

/** A round step that puts at most five marks on a scale. */
function roundStep(reach: number) {
  const power = 10 ** Math.floor(Math.log10(reach / 5))
  return power * [1, 2, 5, 10].find((n) => reach / (n * power) <= 5 + slack)!
}

export function goalMarks(kind: GoalKind, course: Circuit, pace: number, scale = span) {
  if (scale !== span) {
    const { perMinute, limit } = grid(kind, scale, course, pace)
    const reach = scale.max * perMinute
    const step =
      kind === 'minutes' && scale !== short
        ? scale.max / 4
        : Math.max(kind === 'laps' ? 1 : 0, roundStep(reach))
    const count = Math.floor(Math.min(reach, limit) / step + slack)
    return Array.from({ length: count }, (_, i) => (i + 1) * step).map((n) => ({
      at: n / perMinute,
      text: number(n),
    }))
  }
  if (kind === 'minutes') return [30, 60, 90, 120].map((n) => ({ at: n, text: String(n) }))
  const lap = course.length / 1000
  const reach = span.max * pace
  const values =
    kind === 'km'
      ? (reach > 45 ? [15, 30, 45, 60, 75] : [10, 20, 30, 40]).filter((n) => n <= reach)
      : Array.from({ length: Math.floor(reach / lap) }, (_, i) => i + 1)
  const each = kind === 'laps' ? Math.ceil(values.length / 6) : 1
  return values
    .filter((n) => n % each === 0 || kind === 'km')
    .map((n) => ({ at: (n * (kind === 'laps' ? lap : 1)) / pace, text: String(n) }))
}

const number = (n: number) => fixed(n, Number.isInteger(+n.toFixed(1)) ? 0 : 1)
/** Whether the goal is set to this very value, rather than converted at the usual pace. */
export const isExact = (kind: GoalKind, goal: Goal, value: ReturnType<typeof readGoal>) =>
  value.kind === kind || (kind === 'km' && !!goal.targetKm)

export function goalText(kind: GoalKind, value: ReturnType<typeof readGoal>, exact: boolean) {
  const n = value[kind]
  const unit = {
    minutes: ' min',
    km: ' km',
    laps: +n.toFixed(1) === 1 ? t(' Runde', ' lap') : t(' Runden', ' laps'),
  }[kind]
  // Whole numbers are enough for an estimate, except for the first two kilometres.
  const whole = !exact && (kind === 'minutes' || (kind === 'km' && n >= 2))
  const least = whole ? 1 : 0.1
  if (n > 0 && n < least / 2) return '< ' + number(least) + unit
  return (exact ? '' : 'ca. ') + number(whole ? Math.round(n) : n) + unit
}
