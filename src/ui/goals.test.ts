import { expect, test } from 'vitest'
import { normalize } from '../training/profile'
import { circuits } from '../world/course'
import {
  goalAt,
  goalKinds,
  goalMarks,
  goalMost,
  goalScale,
  goalText,
  isExact,
  noGoal,
  readGoal,
  span,
  stepGoal,
} from './goals'

const { city, long, north } = circuits
const pace = 0.4

test('reads one goal in all three units', () => {
  expect(readGoal(noGoal, city, pace).kind).toBeNull()
  const time = readGoal({ targetMinutes: 60, targetKm: 0 }, city, pace)
  expect(time).toMatchObject({ kind: 'minutes', minutes: 60, km: 24 })
  expect(time.laps).toBeCloseTo(24 / (city.length / 1000))
  expect(readGoal({ targetMinutes: 0, targetKm: 40 }, city, pace)).toMatchObject({ kind: 'km', km: 40 })
})

test('a lap goal ends on the line of the lap, on every course and for every count', () => {
  for (const course of Object.values(circuits)) {
    const lap = course.length / 1000
    for (let laps = 1; laps <= Math.floor(500 / lap); laps++) {
      const goal = goalAt('laps', (laps * lap) / pace, course, pace, { min: 5, max: Infinity })
      expect(Math.abs(goal.targetKm * 1000 - laps * course.length)).toBeLessThan(1e-6)
      expect(readGoal(goal, course, pace)).toMatchObject({ kind: 'laps', laps })
      // The profile and its copy in storage keep every digit.
      expect(normalize(JSON.parse(JSON.stringify(goal))).targetKm).toBe(goal.targetKm)
      // A distance typed in the 100 m step is never taken for laps.
      for (const km of [Math.floor(goal.targetKm * 10) / 10, Math.ceil(goal.targetKm * 10) / 10])
        expect(readGoal({ targetMinutes: 0, targetKm: km }, course, pace).kind).toBe('km')
    }
  }
})

test('lap goals read without extra decimals and stay a plain distance on another course', () => {
  const lap = stepGoal('laps', noGoal, 1, city, pace)
  expect(texts(lap)).toEqual(['ca. 23 min', '9,1 km', '1 Runde'])
  expect(texts(stepGoal('laps', lap, 1, city, pace))).toEqual(['ca. 46 min', '18,3 km', '2 Runden'])
  expect(texts(lap, north)).toEqual(['ca. 23 min', '9,1 km', 'ca. 0,7 Runden'])
  // Whoever returns finds the lap again.
  expect(readGoal(lap, city, pace)).toMatchObject({ kind: 'laps', laps: 1 })
  for (const course of Object.values(circuits))
    for (const other of Object.values(circuits))
      if (other !== course)
        expect(readGoal(stepGoal('laps', noGoal, 1, course, pace), other, pace).kind).toBe('km')
})

test('arrow keys lead from a typed distance to whole laps and back to whole kilometres', () => {
  const one = far(city.length / 1000)
  expect(stepGoal('laps', far(9.1), 1, city, pace)).toEqual(one)
  expect(stepGoal('laps', far(9.2), -1, city, pace)).toEqual(one)
  expect(stepGoal('laps', one, -1, city, pace)).toEqual(one)
  expect(stepGoal('km', one, 1, city, pace)).toEqual(far(10))
  expect(stepGoal('km', one, -1, city, pace)).toEqual(far(9))
})

test('a long course still offers one lap', () => {
  expect(readGoal(goalAt('laps', 5, long, pace), long, pace).laps).toBe(1)
  expect(goalMarks('laps', long, pace)).toHaveLength(1)
})

test('steps from no goal to a useful value and stays within the scale', () => {
  expect(stepGoal('minutes', noGoal, 1, city, pace).targetMinutes).toBe(25)
  expect(stepGoal('laps', noGoal, 1, city, pace).targetKm).toBeGreaterThan(9)
  expect(stepGoal('minutes', { targetMinutes: 5, targetKm: 0 }, -1, city, pace).targetMinutes).toBe(5)
  expect(stepGoal('minutes', { targetMinutes: 120, targetKm: 0 }, 1, city, pace).targetMinutes).toBe(120)
})

const time = (targetMinutes: number) => ({ targetMinutes, targetKm: 0 })
const far = (targetKm: number) => ({ targetMinutes: 0, targetKm })
const texts = (goal: typeof noGoal, course = city) => {
  const value = readGoal(goal, course, pace)
  return goalKinds.map((kind) => goalText(kind, value, isExact(kind, goal, value)))
}

test('keeps the usual scale for usual goals and everything a drag on it can set', () => {
  for (const goal of [noGoal, time(5), time(120), far(2), far(48)])
    expect(goalScale(goal, city, pace)).toBe(span)
  for (const course of Object.values(circuits))
    for (const speed of [0.31, 0.4, 0.45, 0.57])
      for (const kind of ['minutes', 'km'] as const)
        for (let m = 0; m <= 130; m++)
          expect(goalScale(goalAt(kind, m, course, speed), course, speed)).toBe(span)
  expect(goalMarks('minutes', city, pace).map((m) => m.text)).toEqual(['30', '60', '90', '120'])
  expect(goalMarks('km', city, pace).map((m) => m.text)).toEqual(['15', '30', '45'])
})

test('chooses a scale that holds every goal of the planner', () => {
  const goals = [time(1), time(4), time(121), time(720), far(0.1), far(48.1), far(500)]
  for (const course of Object.values(circuits))
    for (const speed of [0.1, 0.25, 0.4, 0.8])
      for (const goal of goals) {
        const scale = goalScale(goal, course, speed)
        const { minutes } = readGoal(goal, course, speed)
        expect(minutes).toBeGreaterThanOrEqual(scale.min)
        expect(minutes).toBeLessThanOrEqual(scale.max + 1e-6)
        for (const kind of goalKinds) {
          const marks = goalMarks(kind, course, speed, scale)
          if (scale !== span) expect(marks.length).toBeLessThanOrEqual(5)
          for (const { at } of marks) expect(at).toBeLessThanOrEqual(scale.max + 1e-6)
        }
      }
})

test('labels short and long scales with round values', () => {
  const marks = (kind: (typeof goalKinds)[number], goal: typeof noGoal) =>
    goalMarks(kind, city, pace, goalScale(goal, city, pace)).map((m) => m.text)
  expect(marks('minutes', far(0.1))).toEqual(['2', '4', '6', '8', '10'])
  expect(marks('km', far(0.1))).toEqual(['1', '2', '3', '4'])
  expect(marks('laps', far(0.1))).toEqual([])
  expect(marks('minutes', time(200))).toEqual(['60', '120', '180', '240'])
  expect(marks('km', time(200))).toEqual(['20', '40', '60', '80'])
  expect(marks('laps', time(200))).toEqual(['5', '10'])
  // Marks end where the profile does, even on a scale that reaches further.
  expect(marks('minutes', time(720))).toEqual(['240', '480', '720'])
  expect(marks('km', far(500))).toEqual(['200', '400'])
})

test('shows a typed distance as it is and never calls it a whole lap', () => {
  expect(texts(far(37), long)).toEqual(['ca. 93 min', '37 km', 'ca. 1 Runde'])
  // Three metres short of the lap.
  expect(texts(far(36.9), long)).toEqual(['ca. 92 min', '36,9 km', 'ca. 1 Runde'])
  expect(texts(far(9.2))).toEqual(['ca. 23 min', '9,2 km', 'ca. 1 Runde'])
  expect(texts({ targetMinutes: 30, targetKm: 36.9 })).toEqual(['30 min', '36,9 km', 'ca. 4 Runden'])
})

test('never rounds a goal down to nothing', () => {
  expect(texts(far(0.1))).toEqual(['< 1 min', '0,1 km', '< 0,1 Runden'])
  expect(texts(time(1))).toEqual(['1 min', 'ca. 0,4 km', '< 0,1 Runden'])
})

test('arrow keys move an unusual goal to its neighbour', () => {
  const step = (kind: (typeof goalKinds)[number], goal: typeof noGoal, by: 1 | -1) =>
    stepGoal(kind, goal, by, city, pace)
  expect(step('km', far(36.9), 1)).toEqual(far(37))
  expect(step('km', far(36.9), -1)).toEqual(far(36))
  expect(step('km', far(0.1), 1)).toEqual(far(0.2))
  expect(step('minutes', time(4), 1)).toEqual(time(5))
  expect(step('minutes', time(300), -1)).toEqual(time(295))
  expect(step('minutes', time(240), 1)).toEqual(time(245))
  expect(step('minutes', time(125), -1)).toEqual(time(120))
  expect(step('km', far(120.4), 1)).toEqual(far(121))
  expect(step('km', { targetMinutes: 30, targetKm: 36.9 }, 1)).toEqual(far(37))
})

test('arrow keys stop at the bounds of the profile and never turn around', () => {
  const step = (kind: (typeof goalKinds)[number], goal: typeof noGoal, by: 1 | -1) =>
    stepGoal(kind, goal, by, city, pace)
  expect(step('minutes', time(718), 1)).toEqual(time(720))
  expect(step('minutes', time(720), 1)).toEqual(time(720))
  expect(step('minutes', time(1), -1)).toEqual(time(1))
  expect(step('km', far(499.9), 1)).toEqual(far(500))
  expect(step('km', far(500), 1)).toEqual(far(500))
  expect(step('km', far(0.1), -1)).toEqual(far(0.1))
  // One lap is longer than this goal, and the time lane ends before that one.
  expect(step('laps', far(0.1), -1)).toEqual(far(0.1))
  expect(step('minutes', far(500), 1)).toEqual(far(500))
  for (const kind of goalKinds) {
    const most = goalMost(kind, goalScale(far(500), city, pace), city, pace)
    expect(most).toBe({ minutes: 720, km: 500, laps: 54 }[kind])
  }
})
