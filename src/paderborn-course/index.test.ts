import { describe, expect, it } from 'vitest'
import { move } from '../ride/physics'
import { circuits } from '../world/course'
import { horizontal, Path } from '../world/path'
import { routeStops } from '../world/stops'
import { elevation } from '../ui/routeModel'
import { bridges, datum, eastBank, project, route, spans, westBank } from './index'

const course = circuits.haxterberg

// Original OSM nodes before smoothing, with DGM1 samples in metres above NHN.
// © OpenStreetMap contributors (ODbL 1.0), Geobasis NRW (dl-de/zero-2-0).
const checkpoints = [
  [51.7187326, 8.7546605, 117.14],
  [51.7153403, 8.7525726, 124.01],
  [51.708754, 8.7513057, 142.56],
  [51.6999489, 8.7589564, 187.81],
  [51.685744, 8.7672819, 245.75], // Airfield
  [51.6803335, 8.7702899, 247.92],
  [51.673586, 8.7838511, 177.87], // Haxtergrund
  [51.6636925, 8.7728765, 197.83],
  [51.659473, 8.7698018, 162.33],
  [51.6640043, 8.7563597, 156.24],
  [51.6641877, 8.7280881, 166.0], // Borchen
  [51.66812, 8.7206189, 129.86],
  [51.6723897, 8.7150262, 129.27],
  [51.6845768, 8.6983353, 123.42], // Wewer
  [51.6969957, 8.7111262, 121.23],
  [51.7088089, 8.7204952, 119.94],
  [51.7156988, 8.7243124, 116.8],
  [51.7208802, 8.7492076, 111.27],
]

describe('Paderborn · Haxterberg und Almetal', () => {
  it('passes the survey points in travel order and shows their NHN heights', () => {
    expect(project(51.723106, 8.751818)).toEqual({ x: 0, z: 0, y: 0 })
    expect(course.region).toBe('paderborn')
    expect(course.cityName).toBe('Paderborn')
    expect(course.length).toBeCloseTo(24527.35, 1)
    expect(course.ascent).toBeCloseTo(248, 0)
    // The survey node at Maspernplatz falls just before the smoothed start line.
    expect(horizontal(route[0], project(51.7227975, 8.7519491))).toBeLessThan(2)
    expect(elevation(course, 0)).toBeCloseTo(107.85, 1)
    let previous = 0
    for (const [lat, lon, height] of checkpoints) {
      const { distance, separation } = course.project(project(lat, lon))
      expect(distance).toBeGreaterThan(previous)
      expect(separation).toBeLessThan(3)
      expect(Math.abs(elevation(course, distance) - height)).toBeLessThan(0.45)
      previous = distance
    }
    expect(Math.max(...route.map((p) => p.y + datum))).toBeCloseTo(247.84, 1)
  })
  it('has a continuous riding line and grade at every start, including the lap seam', () => {
    const stops = routeStops(course)
    expect(stops).toHaveLength(21)
    for (const { at, name } of stops) expect(course.progress(at).segment).toBe(name)
    expect(course.progress(course.length)).toMatchObject({
      lap: 2,
      segment: 'Maspernplatz',
      next: 'Michaelstraße',
    })
    const gaps = route.map((p, i) => horizontal(p, route[(i + 1) % route.length]))
    expect(Math.min(...gaps)).toBeGreaterThan(3.35)
    expect(Math.max(...gaps)).toBeLessThan(3.52)
    const grades = course.distances.map(course.gradeAt)
    expect(Math.min(...grades)).toBeCloseTo(-13, 0)
    expect(Math.max(...grades)).toBeCloseTo(10, 0)
    expect(Math.abs(course.gradeAt(-0.1) - course.gradeAt(0.1))).toBeLessThan(0.1)
    expect(course.at(-0.1).dx).toBeCloseTo(course.at(0.1).dx, 2)
  })
  it('crosses the bridges at their surveyed height', () => {
    // Deck heights from DOM1 in the middle of the riding line, in metres above the datum.
    for (const [i, height, room] of [
      [2, 85.75, 0.15],
      [3, 31.1, 0.4], // A short humpback, slightly rounded for the ride
      [5, 20.25, 0.1],
      [6, 24.03, 0.1],
      [7, 6.15, 0.15],
    ]) {
      const { from, to } = spans[i]
      expect(Math.abs(course.position((from + to) / 2).y - height)).toBeLessThan(room)
    }
  })
  it('pairs the Alme banks downhill and locates the bridge decks on the route', () => {
    expect(eastBank.length).toBeGreaterThan(100)
    expect(eastBank.length).toBe(westBank.length)
    for (const [i, p] of eastBank.entries()) {
      expect(horizontal(p, westBank[i])).toBeCloseTo(9, 5)
      if (i) expect(p.y).toBeLessThanOrEqual(eastBank[i - 1].y)
    }
    expect(spans).toHaveLength(8)
    for (const [i, { from, to, name }] of spans.entries()) {
      expect(name).toBeTruthy()
      expect(bridges[i].name).toBe(name)
      expect(new Path(bridges[i].points, false).length).toBeCloseTo(to - from, 5)
      expect(course.viaduct((from + to) / 2 + course.length)).toBe(true)
      expect(course.viaduct(from - 1)).toBe(false)
    }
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
