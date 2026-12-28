import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { circuits } from '../world/course'
import type { Goal } from './goals'
import { RoutePlanner, useRoutePlanner, type Planner } from './RoutePlanner'

const { city, north } = circuits
const lapKm = city.length / 1000
const lap: Goal = { targetMinutes: 0, targetKm: lapKm }

/** Runs the planner through the given actions, one per render. */
function planner(goal: Goal, ...actions: ((plan: Planner) => void)[]) {
  let plan!: Planner
  let next = 0
  function Probe() {
    plan = useRoutePlanner(true, goal, 0.4, city, 0, false)!
    if (next < actions.length) actions[next++](plan)
    return null
  }
  renderToStaticMarkup(createElement(Probe))
  expect(next).toBe(actions.length)
  return plan
}

test('opens with a lap goal in short form and hands it back to the metre', () => {
  const plan = planner(lap)
  expect(plan).toMatchObject({ text: '9,1', valid: true, targets: lap })
  expect(plan.suggestion).toMatchObject({ fullLaps: 1, shortM: 0, finish: { offsetM: 0 } })
  const nothing = () => {}
  const html = renderToStaticMarkup(
    createElement(RoutePlanner, { plan, apply: nothing, listed: false, list: nothing }),
  )
  expect(html).toContain('value="9,1"')
  expect(html).toContain('<span>1 Runde</span>')
  expect(html).not.toContain('aria-invalid="true"')
})

test('another start or course keeps the exact distance', () => {
  expect(planner(lap, (p) => p.choose(1200)).targets).toEqual(lap)
  const moved = planner(lap, (p) => p.select(north))
  expect(moved).toMatchObject({ text: '9,1', valid: true, targets: lap })
  expect(moved.suggestion).toMatchObject({ route: 'north', fullLaps: 0 })
})

test('a typed distance counts as typed, even when it reads like the lap', () => {
  const typed = planner(
    lap,
    (p) => p.set('9'),
    (p) => p.set('9,1'),
  )
  expect(typed).toMatchObject({ text: '9,1', valid: true, targets: { targetKm: 9.1 } })
  expect(planner(lap, (p) => p.adjust(1))).toMatchObject({ text: '10,1', targets: { targetKm: 10.1 } })
  expect(planner(lap, (p) => p.set(''))).toMatchObject({ text: '', valid: false })
  expect(planner(lap, (p) => p.set('9,15'))).toMatchObject({ text: '9,15', valid: false })
})

test('a lap goal survives next to a time goal', () => {
  const both = { targetMinutes: 30, targetKm: lapKm }
  // A pair stays independent even if the time field is initially selected.
  expect(planner(both).targets).toEqual(both)
})

test('switch back from an estimate without changing the exact lap or another saved target', () => {
  for (const course of Object.values(circuits)) {
    const targetKm = course.length / 1000
    const single = { targetKm, targetMinutes: 0 }
    const pair = { targetKm, targetMinutes: 64 }
    const toggle = (plan: Planner) => plan.toggle()
    const exact = planner(single, toggle, toggle)
    expect(exact.targets).toEqual(single)
    expect(exact.valid).toBe(true)
    const dual = planner(pair, toggle)
    expect(dual.targets).toEqual(pair)
    expect(dual.suggestion.km).toBeCloseTo(targetKm, 10)
    expect(planner(pair, toggle, toggle).targets).toEqual(pair)
    expect(planner(single, toggle, (p) => p.set('25'), toggle).targets).toEqual({
      targetKm: 10,
      targetMinutes: 0,
    })
  }
})
