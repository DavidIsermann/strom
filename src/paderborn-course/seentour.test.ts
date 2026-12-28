import { describe, expect, it } from 'vitest'
import { move } from '../ride/physics'
import { elevation } from '../ui/routeModel'
import { circuits } from '../world/course'
import { horizontal, offset, Path, type XYZ } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { routeStops } from '../world/stops'
import { project } from './index'
import { bridges, route, spans, surfaceAt } from './seentour'

const course = circuits.seentour

// Original OSM nodes before smoothing, with DGM1 samples in metres above NHN.
// © OpenStreetMap contributors (ODbL 1.0), Geobasis NRW (dl-de/zero-2-0).
const checkpoints = [
  [51.7276017, 8.7466269, 106.68],
  [51.7320479, 8.7370492, 106.28],
  [51.7399637, 8.7349992, 105.84],
  [51.7556038, 8.7471345, 114.2],
  [51.758591, 8.7557914, 119.48],
  [51.7600985, 8.7600931, 120.93],
  [51.7641522, 8.7501377, 115.81],
  [51.7644748, 8.7296383, 110.49],
  [51.7657269, 8.7094422, 104.85],
  [51.7546724, 8.700994, 101.27],
  [51.7616451, 8.6842458, 98.67],
  [51.7594651, 8.6725702, 97.54],
  [51.7576105, 8.6642971, 96.39],
  [51.7542535, 8.6650063, 97.1],
  [51.7519767, 8.6793625, 98.99],
  [51.7463682, 8.706985, 100.74],
  [51.7447192, 8.7117134, 102.59],
  [51.736581, 8.7238593, 104.45],
  [51.732873, 8.7269803, 104.6],
  [51.7244466, 8.7430923, 105.77],
]

describe('Paderborn · Seentour', () => {
  it('passes all eight lakes and the palace in order on the northern loop', () => {
    expect(course.region).toBe('paderborn')
    expect(course.length).toBeCloseTo(25875.94, 1)
    expect(course.ascent).toBeCloseTo(65.54, 1)
    let previous = 0
    for (const [lat, lon, level] of checkpoints) {
      const { distance, separation } = course.project(project(lat, lon))
      expect(distance).toBeGreaterThan(previous)
      expect(separation).toBeLessThan(1.7)
      expect(Math.abs(elevation(course, distance) - level)).toBeLessThan(0.45)
      previous = distance
    }
    const stops = routeStops(course)
    expect(stops).toHaveLength(25)
    for (const { at, name } of stops) expect(course.progress(at).segment).toBe(name)
    expect(course.progress(course.length)).toMatchObject({
      lap: 2,
      segment: 'Maspernplatz',
      next: 'Stolbergallee',
    })
  })

  it('keeps the spacing, gradients and radius of the shifted line through the closing edge', () => {
    for (const [i, p] of route.entries()) {
      const a = route[(i + route.length - 1) % route.length]
      const b = route[(i + 1) % route.length]
      const d = horizontal(p, b)
      expect(d).toBeGreaterThan(3.77)
      expect(d).toBeLessThan(3.81)
      expect(Math.abs(p.y - b.y) / d).toBeLessThan(0.055)
      expect(radius(a, p, b)).toBeGreaterThan(14.9)
    }
    const grades = course.distances.map(course.gradeAt)
    expect(Math.max(...grades)).toBeLessThan(5.5)
    expect(Math.min(...grades)).toBeGreaterThan(-4.7)
  })

  it('keeps the rider and all four cameras smooth as the distance wraps', () => {
    const lines: ((s: number) => XYZ)[] = [(s) => course.at(s), (s) => offset(course.at(s), -1.6)]
    for (const camera of ['cockpit', 'chase', 'wide', 'side'] as const) {
      lines.push(
        (s) => rideCamera(course, s, camera).eye,
        (s) => rideCamera(course, s, camera).target,
      )
    }
    for (const point of lines) {
      for (let s = -38; s <= 38; s += 1.9) {
        const a = point(s - 3.8),
          b = point(s),
          c = point(s + 3.8)
        expect(radius(a, b, c)).toBeGreaterThan(80)
        expect(Math.abs(c.y - b.y)).toBeLessThan(0.1)
        expect(Math.abs(c.y - 2 * b.y + a.y)).toBeLessThan(0.015)
      }
      expect(horizontal(point(-0.001), point(course.length + 0.001))).toBeLessThan(0.003)
    }
  })

  it('keeps all 16 decks and the surface transitions attached to the riding line', () => {
    expect(spans).toHaveLength(16)
    // The path crosses a buried reach of the Thune. The footbridge beside it is not PB 1.
    expect(course.viaduct(15251)).toBe(false)
    expect(surfaceAt(15251)).toBe('asphalt')
    expect(spans.filter(({ from, to }) => surfaceAt((from + to) / 2) === 'wood')).toHaveLength(4)
    for (const m of [21231, 22103, 22327, 22881]) expect(surfaceAt(m)).toBe('wood')
    for (const [i, { from, to, name }] of spans.entries()) {
      expect(bridges[i].name).toBe(name)
      expect(new Path(bridges[i].points, false).length).toBeCloseTo(to - from, 4)
      expect(course.viaduct((from + to) / 2 + course.length)).toBe(true)
      expect(course.viaduct(from - 1)).toBe(false)
    }
    expect(new Set(course.distances.map(surfaceAt))).toEqual(
      new Set(['asphalt', 'paving', 'gravel', 'wood']),
    )
  })

  it('rides a complete lap at constant power and continues across Maspernplatz', () => {
    let bike = { distanceM: 0, speedMps: 0, ascentM: 0 }
    for (let second = 0; second < 4000 && bike.distanceM < course.length; second++)
      bike = move(bike, 1, 200, 82, course.gradeAt)
    expect(course.progress(bike.distanceM).lap).toBe(2)
    expect(bike.ascentM).toBeCloseTo(course.ascent, 0)
    expect(course.gradeAt(bike.distanceM)).toBeCloseTo(course.gradeAt(bike.distanceM - course.length), 7)
  })
})

// Circumradius of three plan positions. A straight line gives Infinity.
function radius(a: XYZ, b: XYZ, c: XYZ) {
  const twiceArea = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x))
  return (horizontal(a, b) * horizontal(b, c) * horizontal(a, c)) / (2 * twiceArea)
}
