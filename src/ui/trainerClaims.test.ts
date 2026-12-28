import { expect, it } from 'vitest'
import type { SensorConnection, TrainerFeatures } from '../sensors'
import { trainerClaims } from './trainerClaims'

const trainer = (protocol: string, readable = false): SensorConnection => ({
  name: 'VANRYSEL-HT',
  protocol,
  disconnect: async () => {},
  ...(readable && { readFeatures: async () => undefined }),
})
const features = (bikeSimulation: boolean, powerTarget: boolean): TrainerFeatures => ({
  cadence: false,
  power: true,
  bikeSimulation,
  powerTarget,
})

it('keeps grade and target power apart when the trainer answers', () => {
  const device = trainer('FTMS', true)
  const say = (grade: boolean, watts: boolean) =>
    trainerClaims(device, { device, features: features(grade, watts) })
  expect(say(true, true)).toContain('sind Steigung und Zielleistung steuerbar.')
  expect(say(true, false)).toContain('ist die Steigung steuerbar, die Zielleistung nicht.')
  expect(say(false, true)).toContain('nur die Zielleistung steuerbar, die Steigung nicht.')
  expect(say(false, false)).toContain('sind weder Steigung noch Zielleistung steuerbar.')
})

it('never presents a pending, missing or unsupported lookup as a no', () => {
  const device = trainer('FTMS', true)
  expect(trainerClaims(device)).toContain('liest gerade')
  const unknown = [
    trainerClaims(device, { device }),
    trainerClaims(trainer('CPS')),
    trainerClaims(trainer('FTMS · Mac')),
    trainerClaims(trainer('CPS · Mac')),
  ]
  for (const text of unknown) {
    expect(text).toContain('ist unbekannt')
    expect(text).not.toContain('Laut Gerät')
  }
  expect(unknown[0]).toContain('Keine Antwort vom Gerät')
  expect(unknown[1]).toContain('(CPS)')
  for (const text of unknown.slice(2)) expect(text).toContain('in Chrome „Verbinden“')
})

it('drops the answer of a previous connection, even for the same trainer name', () => {
  const old = { device: trainer('FTMS', true), features: features(true, true) }
  expect(trainerClaims(trainer('FTMS', true), old)).toContain('liest gerade')
  expect(trainerClaims(trainer('CPS'), old)).toContain('ist unbekannt')
})
