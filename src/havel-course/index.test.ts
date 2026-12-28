import { describe, expect, it } from 'vitest'
import { move } from '../ride/physics'
import { Path, horizontal, offset, type XYZ } from '../world/path'
import {
  basins,
  bridges,
  eastBank,
  landmarks,
  project,
  route,
  sections,
  segments,
  spans,
  underpasses,
  waterLevelNHN,
  westBank,
} from './index'

const path = new Path(route)
const start = (name: string) => path.distances[segments.find((s) => s.name === name)!.index]
const nhn = (p: XYZ) => p.y + waterLevelNHN(p.z)

function contains(ring: XYZ[], point: XYZ) {
  let inside = false
  let a = ring[ring.length - 1]
  for (const b of ring) {
    if (a.z > point.z !== b.z > point.z) {
      const t = (point.z - a.z) / (b.z - a.z)
      if (point.x < a.x + (b.x - a.x) * t) inside = !inside
    }
    a = b
  }
  return inside
}

// OSM node coordinates and DGM1 samples on the unmodified axes, in travel order.
// © OpenStreetMap contributors (ODbL 1.0), Berlin DGM1 (dl-de/zero-2-0).
const checkpoints = [
  [52.4838533, 13.2533277, 47.64], // Königsweg
  [52.4620618, 13.2265107, 55.01], // Kronprinzessinnenweg
  [52.4436639, 13.203472, 43.76],
  [52.4511766, 13.1930156, 45.14], // Havelchaussee
  [52.4689774, 13.1975533, 32.38], // Lieper Bucht
  [52.4707806, 13.2001032, 40.74],
  [52.4722546, 13.1997203, 49.53],
  [52.4751854, 13.1989352, 64.27],
  [52.4770861, 13.1984386, 75.22],
  [52.4782317, 13.1980341, 80.22], // Grunewaldturm
  [52.4853909, 13.1984096, 49.37],
  [52.4950884, 13.1998943, 44.92], // Schildhorn
  [52.5023988, 13.2118589, 32.0], // Rupenhorn
  [52.5094705, 13.2156277, 32.84],
  [52.5111159, 13.2216653, 56.17], // Angerburger Allee
  [52.5069331, 13.2354115, 63.56], // Heerstraße
  [52.5073367, 13.2418942, 54.75],
  [52.4970077, 13.2699778, 53.75], // Messe Süd
  [52.4901592, 13.2614082, 49.82], // Eichkampstraße
]

describe('Grunewald · Krone und Havelchaussee', () => {
  it('starts southwest at S Grunewald and follows the surveyed road heights', () => {
    expect(project(52.49, 13.25, 4)).toEqual({ x: 0, z: 0, y: 4 })
    expect(waterLevelNHN(-2000)).toBe(29.38)
    expect(waterLevelNHN(5000)).toBe(29.38)
    expect(horizontal(route[0], project(52.4889118, 13.2597977))).toBeLessThan(1)
    expect(path.at(0).dx).toBeLessThan(-0.5)
    expect(path.at(0).dz).toBeGreaterThan(0.75)
    expect(segments[0]).toEqual({ name: 'S Grunewald', index: 0 })
    expect(
      segments.every(
        ({ index }, i) =>
          Number.isInteger(index) && index < route.length && (!i || index > segments[i - 1].index),
      ),
    ).toBe(true)
    let previous = 0
    for (const [lat, lon, level] of checkpoints) {
      const { distance, separation } = path.project(project(lat, lon))
      expect(distance).toBeGreaterThan(previous)
      expect(separation).toBeLessThan(3.2)
      expect(Math.abs(nhn(path.position(distance)) - level)).toBeLessThan(0.5)
      previous = distance
    }
  })

  it('keeps the right-hand offsets and covers the full 3D distance once', () => {
    const forest = start('Königsweg'),
      road = start('Havelchaussee'),
      city = start('Angerburger Allee')
    expect(sections).toEqual([
      { kind: 'urban', from: 0, to: forest },
      { kind: 'krone', from: forest, to: road },
      { kind: 'chaussee', from: road, to: city },
      { kind: 'urban', from: city, to: path.length },
    ])
    // Signed lateral distances at straight portions, including the return.
    for (const [lat, lon, offset] of [
      [52.4838533, 13.2533277, 0.75],
      [52.4436639, 13.203472, 0.75],
      [52.4511766, 13.1930156, 2.05],
      [52.4722546, 13.1997203, 2.05],
      [52.4751854, 13.1989352, 2.05],
      [52.4901592, 13.2614082, 0.75],
    ]) {
      const axis = project(lat, lon)
      const p = path.at(path.project(axis).distance)
      const right = p.dx * (p.z - axis.z) - p.dz * (p.x - axis.x)
      expect(Math.abs(right - offset)).toBeLessThan(0.15)
    }
  })

  it('bounds spacing, change in grade and steering through every bend and the lap seam', () => {
    expect(path.length).toBeCloseTo(22130, -1)
    const edges = route.map((a, i) => {
      const b = route[(i + 1) % route.length]
      const distance = path.distances[i + 1] - path.distances[i]
      return { distance, grade: (b.y - a.y) / horizontal(a, b), angle: Math.atan2(b.z - a.z, b.x - a.x) }
    })
    expect(
      edges.every(
        ({ distance, grade }) => distance > 3.55 && distance < 3.65 && Math.abs(grade) < 0.072,
      ),
    ).toBe(true)
    const turns = edges.map(({ angle }, i) => {
      const delta = edges[(i + 1) % edges.length].angle - angle
      return Math.atan2(Math.sin(delta), Math.cos(delta))
    })
    expect(
      edges.every(({ distance, grade }, i) => {
        const next = (i + 1) % edges.length
        return (
          Math.abs(turns[i]) < distance / 22 &&
          Math.abs(turns[next] - turns[i]) < 0.04 &&
          Math.abs(edges[next].grade - grade) < 0.004
        )
      }),
    ).toBe(true)
  })

  it('keeps the full road and camera corridor clear of the return leg at the hairpins', () => {
    const points = route.map((_, i) => path.at(path.distances[i], 4.4))
    for (const width of [-5.8, 1.7]) {
      const edge = points.map((p) => offset(p, width))
      expect(
        edge.every((a, i) => {
          const b = edge[(i + 1) % edge.length]
          return (b.x - a.x) * points[i].dx + (b.z - a.z) * points[i].dz > 2.4
        }),
      ).toBe(true)
    }
    // Exclude the immediate neighbours in both directions across the timing line.
    points.sort((a, b) => a.x - b.x)
    for (const [i, p] of points.entries()) {
      for (let j = i + 1; j < points.length && points[j].x - p.x < 16; j++) {
        const along = Math.abs(p.distance - points[j].distance)
        if (Math.min(along, path.length - along) < 25) continue
        if (Math.abs(p.z - points[j].z) < 16) expect(horizontal(p, points[j])).toBeGreaterThan(16)
      }
    }
  })

  it('climbs continuously from Lieper Bucht to the Willi crest and descends on the north side', () => {
    const foot = start('Willi'),
      top = start('Grunewaldturm')
    expect(top - foot).toBeCloseTo(1190, -1)
    expect(path.position(top).y - path.position(foot).y).toBeCloseTo(47.6, 1)
    const grades = path.distances.filter((d) => d >= foot && d < top).map((d) => path.grade(d))
    expect(Math.min(...grades)).toBeGreaterThan(0)
    expect(Math.max(...grades)).toBeGreaterThan(5.8)
    expect(Math.max(...grades)).toBeLessThan(6.3)
    expect(path.grade(top + 460)).toBeLessThan(-4)
    const tower = landmarks.find((p) => p.name === 'Grunewaldturm')!.point
    expect(Math.abs(tower.y - 48.5)).toBeLessThan(0.2)
    expect(path.project(tower).separation).toBeCloseTo(89, 0)
    expect(Math.abs(path.project(tower).distance - top)).toBeLessThan(50)
  })

  it('stays below Stößenseebrücke and on three elevated decks toward Messe Süd', () => {
    const [below] = underpasses
    expect(below.name).toBe('Stößenseebrücke')
    expect(below.to - below.from).toBeGreaterThan(24)
    expect(nhn(path.position((below.from + below.to) / 2))).toBeCloseTo(33, 0)
    expect(spans.map((s) => s.name)).toEqual(['Heerstraßenbrücke', 'Jafféstraße', 'Messedamm'])
    const levels = [61.1, 57.2, 53.5]
    for (const [i, { from, to, name }] of spans.entries()) {
      expect(from).toBeGreaterThan(i ? spans[i - 1].to : below.to)
      expect(to).toBeLessThan(path.length)
      expect(bridges[i].name).toBe(name)
      const deck = new Path(bridges[i].points, false)
      expect(to - from - deck.length).toBeGreaterThan(10)
      for (let d = from; d <= to; d += 1) {
        expect(Math.abs(nhn(path.position(d)) - levels[i])).toBeLessThan(0.4)
        expect(Math.abs(path.grade(d))).toBeLessThan(1.7)
      }
      const { separation } = deck.project(path.position((from + to) / 2))
      expect(separation).toBeCloseTo(0.75, 1)
    }
  })

  it('pairs both banks from north to south and leaves the road and Schildhorn on dry land', () => {
    expect(eastBank).toHaveLength(westBank.length)
    expect(
      eastBank.every(
        ({ x, y, z }, i) =>
          z === westBank[i].z &&
          x > westBank[i].x &&
          y === 0 &&
          westBank[i].y === 0 &&
          (!i || z > eastBank[i - 1].z),
      ),
    ).toBe(true)
    expect(basins).toHaveLength(2)
    const outlines = [[...westBank, ...eastBank.slice().reverse()], ...basins]
    const monument = landmarks.find((p) => p.name === 'Schildhorndenkmal')!.point
    expect(contains(outlines[0], landmarks.find((p) => p.name === 'Lieper Bucht')!.point)).toBe(true)
    for (const ring of outlines) {
      expect(ring.every((p) => p.y === 0)).toBe(true)
      expect(contains(ring, monument)).toBe(false)
      expect(contains(ring, route[0])).toBe(false)
      const shore = new Path(ring)
      expect(shore.project(monument).separation).toBeGreaterThan(10)
      expect(route.every((p) => shore.project(p).separation > 10)).toBe(true)
    }
  })

  it('can ride a full lap with the simulator grade lookup', () => {
    let ride = { distanceM: 0, speedMps: 0, ascentM: 0 }
    const grade = (d: number) => path.grade(d)
    for (let t = 0; t < 3600 && ride.distanceM < path.length; t++) ride = move(ride, 1, 200, 82, grade)
    expect(ride.distanceM).toBeGreaterThanOrEqual(path.length)
    expect(ride.ascentM).toBeCloseTo(153, 0)
    expect(path.grade(ride.distanceM)).toBeCloseTo(path.grade(ride.distanceM - path.length), 7)
  })
})
