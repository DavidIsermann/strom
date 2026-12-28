import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { slowPacing } from '../workout'
import { defaults } from '../training/profile'
import { Workout } from '../training/session'
import { Hud, type TargetChange } from './Hud'

vi.mock('./Map', () => ({ MiniMap: () => null, RideLocation: () => null }))

function markup(ride: Workout, targetChange?: TargetChange) {
  const noop = () => {}
  const element = createElement(Hud, {
    ride,
    open: noop,
    pair: noop,
    camera: noop,
    lookBack: noop,
    toggleFullscreen: noop,
    fullscreen: false,
    ready: true,
    message: '',
    targetChange,
  })
  return renderToStaticMarkup(element)
}

function readout(ride: Workout, targetChange?: TargetChange) {
  return markup(ride, targetChange)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

describe('ride instruments', () => {
  it('only offers the trainer in the unloaded ride view', () => {
    const ride = new Workout(undefined, defaults, () => 0)
    const text = readout(ride)
    expect(text).toContain('Hardware verbinden')
    expect(text).not.toContain('Probefahrt')
  })

  it('keeps the demo input visible without simulated or unrelated sensor data', () => {
    const ride = new Workout(undefined, defaults, () => 0)
    ride.receive('trainer', { powerW: 278, cadenceRpm: 89 })
    ride.receive('heart', { heartRateBpm: 135 })
    ride.start('demo')
    ride.setDemoPower(180)
    const text = readout(ride)
    expect(text).toContain('Sensoren Training 180 W')
    expect(text).not.toContain('Probefahrt')
    expect(markup(ride)).toContain('aria-label="Simulierte Leistung"')
    expect(text).not.toMatch(/rpm|bpm|Zone|FTP/)
  })

  it('distinguishes a reported zero from an expired or estimated value', () => {
    let ms = 0
    const ride = new Workout(undefined, defaults, () => ms)
    ride.receive('trainer', { powerW: 0, speedKmh: 28, cadenceRpm: 0 })
    ride.receive('heart', { heartRateBpm: 143 })
    expect(readout(ride)).toContain('0 rpm 143 bpm')
    ms = 5000
    ride.receive('trainer', { powerW: 210, speedKmh: 32 })
    const pulseOnly = readout(ride)
    expect(pulseOnly).toContain('143 bpm')
    expect(pulseOnly).not.toMatch(/rpm|Zone/)
    ms = 7500
    expect(readout(ride)).not.toMatch(/rpm|bpm/)
  })

  it('distinguishes a current workout target from a personal Zone 2', () => {
    const ride = new Workout(undefined, { ...defaults, pulseTarget: { min: 125, max: 145 } }, () => 0)
    ride.drive.prepare({
      main: { goal: { kind: 'pulse', min: 144, max: 155, startWatts: 85, pacing: slowPacing } },
    })
    ride.receive('heart', { heartRateBpm: 148 })
    expect(readout(ride)).toContain('148 bpm Pulsziel 144–155 bpm Im Bereich')
    expect(readout(ride)).not.toContain('Zone 2')
  })

  it.each([
    [120, '5 darunter'],
    [125, 'Im Bereich'],
    [145, 'Im Bereich'],
    [149, '4 darüber'],
  ] as const)('compares a live pulse of %i with the personal range', (heartRateBpm, state) => {
    let ms = 0
    const ride = new Workout(undefined, { ...defaults, pulseTarget: { min: 125, max: 145 } }, () => ms)
    ride.receive('heart', { heartRateBpm })
    expect(readout(ride)).toContain(heartRateBpm + ' bpm Zone 2 125–145 bpm ' + state)
    ms = 8000
    ride.receive('trainer', { cadenceRpm: 86 })
    expect(readout(ride)).toContain('86 rpm')
    expect(readout(ride)).not.toMatch(/Zone|bpm/)
  })

  it('lays out only the readings that are live, from cadence and target to a silent band', () => {
    let ms = 0
    const guided = { ...defaults, pulseTarget: { min: 125, max: 145 } }
    const cells = (ride: Workout) => /data-cells="(\d)"/.exec(markup(ride))?.[1]
    const ride = new Workout(undefined, guided, () => ms)
    expect(cells(ride)).toBeUndefined()
    ride.receive('heart', { heartRateBpm: 98 })
    expect(cells(ride)).toBe('2')
    expect(readout(ride)).toContain('98 bpm Zone 2 125–145 bpm 27 darunter')
    ride.receive('trainer', { cadenceRpm: 104 })
    expect(cells(ride)).toBe('3')
    ms = 8000
    ride.receive('trainer', { cadenceRpm: 86 })
    expect(cells(ride)).toBe('1')
    ms = 16000
    expect(cells(ride)).toBeUndefined()

    const free = new Workout(undefined, { ...guided, zoneGuide: false }, () => 0)
    free.receive('heart', { heartRateBpm: 143 })
    expect(cells(free)).toBe('1')
    free.receive('trainer', { cadenceRpm: 86 })
    expect(cells(free)).toBe('2')
    expect(readout(free)).not.toContain('Zone')
  })

  it('names a changed target apart from the measured watts and only when it really differs', () => {
    const ride = new Workout(undefined, defaults, () => 0)
    ride.receive('trainer', { powerW: 172 })
    expect(readout(ride)).not.toContain('Ziel')
    const raised = markup(ride, { id: 1, watts: 185, previousWatts: 180 })
    expect(raised).toContain('aria-label="Erhöht"')
    expect(raised).not.toContain('lowered')
    expect(readout(ride, { id: 1, watts: 185, previousWatts: 180 })).toContain('Ziel 185 W')
    expect(readout(ride, { id: 1, watts: 185, previousWatts: 180 })).toContain('172 W')
    const lowered = markup(ride, { id: 2, watts: 95, previousWatts: 100 })
    expect(lowered).toContain('aria-label="Gesenkt"')
    expect(lowered).toContain('target-change lowered')
    for (const watts of [180, 180.3, NaN])
      expect(markup(ride, { id: 3, watts, previousWatts: 180 })).not.toContain('target-change')
  })

  it('keeps lap notices while suppressing heart rate milestones without live data', () => {
    const ride = new Workout(undefined, defaults, () => 0)
    const highlight = vi.spyOn(ride, 'currentHighlight', 'get')
    highlight.mockReturnValue({
      id: 1,
      title: '10 Minuten in Zone 2',
      subtitle: 'Herzfrequenz',
      requiresPulse: true,
    })
    expect(readout(ride)).not.toContain('Zone')
    highlight.mockReturnValue({ id: 2, title: 'Runde 2 geschafft', subtitle: 'Rheinrunde' })
    expect(readout(ride)).toContain('Runde 2 geschafft')
  })

  it('shows remaining metres and seconds until each goal has actually been reached', () => {
    const ride = new Workout(undefined, { ...defaults, targetKm: 20, targetMinutes: 80 }, () => 0)
    ride.start('demo')
    const frame = vi.spyOn(ride, 'frame', 'get')
    frame.mockReturnValue({ ...ride.frame, distanceM: 19999.8, seconds: 4799.8 })
    expect(readout(ride)).toContain('01:19:59 1 m bis zum Ziel 00:01 übrig')
    frame.mockReturnValue({ ...ride.frame, distanceM: 20000, seconds: 4800 })
    expect(readout(ride)).toContain('Distanzziel erreicht Zeitziel erreicht')
  })
})
