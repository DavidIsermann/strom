import { travelAt, type Footprint, type Motion, type Trip } from './motion'
import type { Outfit } from './wardrobe'

const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
/** Close to x, but starting from rest. Half of it is reached at x = soft. */
const gather = (x: number, soft: number) => (x * x) / (x + soft)
// Shares of the swing in which a shoe gathers speed and comes to rest again.
const pushOff = 0.35
const touchDown = 0.05
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Two steps in units of body scale. Runners mostly lengthen their stride and
 * keep the cadence. Walkers share a change of pace between both. */
export function strideLength(running: boolean, pace: number, manner: number) {
  return running
    ? (120 * pace) / (156 + 12 * (pace - 2.5) + 10 * (manner - 0.5))
    : 1.41 * (pace / 1.3) ** 0.55 * (0.97 + 0.06 * manner)
}

export type Step = {
  /** Ankle in body space, to the right, ahead and above the ground. */
  x: number
  d: number
  y: number
  pitch: number
  /** Direction, height and grade of the ground under this shoe relative to the body. */
  yaw: number
  rise: number
  grade: number
  /** Zero while planted, one in the middle of the swing. */
  air: number
}
export const footstep = (): Step => ({
  x: 0,
  d: 0,
  y: 0,
  pitch: 0,
  yaw: 0,
  rise: 0,
  grade: 0,
  air: 0,
})

/** Sample two world-space footprints and move between them only in swing.
 * Absolute times make a seek, a missed frame and a LOD change equivalent.
 *
 * The constants reproduce sagittal hip, knee and ankle curves of an easy run
 * and a comfortable walk. `tools/lauftechnik` prints the resulting angles. */
export function createStride(ankle: number, heel: number, toe: number) {
  let period = 1
  let stride = 1
  let trip: Trip | undefined
  let state: Motion
  let progress = 0
  let cos = 1
  let sin = 0
  const style = { support: 0, lead: 0, strike: 0, toeOff: 0, kick: 0, tempo: 0 }

  /** Phase of the left foot from its landing. Also selects the running style. */
  function clock(outfit: Outfit, motion: Motion) {
    const { running, height } = outfit
    state = motion
    trip = motion.trip
    const speed = trip ? trip.speed : outfit.speed
    stride = outfit.stride
    if (speed !== outfit.speed) stride *= (speed / outfit.speed) ** (running ? 0.8 : 0.55)
    const length = stride / height
    if (running) {
      // From a flat-footed shuffle to a quick stride with a high heel recovery.
      const tempo = Math.max(0, Math.min(1.2, (speed / height - 2.4) / 1.1))
      style.tempo = tempo
      style.support = 0.38 - 0.055 * tempo
      style.lead = 0.298 * length * style.support
      style.strike = 0.15 - 0.12 * outfit.manner
      style.toeOff = 0.8 + 0.12 * tempo
      style.kick = 0.06 + 0.07 * tempo + 0.02 * outfit.manner
    } else {
      style.tempo = Math.max(0.6, Math.min(1.3, speed / height / 1.3))
      style.support = 0.61
      style.lead = 0.229 * length
      style.strike = 0.25
      style.toeOff = 1.1
      style.kick = 0.02
    }
    if (!trip) return (motion.distance / stride + outfit.phase) % 1

    // Whole half-steps between push-off and the last landing. Both feet
    // are at rest at the ends, even when the route is shorter than a stride.
    const start = running ? 0.5 : style.support
    const steps = Math.max(1, Math.ceil(2 * ((trip.speed * trip.duration) / stride - 1 + start)))
    period = trip.duration / (steps * 0.5 + 1 - start)
    progress = travelAt(trip, trip.elapsed)
    cos = Math.cos(trip.heading)
    sin = Math.sin(trip.heading)
    return (start + trip.elapsed / period + (outfit.phase < 0.5 ? 0.5 : 0)) % 1
  }

  const mark: Footprint = { x: 0, y: 0, z: 0, heading: 0, slope: 0 }
  const from = { ...footstep(), along: 0 }
  const to = { ...footstep(), along: 0 }

  // Plant on the route itself, then express the footprint in the turning and
  // climbing frame of the body. The shoe stays put while the hips pass over.
  function contact(
    target: typeof from,
    route: Trip,
    time: number,
    { width, height }: Outfit,
    base: number,
    stance: number,
  ) {
    const start = time < 1e-6
    const resting = start || time > route.duration - period * 0.51
    target.along = resting
      ? (start ? 0 : route.length) + stance * height
      : travelAt(route, time) +
        style.lead *
          height *
          Math.min(1, (time + 0.145) / route.ramp, (route.duration - time) / route.ramp)
    route.locate(target.along, mark)
    const side = base * (resting ? 1.51 : 0.64) * width
    const x = mark.x - state.x + side * Math.cos(mark.heading)
    const z = mark.z - state.z - side * Math.sin(mark.heading)
    target.x = (x * cos - z * sin) / width
    target.d = -(x * sin + z * cos) / height
    target.rise = (mark.y - state.y) / height
    target.grade = mark.slope
    target.yaw = wrap(mark.heading - route.heading)
  }

  function step(foot: Step, p: number, outfit: Outfit, weight: number, stance: number, base: number) {
    const run = outfit.running
    const { support, strike, toeOff, kick, lead } = style
    // The opening run step begins partway through the normal flight phase.
    const first = run && trip && trip.elapsed < p * period - 1e-6
    const lift = first ? clamp(2 * p - 1) : clamp((p - support) / (1 - support))
    // Follow the push-off and arrive still moving forwards. The shoe is locked
    // at both contacts, so it gathers and loses that speed within a few frames.
    // An instant change would jerk the almost straight knee.
    const swing =
      smooth(lift) +
      (run ? 0.5 : 0.6) * gather(lift, pushOff) * (1 - lift) ** 2 -
      (run ? 0.45 : 0.04) * lift * lift * gather(1 - lift, touchDown)
    const roll = run ? 0.217 : 0.2
    const recover = run ? 0.4 : 0.012
    const pitch =
      weight *
      (strike * (1 - smooth(p / 0.112)) -
        toeOff * smooth((p - support + roll) / (roll + 0.03)) +
        (toeOff + strike) * smooth((lift - recover) / (0.97 - recover)))
    const pivot = pitch > 0 ? -heel : toe
    const rise = Math.sin(Math.PI * lift ** (run ? 1.1 : 0.6)) ** 2
    const push = pivot * (1 - Math.cos(pitch)) - ankle * Math.sin(pitch)
    const out = -Math.sign(base) * 0.08
    let clear = weight
    if (trip) {
      const touch = trip.elapsed - p * period
      contact(from, trip, touch, outfit, base, stance)
      contact(to, trip, touch + period, outfit, base, stance)
      const share = smooth(lift)
      foot.d = from.d + (to.d - from.d) * share
      foot.x = from.x + (to.x - from.x) * share
      foot.rise = from.rise + (to.rise - from.rise) * share
      foot.grade = from.grade + (to.grade - from.grade) * share
      foot.yaw = from.yaw + wrap(to.yaw - from.yaw) * share
      // A short first or last step still has to clear the ground.
      clear = Math.min(1, Math.abs(to.along - from.along) * 3)
      if (lift > 0 && lift < 1) {
        // Swing relative to the hips. While the body gathers speed or brakes,
        // the leg would otherwise arrive early and pull the pelvis down.
        const left = first ? trip.elapsed - (p - 0.5) * period : touch + support * period
        const a = from.along - travelAt(trip, left)
        const b = to.along - travelAt(trip, touch + period)
        const along = progress + a + ((b - a) * (swing - (1 - support) * lift)) / support
        const extra = (clear * (along - from.along - (to.along - from.along) * share)) / outfit.height
        foot.d += extra * Math.cos(foot.yaw)
        foot.x -= (extra * Math.sin(foot.yaw) * outfit.height) / outfit.width
        foot.rise += extra * foot.grade
        // Lift the shoe over a crest between the two footprints.
        trip.locate(from.along + (to.along - from.along) * share + extra * outfit.height, mark)
        foot.rise = Math.max(foot.rise, (mark.y - state.y) / outfit.height)
      }
    } else {
      foot.d = stance * (1 - weight) + weight * (lead + (stride / outfit.height) * (swing - p))
      foot.x = base * (1.51 - 0.87 * weight)
      foot.grade = state.slope * weight
      foot.rise = foot.d * foot.grade
      foot.yaw = 0
    }
    foot.air = clear * Math.sin(Math.PI * lift)
    // Roll over heel and ball in the direction of the planted shoe.
    const across = (-push * Math.sin(out) * outfit.width) / outfit.height
    const ahead = push * Math.cos(out)
    const c = Math.cos(foot.yaw),
      s = Math.sin(foot.yaw)
    foot.x += ((across * c - ahead * s) * outfit.height) / outfit.width
    const shift = ahead * c + across * s - (run ? weight * 0.217 * rise * (1 - lift) : 0)
    foot.d += shift
    foot.rise += shift * foot.grade
    // Height of the ankle over whichever sole edge is lower. Round the change
    // from toe to heel in the air, where the knee would show it as a twitch.
    const tip = Math.sin(pitch)
    const edge = Math.hypot(tip, 0.18 * foot.air)
    foot.y =
      ankle * Math.cos(pitch) +
      ((heel - toe) * tip + (heel + toe) * edge) / 2 +
      weight * kick * rise +
      (run ? 0.035 : 0.012) * foot.air
    foot.pitch = pitch
  }
  return { clock, step, style }
}
