import { describe, expect, it } from 'vitest'
import { slowPacing, type Plan } from '../workout'
import { draftPlan, readPlan, goalLabel, availableChange, proposalLimit } from './trainingEditor'

describe('personal targets are explicit choices', () => {
  const values = draftPlan(undefined, { min: 112, max: 125 })
  it('starts on a genuinely free ride even with a stored pulse target', () => {
    expect(values).toMatchObject({ kind: 'free', min: '112', max: '125', power: '', start: '' })
    expect(readPlan(values)).toEqual({ ok: true, plan: undefined })
    expect(readPlan({ ...values, kind: 'pulse' })).toMatchObject({ ok: false, field: 'start' })
  })
  it('can ride open-ended or add a warm-up and a cooldown, both with optional watts', () => {
    expect(readPlan({ ...values, kind: 'power', power: '127' })).toEqual({
      ok: true,
      plan: { main: { goal: { kind: 'power', watts: 127 } } },
    })
    const plan: Plan = {
      warmup: { goal: { kind: 'free' }, seconds: 300 },
      main: {
        goal: { kind: 'pulse', min: 108, max: 128, startWatts: 94, pacing: { ...slowPacing } },
        seconds: 2100,
      },
      cooldown: { goal: { kind: 'power', watts: 75 }, seconds: 180 },
    }
    expect(readPlan(draftPlan(plan))).toEqual({ ok: true, plan })
    expect(readPlan({ ...draftPlan(plan), power: '155', kind: 'power', warmup: '', main: '' })).toEqual({
      ok: true,
      plan: {
        main: { goal: { kind: 'power', watts: 155 } },
        cooldown: plan.cooldown,
      },
    })
    expect(proposalLimit(plan.main.goal)).toBe('')
    expect(proposalLimit(plan.cooldown!.goal)).toBe('75')
    expect(proposalLimit(plan.warmup!.goal)).toBe('')
  })
  it('cannot smuggle an unrelated value into a new type of target', () => {
    const changed = {
      ...values,
      kind: 'power' as const,
      power: '100',
      warmup: '4',
      warmupW: '50',
      cooldown: '2',
      cooldownW: '40',
    }
    expect(readPlan({ ...changed, kind: 'pulse' })).toMatchObject({ ok: false, field: 'start' })
    expect(readPlan({ ...changed, kind: 'free' })).toEqual({ ok: true, plan: undefined })
    expect(readPlan({ ...changed, warmup: '', cooldown: '0' })).toEqual({
      ok: true,
      plan: { main: { goal: { kind: 'power', watts: 100 } } },
    })
    for (const power of ['0', '+12', '-1', '1e2', '9.1', ' ', '20000'])
      expect(readPlan({ ...changed, power })).toMatchObject({ ok: false, field: 'power' })
    for (const warmup of ['3.5', '-1', '1200'])
      expect(readPlan({ ...changed, warmup })).toMatchObject({ ok: false, field: 'warmup' })
    expect(readPlan({ ...changed, warmupW: '0' })).toMatchObject({ ok: false, field: 'warmupW' })
    expect(readPlan({ ...changed, cooldownW: '-5' })).toMatchObject({ ok: false, field: 'cooldownW' })
  })
  it('applies the same pulse guardrails when editing mid-ride', () => {
    expect(availableChange({ ...values, kind: 'pulse', start: '80' }, 'warmup')).toMatchObject({
      ok: false,
    })
    expect(availableChange({ ...values, kind: 'pulse', start: '80' }, 'cooldown')).toMatchObject({
      ok: false,
    })
    expect(availableChange({ ...values, kind: 'pulse', start: '80' }, 'main')).toMatchObject({
      ok: true,
      goal: { kind: 'pulse', min: 112, max: 125, startWatts: 80 },
    })
    for (const start of ['0', '24', '1000', ''])
      expect(availableChange({ ...values, kind: 'pulse', start }, 'main')).toMatchObject({
        ok: false,
        field: 'start',
      })
    for (const max of ['', '111', '112', '115', '260', '2e2'])
      expect(availableChange({ ...values, kind: 'pulse', max, start: '80' }, 'main')).toMatchObject({
        ok: false,
        field: 'max',
      })
    expect(availableChange({ ...values, kind: 'free' }, 'main')).toEqual({
      ok: true,
      goal: { kind: 'free' },
    })
    expect(goalLabel({ kind: 'free' })).toBe('Frei')
    expect(goalLabel({ kind: 'power', watts: 90 })).toBe('90 W')
  })
})
