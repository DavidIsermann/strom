import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { strideLength } from '../../src/promenade-people/gait'
import { createMotion, type Pedestrian } from '../../src/promenade-people/motion'
import { bone, createRig, leg } from '../../src/promenade-people/rig'
import { dress, type Outfit } from '../../src/promenade-people/wardrobe'
import type { XYZ } from '../../src/world/path'
import { filmstrip } from './filmstrip'
import { angles, slip } from './measure'

type Action = 'walk' | 'run'
const person = (action: Action, path: XYZ[]): Pedestrian => ({
  x: 0,
  y: 0,
  z: 0,
  heading: 0,
  action,
  path,
})
const straight = [{ x: 0, y: 0, z: -60 }]

function look(action: Action, pace: number, manner: number): Outfit {
  const base = dress(person(action, straight), 2)
  return {
    ...base,
    phone: false,
    pack: false,
    phase: 0,
    manner,
    speed: pace * base.height,
    stride: base.height * strideLength(action === 'run', pace, manner),
  }
}

/** Joint angles of the left leg from one landing to the next at full pace. */
function cycle(outfit: Outfit, count = 40) {
  const pose = createRig()
  return Array.from({ length: count }, (_, i) => {
    const distance = (i / count) * outfit.stride
    const state = { x: 0, y: 0, z: 0, heading: 0, slope: 0, turn: 0, speedFraction: 1, distance }
    return angles(pose(outfit, state, 0), 0)
  })
}
const range = (list: number[]) => [Math.min(...list), Math.max(...list)]
const during = (list: ReturnType<typeof cycle>, a: number, b: number) =>
  list.slice(Math.round(a * list.length), Math.round(b * list.length) + 1)

describe('Lauftechnik', () => {
  it.each([
    [2.4, 0],
    [2.6, 1],
    [2.9, 0.5],
    [3.3, 0],
    [3.5, 1],
  ])('runs tall over the standing leg at pace %f, manner %f', (pace, manner) => {
    const steps = cycle(look('run', pace, manner))
    const stance = during(steps, 0.05, 0.3).map((a) => a.knee)
    expect(steps[0].knee).toBeGreaterThan(6)
    expect(steps[0].knee).toBeLessThan(25)
    expect(Math.max(...stance)).toBeGreaterThan(33)
    expect(Math.max(...stance)).toBeLessThan(48)
    const [, fold] = range(steps.map((a) => a.knee))
    expect(fold).toBeGreaterThan(75)
    expect(fold).toBeLessThan(118)
    const [back, front] = range(steps.map((a) => a.thigh))
    expect(back).toBeLessThan(-10)
    expect(front).toBeGreaterThan(30)
    expect(front).toBeLessThan(58)
    const [low, high] = range(steps.map((a) => a.hip))
    expect(high - low).toBeGreaterThan(0.04)
    expect(high - low).toBeLessThan(0.09)
    const [open, bent] = range(steps.map((a) => a.elbow))
    expect(open).toBeGreaterThan(60)
    expect(bent).toBeLessThan(120)
  })

  it.each([
    [1.05, 0.2],
    [1.3, 0.5],
    [1.5, 1],
  ])('walks with an almost straight standing knee at pace %f, manner %f', (pace, manner) => {
    const steps = cycle(look('walk', pace, manner))
    expect(steps[0].knee).toBeLessThan(18)
    expect(Math.max(...during(steps, 0.2, 0.4).map((a) => a.knee))).toBeLessThan(18)
    const [, fold] = range(steps.map((a) => a.knee))
    expect(fold).toBeGreaterThan(50)
    expect(fold).toBeLessThan(72)
    const [low, high] = range(steps.map((a) => a.hip))
    expect(high - low).toBeLessThan(0.058)
  })

  it('lengthens the stride with pace at a plausible cadence, also beside a faster companion', () => {
    for (const manner of [0, 1])
      for (const [action, slow, fast, low, high] of [
        ['walk', 1.1, 1.55, 95, 128],
        ['run', 2.4, 3.6, 148, 178],
      ] as const) {
        const outfit = look(action, slow, manner)
        let last = 0
        for (const pace of [slow, (slow + fast) / 2, fast]) {
          const sample = createMotion(person(action, straight), pace * outfit.height)
          const pose = createRig()
          // Count the landings of the left shoe on the cruising stretch.
          let landings = 0,
            down = true
          const { duration, ramp } = sample(0).trip!
          for (let t = ramp; t < duration - ramp; t += 0.01) {
            const y = pose(outfit, sample(t), t)[bone.shin].elements[6]
            const now = y > 0
            if (now && !down) landings++
            down = now
          }
          const cadence = (120 * landings) / (duration - 2 * ramp)
          expect(cadence).toBeGreaterThan(low)
          expect(cadence).toBeLessThan(high)
          const stride = (120 * pace) / cadence
          expect(stride).toBeGreaterThan(last)
          last = stride
        }
      }
  })

  it('separates an easy jog from a tempo run in more than speed', () => {
    const jog = cycle(look('run', 2.5, 0.1)),
      tempo = cycle(look('run', 3.4, 0.9))
    const span = (list: typeof jog, key: 'knee' | 'arm') => {
      const [a, b] = range(list.map((v) => v[key]))
      return b - a
    }
    expect(span(tempo, 'knee')).toBeGreaterThan(span(jog, 'knee') + 10)
    expect(span(tempo, 'arm')).toBeGreaterThan(span(jog, 'arm') + 8)
    // The jogger rolls in over the heel, the faster runner lands almost flat.
    expect(jog[0].ankle - tempo[0].ankle).toBeGreaterThan(2)
  })
})

describe('Bodenkontakt', () => {
  const arc = Array.from({ length: 30 }, (_, i) => ({
    x: 9 * (1 - Math.cos((i + 1) * 0.07)),
    y: 0,
    z: -9 * Math.sin((i + 1) * 0.07),
  }))
  const corner = [
    { x: 0, y: 0, z: -6 },
    { x: 6, y: 0, z: -6 },
  ]
  const hill = [
    { x: 0, y: 0.35, z: -5 },
    { x: 1, y: 1.1, z: -11 },
    { x: 1, y: 0.7, z: -17 },
  ]
  const short = [{ x: 0, y: 0, z: -0.5 }]
  it.each([
    ['walk', 'arc', arc],
    ['run', 'arc', arc],
    ['walk', 'corner', corner],
    ['run', 'corner', corner],
    ['walk', 'hill', hill],
    ['run', 'hill', hill],
    ['walk', 'short', short],
  ] as const)('locks the shoes of a %s on the %s from launch to turn', (action, name, path) => {
    const p = person(action, [...path])
    const outfit = { ...dress(p, 3), width: 0.92, height: 1.03 }
    const { drift, contacts } = slip(p, outfit)
    expect(contacts).toBeGreaterThan(150)
    // A toe reaching over the kink of the hill leaves it just below the surface.
    expect(drift).toBeLessThan(name === 'hill' ? 0.02 : 0.0001)
  })

  it('keeps the knees within reach and the hips free of jolts on a hill', () => {
    for (const action of ['walk', 'run'] as const) {
      const p = person(action, [...hill])
      const outfit = dress(p, 3)
      const sample = createMotion(p, outfit.speed)
      const pose = createRig()
      const end = sample(0).trip!.duration
      const heights: number[] = []
      for (let t = 0; t < 2 * end + 2.28; t += 1 / 120) {
        const joints = pose(outfit, sample(t), t)
        for (const m of joints) expect(m.elements.every(Number.isFinite)).toBe(true)
        heights.push(joints[bone.pelvis].elements[13])
      }
      expect(Math.min(...heights)).toBeGreaterThan(2 * leg * 0.9)
      for (let i = 1; i < heights.length; i++)
        expect(Math.abs(heights[i] - heights[i - 1])).toBeLessThan(0.012)
    }
  })

  it('returns the same pose for a seek as for a continuous walk around the bend', () => {
    const p = person('run', arc)
    const outfit = dress(p, 5)
    const a = createMotion(p, outfit.speed),
      b = createMotion(p, outfit.speed)
    const pose = createRig()
    const read = (sample: typeof a, t: number) => pose(outfit, sample(t), t).map((m) => m.toArray())
    for (let t = 0; t < 20; t += 0.31) a(t)
    for (const t of [3.3, 0.4, 11.8, 5.1]) expect(read(a, t)).toEqual(read(b, t))
  })
})

const target = process.env.LAUFTECHNIK_REPORT
it.skipIf(!target)('writes a film strip for the manual check', () => {
  mkdirSync(target!, { recursive: true })
  const rows = [
    ['Spaziergang', look('walk', 1.2, 0.3)],
    ['Zügig gehen', look('walk', 1.5, 0.9)],
    ['Lockerer Trab', look('run', 2.5, 0.1)],
    ['Dauerlauf', look('run', 2.9, 0.5)],
    ['Tempolauf', look('run', 3.4, 0.9)],
  ] as const
  writeFileSync(join(target!, 'gang.svg'), filmstrip(rows))
})
