import { followRoad, nextGrounded, turnCrank } from '../rider/halt'

/** Resolution of the reconstruction, as in the live view. Seeks interpolate in between. */
const STEPS_PER_SECOND = 60
/** Freewheeling faster than this never ends in a stop within the same second.
 * Well above the speed at which halt.ts starts to take the foot down. */
const COASTING_MPS = 2.5
/** Only a gap in the recorded speeds could leave the shoe further behind than a leg reaches. */
const REACH_M = 0.25
/** Turns still missing to the resting crank that nobody can see. */
const SETTLED_TURNS = 1e-6

/** Where one recorded second leaves off and the next one continues. */
export interface HaltState {
  grounded: number
  /** Crank revolutions since the start, including the way back at a stop. */
  turns: number
  trail: { behind: number; drift: number }
  /** Nothing moves any more until the bike does. */
  settled?: Float64Array
}

/** Every ride begins with one foot on the road and the crank ready for the first push. */
export const beforeStart = (): HaltState => ({
  grounded: 1,
  turns: 0,
  trail: { behind: 0, drift: 0 },
})

export interface RecordedSecond {
  /** Length of the interval. Only the last one of a ride is shorter than a second. */
  dt: number
  powerW: number
  /** From pedalSpeed(), as in the live view: reported, or estimated and already limited. */
  cadenceRpm: number
  gradePercent: number
  /** The slower of the speeds before and after. */
  speedMps: number
  /** The replay's own odometer over the interval, from 0 to 1. */
  metresAt: (t: number) => number
  /** Not read. A bottle changes the pose of a stop, never its timing. */
  drinkAt?: (t: number) => number
}

/**
 * Carry the foot and the crank through one recorded second. Returns undefined
 * in the saddle, where the crank simply follows the reading, and otherwise
 * evenly spaced triplets for haltAt(). Runs once per ride, never while seeking.
 */
export function recordHalt(state: HaltState, second: RecordedSecond): Float64Array | undefined {
  const { dt, powerW, cadenceRpm, gradePercent, speedMps, metresAt } = second
  const riding = state.grounded === 0
  if (riding && (powerW > 0 || speedMps > COASTING_MPS)) return undefined
  const start = metresAt(0)
  const still = metresAt(1) === start && powerW === 0
  // A long stop at a café costs one shared entry.
  if (still && state.settled) return state.settled
  state.settled = undefined

  const { trail } = state
  const before = state.turns
  const steps = Math.max(1, Math.ceil(dt * STEPS_PER_SECOND - 1e-6))
  const step = dt / steps
  const samples = new Float64Array(3 * (steps + 1))
  const store = (i: number) =>
    samples.set([state.grounded, state.turns, Math.min(REACH_M, trail.behind)], 3 * i)
  store(0)
  let metres = start
  let stopped = false
  for (let i = 1; i <= steps; i++) {
    const next = metresAt(i / steps)
    // Taken from the odometer that moves the bike, so the planted shoe cannot slide.
    const speed = Math.max(0, next - metres) / step
    metres = next
    const was = state.grounded
    state.grounded = nextGrounded(state.grounded, step, {
      speedMps: speed,
      powerW,
      // The recording already shows that a bike without motion stands, even on a slope.
      gradePercent: speed > 0 ? gradePercent : Math.max(0, gradePercent),
    })
    state.turns =
      turnCrank(state.turns * 2 * Math.PI, step, cadenceRpm, speed, state.grounded) / (2 * Math.PI)
    followRoad(
      trail,
      step,
      { grounded: was, speedMps: speed },
      { grounded: state.grounded, speedMps: speed },
    )
    if (state.grounded > 0) stopped = true
    store(i)
  }
  if (riding && !stopped) {
    // Freewheeled right through. Leave the crank to the exact sum of the readings.
    state.turns = before
    return undefined
  }
  if (still && samples[0] === 1 && Math.abs(state.turns - before) < SETTLED_TURNS)
    state.settled = samples.slice(-3)
  return samples
}

/** The recorded pose at a fraction of its second, in any order. */
export function haltAt(samples: Float64Array, t: number) {
  const last = samples.length / 3 - 1
  const at = t * last
  const i = Math.min(Math.floor(at), Math.max(0, last - 1))
  const value = (k: number) => {
    const from = samples[3 * i + k]
    return last ? from + (samples[3 * (i + 1) + k] - from) * (at - i) : from
  }
  return { grounded: value(0), turns: value(1), behind: value(2) }
}
