import { move } from '../ride/physics'

/**
 * Where the finish of a ride lies, in metres that count on over several laps: `startM` plus the metres
 * ridden, like `Motion.distanceM`. Never wrapped to one lap here.
 *
 * A distance goal has one exact finish, known from the start. The finish of a time goal depends on how
 * the rest will be ridden. So there is none until shortly before the end. Then it is fixed once, in
 * sight of the rider, and never moves or vanishes again. The scene fades it in, see `FinishPlace.since`.
 * If the forecast is not calm by then, the ride has no finish line. Better none than a misleading one.
 *
 * The clock of the HUD alone decides when the goal is reached. The line may be crossed a few seconds
 * earlier or later, and crossing it ends nothing.
 *
 * Use one instance per ride and pass every completed second (`engine.samples`), not the frames drawn.
 * After a recovery, pass all recorded seconds to a new instance. The line is then the same as before.
 */
export interface FinishPlan {
  startM: number
  /** 0 without a distance goal. It outranks a time goal, as its place is exact. */
  targetKm: number
  /** 0 without a time goal. */
  targetMinutes: number
}

/** The part of a `RideFrame` that matters here. Seconds and metres of the ride, without pauses. */
export interface FinishFrame {
  seconds: number
  distanceM: number
  /** Virtual speed, not the one of the trainer's wheel. */
  speedMps: number
  /** One completed second of power. Older speed-only traces use the velocity trend. */
  powerW?: number
}

interface FinishRoad {
  /** As in the ride engine, percent, queried at absolute course metres. */
  gradeAt: (at: number) => number
  /** Speed limit ahead of tight bends in m/s, only on courses that have one. */
  limitAt?: (at: number) => number
  massKg: number
}

export function finishRoad(
  { gradeAt, limitAt }: Pick<FinishRoad, 'gradeAt' | 'limitAt'>,
  { weightKg, bikeKg }: { weightKg: number; bikeKg: number },
): FinishRoad {
  return { gradeAt, limitAt, massKg: weightKg + bikeKg }
}

export interface FinishPlace {
  /** On the scale of `Motion.distanceM`. */
  readonly line: number
  /**
   * Second of the ride from which the line exists, 0 for a distance goal. Show nothing before it and
   * derive the fade from the seconds since. Live ride, recovery and any jump in the replay then agree.
   */
  readonly since: number
}

/**
 * When the line of a time goal is fixed. Both upper limits have to be met: fast riders wait for the
 * metres, slow ones for the seconds. A later line is more accurate, an earlier one is seen for longer.
 */
export const fixing = {
  /** Metres to the line. This is also the greatest distance at which it can appear. */
  metres: { min: 40, max: 120 },
  /** Seconds left. */
  seconds: { min: 6, max: 16 },
} as const
/** The change of speed is measured over this many seconds and fades with the time constant. */
const trendSeconds = 3
const fadeSeconds = 15
/** The forecast is calm if the finish moved by less than one second of riding in this many seconds. */
const calmSeconds = 3
const calmShift = 1

/** Metres still to ride until the time is up, if the speed settles as it has begun to. */
function forecast(left: number, before: FinishFrame, { seconds, speedMps }: FinishFrame) {
  const trend = (speedMps - before.speedMps) / (seconds - before.seconds)
  const settled = fadeSeconds * (1 - Math.exp(-left / fadeSeconds))
  return Math.max(0, speedMps * left + trend * fadeSeconds * (left - settled))
}

export class FinishPosition {
  /** For the road and the map. Null as long as there is none. The object changes only with the line. */
  place: FinishPlace | null = null
  private readonly targetSeconds: number
  private count = 0
  /** The last completed seconds without a gap, just enough for the trend and the calm. */
  private recent: (FinishFrame & { projected?: number })[] = []

  constructor(
    private readonly plan: FinishPlan,
    private readonly road?: FinishRoad,
  ) {
    this.targetSeconds = plan.targetKm > 0 ? 0 : plan.targetMinutes * 60
    if (plan.targetKm > 0) this.place = { line: plan.startM + plan.targetKm * 1000, since: 0 }
  }

  /** Consume only new complete seconds. True once, when a time finish first needs a checkpoint. */
  consume(samples: readonly FinishFrame[]) {
    if (!this.targetSeconds || this.place) return false
    while (this.count < samples.length) {
      this.update(samples[this.count++])
      if (this.place) return true
    }
    return false
  }

  update({ seconds, distanceM, speedMps, powerW }: FinishFrame) {
    if (!(this.targetSeconds > 0) || !Number.isFinite(seconds + distanceM + speedMps)) return
    if (this.place) {
      if (seconds >= this.place.since) return
      // Back before the line existed, so this is another ride.
      this.place = null
      this.recent = []
    }
    // The last row of a recording can be a part of a second. The live ride never saw it.
    if (!Number.isInteger(seconds)) return
    const last = this.recent.at(-1)?.seconds
    if (last === seconds) return
    if (last !== seconds - 1) this.recent = []
    const left = this.targetSeconds - seconds
    if (left > fixing.seconds.max + calmSeconds + trendSeconds || left < fixing.seconds.min) return
    const now: FinishFrame & { projected?: number } = { seconds, distanceM, speedMps, powerW }
    this.recent.push(now)
    if (this.recent.length > trendSeconds + calmSeconds + 1) this.recent.shift()

    // At most one short simulation per completed second. Reuse the ride's physics and
    // the average power of the last three seconds, including the road beyond the next bend.
    const road = this.road
    if (road && this.recent.length > trendSeconds) {
      const watts =
        this.recent.slice(-trendSeconds).reduce((sum, f) => sum + (f.powerW ?? NaN), 0) / trendSeconds
      if (Number.isFinite(watts) && watts >= 0) {
        let motion = { speedMps, distanceM, ascentM: 0 }
        const grade = (d: number) => road.gradeAt(this.plan.startM + d)
        const { limitAt } = road
        const limit = limitAt && ((d: number) => limitAt(this.plan.startM + d))
        for (let i = 0; i < left; i++) {
          motion = move(motion, Math.min(1, left - i), watts, road.massKg, grade, limit)
        }
        now.projected = motion.distanceM
      }
    }
    if (this.recent.length <= trendSeconds + calmSeconds || left > fixing.seconds.max) return
    // Where the last few seconds, each on its own, expected the finish.
    const ends = this.recent
      .slice(trendSeconds)
      .map(
        (frame, i) =>
          frame.projected ??
          frame.distanceM + forecast(this.targetSeconds - frame.seconds, this.recent[i], frame),
      )
    const end = ends[calmSeconds]
    const metres = end - distanceM
    if (metres < fixing.metres.min || metres > fixing.metres.max) return
    if (Math.max(...ends) - Math.min(...ends) > calmShift * speedMps) return
    this.place = { line: this.plan.startM + end, since: seconds }
  }
}

/** The finish of a recorded ride, the same as during the ride. */
export function recordedFinish(plan: FinishPlan, samples: readonly FinishFrame[], road?: FinishRoad) {
  const finish = new FinishPosition(plan, road)
  finish.consume(samples)
  return finish.place
}
