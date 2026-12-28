import { describe, expect, it } from 'vitest'
import { RideEngine, type Reading } from '../ride'
import { createRider } from '../rider'
import { HALT_OUT_S, STRIDE_M, TOUCHDOWN, backpedal, nextGrounded, turnCrank } from '../rider/halt'
import type { Activity } from '../storage/journal'
import { defaults } from './profile'
import { review } from './replay'

const tau = 2 * Math.PI
type Leg = Reading & { seconds: number }

/** An invented ride through the real engine, never a recorded one. */
function record(legs: Leg[], grade: (metres: number) => number = () => 0, bottleMovesMs?: number[]) {
  const engine = new RideEngine(defaults, grade)
  for (const { seconds, ...reading } of legs) engine.advance(seconds, reading)
  const activity: Activity = {
    entry: {
      id: 'synthetic',
      revision: 1,
      startedAt: 1,
      updatedAt: 2,
      route: 'long',
      source: 'trainer',
      startM: 0,
      status: 'saved',
      targetMinutes: 0,
      calibrated: true,
      pauses: [],
      bottleMovesMs,
      state: engine.snapshot(engine.samples.length),
    },
    samples: engine.samples.slice(),
  }
  return activity
}
const play = (...args: Parameters<typeof record>) => review(record(...args), defaults).playback
type Playback = ReturnType<typeof play>

function pose(p: Playback, seconds: number) {
  p.seek(seconds)
  const { motion, along } = p.point()
  const playback: { phase: number; grounded?: number; behind?: number } = motion.playback!
  return { along, motion, phase: playback.phase, grounded: playback.grounded!, behind: playback.behind! }
}
function* walk(p: Playback, from = 0, until = p.duration, fps = 60) {
  for (let i = Math.ceil(from * fps); i <= until * fps; i++)
    yield { seconds: i / fps, ...pose(p, i / fps) }
}
const turned = (from: number, to: number) => to - from - tau * Math.round((to - from) / tau)

/** Up a 6 % ramp, a stop with the trainer still reporting 55 rpm, and away again. */
const stopAndGo: Leg[] = [
  { seconds: 12, powerW: 180, cadenceRpm: 80 },
  { seconds: 20, powerW: 0, cadenceRpm: 55 },
  { seconds: 15, powerW: 210, cadenceRpm: 75 },
]
const ramp = () => 6

describe('stops in the replay', () => {
  it('begins with one foot on the road and clips in while rolling away', () => {
    const p = play([{ seconds: 5, powerW: 150, cadenceRpm: 85 }])
    expect(pose(p, 0)).toMatchObject({ grounded: 1, behind: 0, phase: 0, along: 0 })
    let last = 1
    for (const at of walk(p)) {
      expect(at.grounded).toBeLessThanOrEqual(last)
      if (at.grounded >= TOUCHDOWN) expect(at.behind).toBeCloseTo(at.along, 9)
      expect(at.behind).toBeLessThan(STRIDE_M)
      last = at.grounded
    }
    expect(pose(p, HALT_OUT_S - 0.05).grounded).toBeGreaterThan(0)
    expect(pose(p, HALT_OUT_S + 0.02)).toMatchObject({ grounded: 0, behind: 0 })
  })

  it('keeps standing until the first recorded movement, however long that takes', () => {
    const p = play([
      { seconds: 40, powerW: 0, cadenceRpm: 55 },
      { seconds: 4, powerW: 150, cadenceRpm: 80 },
    ])
    for (const at of walk(p, 0, 40, 10)) expect(at).toMatchObject({ grounded: 1, behind: 0, phase: 0 })
    expect(pose(p, 40.3).grounded).toBeLessThan(1)
    expect(pose(p, 42).grounded).toBe(0)
  })

  it('touches down only at standing wheels and never pedals forwards at 55 rpm and zero watts', () => {
    const p = play(stopAndGo, ramp)
    let last = pose(p, 12)
    let stood = 0
    for (const at of walk(p, 12, 32)) {
      if (at.grounded > last.grounded && at.grounded >= TOUCHDOWN) expect(at.along).toBe(last.along)
      if (at.grounded === 1) {
        stood++
        expect(at.motion.cadenceRpm).toBe(55) // The reading itself stays as recorded.
        expect(turned(last.phase, at.phase)).toBeLessThan(1e-9)
      }
      last = at
    }
    expect(stood).toBeGreaterThan(8 * 60)
    expect(backpedal(last.phase)).toBeLessThan(0.001)
    expect(pose(p, 36).grounded).toBe(0)
  })

  it('moves without a jump at any playback rate, across every second and stop', () => {
    const p = play(stopAndGo, ramp)
    for (const fps of [60, 144]) {
      let last = pose(p, 0)
      for (const at of walk(p, 0, p.duration, fps)) {
        expect(Math.abs(at.grounded - last.grounded)).toBeLessThan(1.6 / HALT_OUT_S / fps)
        expect(Math.abs(at.behind - last.behind)).toBeLessThan(1.5 / fps)
        expect(Math.abs(turned(last.phase, at.phase))).toBeLessThan(((85 / 60) * tau) / fps)
        last = at
      }
    }
  })

  it('shows the same pose forwards, backwards and after any jump', () => {
    const p = play(stopAndGo, ramp)
    const times = Array.from({ length: 471 }, (_, i) => i / 10)
    const shown = ({ grounded, behind, phase, along }: ReturnType<typeof pose>) => [
      grounded,
      behind,
      phase,
      along,
    ]
    const forwards = times.map((t) => shown(pose(p, t)))
    const backwards = [...times].reverse().map((t) => shown(pose(p, t)))
    expect(backwards.reverse()).toEqual(forwards)
    for (let i = 0; i < times.length; i++) {
      const k = (i * 197) % times.length
      expect(shown(pose(p, times[k]))).toEqual(forwards[k])
    }
    expect(shown(pose(play(stopAndGo, ramp), 27.3))).toEqual(shown(pose(p, 27.3)))
  })

  it('coasts downhill without power, even from a standstill', () => {
    const p = play([{ seconds: 30, powerW: 0, cadenceRpm: 0 }], () => -3)
    for (const at of walk(p, 1.5, 30, 20))
      expect(at).toMatchObject({ grounded: 0, behind: 0, phase: pose(p, 2).phase })
    const rolling = play(
      [
        { seconds: 20, powerW: 160, cadenceRpm: 80 },
        { seconds: 40, powerW: 0, cadenceRpm: 55 },
      ],
      (m) => (m < 60 ? 0 : -2),
    )
    for (const at of walk(rolling, 2, 60, 20)) expect(at.grounded).toBe(0)
    // At speed the crank follows the reading, also at zero watts.
    expect(turned(pose(rolling, 40).phase, pose(rolling, 40.2).phase)).toBeCloseTo(
      (55 / 60) * tau * 0.2,
      5,
    )
  })

  it('stands at the same moment with and without a bottle in the hand', () => {
    const bare = play(stopAndGo, ramp)
    const p = play(stopAndGo, ramp, [14000])
    let standing = 0
    for (const at of walk(p, 14, 25)) {
      const { grounded, phase, behind } = pose(bare, at.seconds)
      expect(at).toMatchObject({ grounded, phase, behind })
      const { drinkPhase = 0 } = at.motion
      if (drinkPhase > 0 && drinkPhase < 0.84 && at.grounded === 1) standing++
    }
    expect(standing).toBeGreaterThan(30)
  })

  it('follows a reported cadence in the saddle and holds it back to the wheels at the stop', () => {
    const p = play(stopAndGo, ramp)
    let last = pose(p, 12)
    let seated = 0,
      held = 0
    for (const at of walk(p, 12 + 1 / 60, 32)) {
      const step = turned(last.phase, at.phase)
      if (at.grounded === 0) {
        seated++
        expect(step).toBeCloseTo((55 / 3600) * tau, 5)
      } else if (last.grounded >= 0.14) {
        held++
        expect(step).toBeLessThan(((at.along - last.along) * tau) / 2.6 + 1e-4)
      }
      last = at
    }
    expect(seated).toBeGreaterThan(60)
    expect(held).toBeGreaterThan(600)
  })

  it('matches the live loop through a stop', () => {
    const p = play(stopAndGo, ramp)
    let { grounded, phase, along } = pose(p, 0)
    for (const at of walk(p, 1 / 60)) {
      const speedMps = (at.along - along) * 60
      along = at.along
      const powerW = p.point().powerW
      grounded = nextGrounded(grounded, 1 / 60, { speedMps, powerW, gradePercent: 6 })
      phase = turnCrank(phase, 1 / 60, at.motion.cadenceRpm, speedMps, grounded)
      expect(at.grounded).toBeCloseTo(grounded, 6)
      expect(Math.abs(turned(phase, at.phase))).toBeLessThan(1e-4)
    }
  })

  it('plants the shoe of the actual figure on one spot until it lifts off', () => {
    const p = play(stopAndGo, ramp)
    const rider = createRider({
      jersey: '#ff4824',
      bike: '#f5efdf',
      skin: '#bd7855',
      helmet: '#1c2028',
      build: 'regular',
      wheels: 'aero',
    })
    const shoe = rider.root.getObjectByName('Left shoe')!
    let spot: ReturnType<typeof shoe.position.clone> | undefined
    let planted = 0
    for (const at of walk(p, 31, 33.5, 120)) {
      const { motion } = at
      rider.seek(
        motion.playback!,
        motion.speedMps,
        motion.cadenceRpm,
        0,
        0,
        0,
        motion.drinkPhase,
        at.grounded,
        at.behind,
      )
      const now = shoe.position.clone()
      now.z -= at.along
      if (at.grounded >= 0.999) spot ??= now
      if (spot && at.grounded >= TOUCHDOWN) {
        planted++
        // Along the road. In height the shoe's origin rises a little with the heel.
        expect(Math.abs(now.z - spot.z)).toBeLessThan(0.0002)
        expect(now.distanceTo(spot)).toBeLessThan(0.002)
      }
    }
    expect(planted).toBeGreaterThan(130)
    rider.dispose()
  })

  it('keeps the shoe within reach if recorded speeds jump', () => {
    const saved = record(stopAndGo, ramp)
    const samples = saved.samples.map((row, i) =>
      i < 32 ? row : { ...row, distanceM: row.distanceM + 12 * (i - 31), speedMps: 12 },
    )
    const { frame } = saved.entry.state
    const entry = {
      ...saved.entry,
      state: {
        ...saved.entry.state,
        frame: { ...frame, distanceM: samples.at(-1)!.distanceM, speedMps: 12 },
      },
    }
    const p = review({ entry, samples }, defaults).playback
    for (const at of walk(p, 31, 35)) {
      expect(at.behind).toBeGreaterThanOrEqual(0)
      expect(at.behind).toBeLessThanOrEqual(0.25)
    }
    expect(pose(p, 34)).toMatchObject({ grounded: 0, behind: 0 })
  })

  it('reads a handful of seconds per seek, not the whole ride', () => {
    const saved = record([
      { seconds: 1800, powerW: 180, cadenceRpm: 85 },
      { seconds: 1800, powerW: 0, cadenceRpm: 55 },
      { seconds: 60, powerW: 180, cadenceRpm: 85 },
    ])
    let reads = 0
    const samples = new Proxy(saved.samples, {
      get(rows, key, self) {
        if (typeof key === 'string' && /^\d+$/.test(key)) reads++
        return Reflect.get(rows, key, self)
      },
    })
    const p = review({ ...saved, samples }, defaults).playback
    reads = 0
    for (let i = 0; i < 100; i++) pose(p, (i * 1237) % 3660)
    expect(reads).toBeLessThanOrEqual(200)
    expect(pose(p, 3500)).toMatchObject({ grounded: 1, behind: 0 })
  })
})
