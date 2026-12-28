import { describe, expect, it } from 'vitest'
import { RideEngine } from '../ride'
import type { Activity } from '../storage/journal'
import { circuits } from '../world/course'
import { review } from './replay'
import { defaults } from './profile'

function activity(duration = 2.375): Activity {
  const engine = new RideEngine(defaults, () => 0)
  const startM = circuits.long.length - 1
  engine.advance(Math.min(duration, 1), { powerW: 160, cadenceRpm: 75, heartRateBpm: 128 })
  if (duration > 1) engine.advance(Math.min(duration - 1, 1), { powerW: 0 })
  if (duration > 2) engine.advance(duration - 2, { powerW: 128, cadenceRpm: 90, heartRateBpm: 134 })
  return {
    entry: {
      id: 'local',
      revision: 1,
      startedAt: 1,
      updatedAt: 2,
      route: 'long',
      source: 'trainer',
      startM,
      status: 'saved',
      targetMinutes: 0,
      calibrated: true,
      pauses: [{ at: 1, duration: 245 }],
      state: engine.snapshot(engine.samples.length),
    },
    samples: engine.samples.slice(),
  }
}
describe('3D training review', () => {
  it('inverts the interpolated distance without moving playback or including pauses', () => {
    const { playback } = review(activity(), defaults, 0.3)
    const points = [0, 0.07, 0.4, 0.96, 1, 1.3, 1.9999, 2, 2.1, 2.375]
    for (const seconds of points) {
      playback.seek(seconds)
      const before = playback.snapshot()
      expect(playback.timeAt(playback.point().along)).toBeCloseTo(seconds, 7)
      expect(playback.snapshot()).toBe(before)
      expect(playback.seconds).toBe(seconds)
    }
    for (const value of [-1, NaN, Infinity, playback.travelledM + 0.001]) {
      expect(playback.timeAt(value)).toBeUndefined()
    }
  })

  it('finds arrival at a stationary spot rather than the last second spent there', () => {
    const a = activity(4)
    const first = a.samples[0].distanceM
    const saved = {
      ...a,
      samples: a.samples.map((s, i) =>
        i === 1 || i === 2 ? { ...s, distanceM: first, speedMps: 0 } : s,
      ),
    }
    const { playback } = review(saved, defaults)
    expect(playback.timeAt(first)).toBe(1)
    expect(playback.timeAt(first + 0.05)).toBeGreaterThan(3)
  })
  it('starts on the recorded course, crosses a lap seam and matches every recorded distance', () => {
    const saved = activity()
    const before = JSON.stringify(saved)
    const { playback: p, options } = review(saved, defaults)
    expect(options.route).toBe('long')
    expect(p.duration).toBe(2.375)
    expect(p.point().motion.distanceM).toBe(saved.entry.startM)
    expect(p.point().motion.speedMps).toBe(0)
    let last = 0
    for (let i = 0; i < 2400; i++) {
      p.seek(i / 1000)
      const point = p.point()
      expect(point.along).toBeGreaterThanOrEqual(last)
      expect(point.motion.distanceM).toBeCloseTo(saved.entry.startM + point.along, 9)
      last = point.along
    }
    for (const frame of [...saved.samples, saved.entry.state.frame]) {
      p.seek(frame.seconds)
      expect(p.point().along).toBeCloseTo(frame.distanceM, 9)
      expect(p.point().motion.speedMps).toBeCloseTo(frame.speedMps, 9)
    }
    expect(p.point().motion.distanceM).toBeGreaterThan(circuits.long.length)
    expect(JSON.stringify(saved)).toBe(before)
  })
  it('uses the average of each recorded interval, skips pauses and leaves missing pulse blank', () => {
    const { playback: p } = review(activity(), defaults, 1)
    expect(p.point()).toMatchObject({ heartRateBpm: 128, powerW: 160 })
    p.seek(1.75)
    expect(p.point().heartRateBpm).toBeUndefined()
    expect(p.point().motion.cadenceRpm).toBe(0)
    // The push-off turns the crank no further than the wheels allow, then it freewheels.
    const rolling = p.point().motion.playback!.phase
    expect(rolling).toBeGreaterThan(0)
    expect(rolling).toBeLessThan(1.25 * 2 * Math.PI)
    p.seek(1)
    expect(p.point().motion.playback?.phase).toBeCloseTo(rolling)
    p.seek(2.125)
    const end = p.point()
    expect(end.heartRateBpm).toBe(134)
    expect(end.powerW).toBe(128)
    expect(end.motion.playback?.phase).toBeCloseTo(rolling + 0.375 * Math.PI)
    p.seek(0)
    p.seek(2.125)
    expect(p.point().along).toBe(end.along)
    expect(p.point().motion.playback?.phase).toBe(end.motion.playback?.phase)
    expect(p.point().motion.playback?.cut).toBeGreaterThan(end.motion.playback!.cut)
  })
  it('supports a ride shorter than a second and clamps seeks at both ends', () => {
    const { playback: p } = review(activity(0.17), defaults, -20)
    expect(p.seconds).toBe(0)
    expect(p.point().heartRateBpm).toBe(128)
    p.seek(5)
    expect(p.seconds).toBe(0.17)
    expect(p.playing).toBe(false)
    expect(p.point().along).toBeGreaterThan(0)
    p.seek(NaN)
    expect(p.seconds).toBe(0.17)
    p.toggle()
    expect([p.playing, p.seconds]).toEqual([true, 0])
    p.tick(5)
    p.tick(250)
    expect(p.seconds).toBe(0.17)
    expect(p.playing).toBe(false)
  })
  it('excludes loading, hidden-tab and paused time and applies replay speed locally', () => {
    const { playback: p } = review(activity(80), defaults)
    p.tick(20000)
    p.tick(20100)
    expect(p.seconds).toBeCloseTo(0.1)
    p.nextRate()
    p.tick(20200)
    expect(p.seconds).toBeCloseTo(0.3)
    p.suspend()
    p.tick(3600000)
    expect(p.seconds).toBeCloseTo(0.3)
    p.toggle()
    p.tick(3600180)
    p.toggle()
    p.tick(3600500)
    expect(p.seconds).toBeCloseTo(0.3)
    p.nextRate()
    p.nextRate()
    p.tick(3600700)
    expect(p.seconds).toBeCloseTo(0.4)
  })
  it('frames photos at the same crank angle and can continue from that exact instant', () => {
    const { playback: p } = review(activity(10), defaults, 1.37)
    const pose = p.point()
    p.framePhoto(Math.PI, 0.3, 1.5)
    expect(p.playing).toBe(false)
    expect(p.orbit?.zoom).toBe(1.5)
    p.framePhoto(0, 100, 100)
    expect(p.orbit).toMatchObject({ lift: 1.22, zoom: 2.75 })
    p.tick(10590)
    expect(p.point().motion.playback?.phase).toBe(pose.motion.playback?.phase)
    expect(p.point().along).toBe(pose.along)
    p.toggle()
    p.tick(40200)
    p.tick(40300)
    expect(p.seconds).toBeCloseTo(1.47)
    expect(p.orbit).toBeDefined()
    p.resetView()
    expect(p.orbit).toBeUndefined()
    expect(p.playing).toBe(true)
  })
  it('rejects empty or incomplete data before replacing the view', () => {
    expect(() => review(activity(0), defaults)).toThrow()
    expect(() => review({ ...activity(8), samples: [] }, defaults)).toThrow()
    const saved = activity(8.125)
    expect(() => review({ ...saved, samples: saved.samples.slice(1) }, defaults)).toThrow()
    for (const change of [{ seconds: 2 }, { speedMps: NaN }, { distanceM: -1 }]) {
      const samples = saved.samples.map((row, i) => (i === 3 ? { ...row, ...change } : row))
      expect(() => review({ ...saved, samples }, defaults)).toThrow()
    }
  })
})
