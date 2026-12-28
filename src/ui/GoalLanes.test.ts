import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { circuits } from '../world/course'
import { GoalLanes, goalEdge } from './GoalLanes'
import type { Goal } from './goals'
import { measure, track } from './lanes'

const pace = 0.4
const size = measure(1600, 900)
const nothing = () => {}
function sliders(goal: Goal, course = circuits.long) {
  const html = renderToStaticMarkup(
    createElement(GoalLanes, { course, goal, pace, size, preview: nothing, commit: nothing }),
  )
  return [...html.matchAll(/<div[^>]*role="slider"[^>]*>/g)].map(([tag]) => {
    const read = (name: string) => tag.match(new RegExp('aria-value' + name + '="([^"]*)"'))![1]
    return [+read('min'), +read('now'), +read('max'), read('text').replace('&lt;', '<')]
  })
}

test('reports each lane in its own unit', () => {
  expect(sliders({ targetMinutes: 0, targetKm: 0 })).toEqual([
    [0, 0, 120, 'Kein Ziel'],
    [0, 0, 48, 'Kein Ziel'],
    [0, 0, 1, 'Kein Ziel'],
  ])
  expect(sliders({ targetMinutes: 0, targetKm: 36.9 })).toEqual([
    [0, 92.25, 120, 'ca. 92 min'],
    [0, 36.9, 48, '36,9 km'],
    [0, 1, 1, 'ca. 1 Runde'],
  ])
  // One exact lap differs from the typed 36.9 km only on the lane that sets it.
  expect(sliders({ targetMinutes: 0, targetKm: circuits.long.length / 1000 })).toEqual([
    [0, 92.26, 120, 'ca. 92 min'],
    [0, 36.9, 48, '36,9 km'],
    [0, 1, 1, '1 Runde'],
  ])
  expect(sliders({ targetMinutes: 0, targetKm: 0.1 })).toEqual([
    [0, 0.25, 10, '< 1 min'],
    [0, 0.1, 4, '0,1 km'],
    [0, 0, 1, '< 0,1 Runden'],
  ])
})

test('a value never exceeds its maximum', () => {
  for (const course of Object.values(circuits))
    for (const goal of [
      { targetMinutes: 720, targetKm: 0 },
      { targetMinutes: 0, targetKm: 500 },
      { targetMinutes: 30, targetKm: 500 },
    ])
      for (const [, now, max] of sliders(goal, course)) expect(now).toBeLessThanOrEqual(max as number)
})

test('the scale of the saved goal holds still while a drag previews others', () => {
  const { from, to } = track(size)
  const edge = (targetMinutes: number, base?: Goal) =>
    goalEdge({ targetMinutes, targetKm: 0 }, circuits.city, pace, size, base)!
  const saved = { targetMinutes: 240, targetKm: 0 }
  expect(edge(240, saved)).toBeCloseTo(to)
  // Values that would choose the usual scale on their own.
  const steps = [100, 105, 110, 115, 120, 125, 130].map((m) => edge(m, saved))
  for (let i = 1; i < steps.length; i++)
    expect(steps[i] - steps[i - 1]).toBeCloseTo((5 / 235) * (to - from))
  expect(edge(120)).toBeCloseTo(to)
  expect(edge(5)).toBeCloseTo(from)
})
