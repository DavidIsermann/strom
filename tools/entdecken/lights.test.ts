import { expect, test } from 'vitest'
import { readLights } from '../../entdecken/lights'

const day = {
  direction: [0, 1, 0],
  sun: [4, 3, 2],
  sky: [1, 1, 1],
  ground: [0.5, 0.4, 0.3],
  lamp: [0, 0, 0],
  lampDirection: [0, 0, 0],
  exposure: 1,
  tail: 0,
}
const dusk = { ...day, tail: 1, lamp: [0.6, 0.4, 0.3], lampDirection: [1, 0, 0] }
const bridge = { ...dusk, exposure: 1.14 }
const valid = { rhein: day, grunewald: day, bruecke: bridge, messedamm: dusk }

test('valid lights keep the recorded lamp and exposure for each stop', () => {
  expect(readLights(valid)).toEqual([day, day, bridge, dusk])
})

test.each([
  null,
  {},
  { direction: undefined },
  { direction: [0, 0, 0] },
  { sun: [0, 1] },
  { sky: ['1', 1, 1] },
  { ground: [0, 0, Infinity] },
  { lamp: null },
  { lampDirection: 'bad' },
  { exposure: 0 },
  { tail: 2 },
])('a damaged bridge record %j borrows the other dusk light', (damage) => {
  const bruecke = damage && Object.keys(damage).length ? { ...bridge, ...damage } : damage
  expect(readLights({ ...valid, bruecke })).toEqual([day, day, dusk, dusk])
})

test('no matching light leaves the still rider in charge', () => {
  for (const raw of [null, [], 'invalid', {}, { rhein: day, grunewald: day }])
    expect(readLights(raw)).toBeUndefined()
})
