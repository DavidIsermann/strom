import { describe, expect, it } from 'vitest'
import { Path, horizontal, mix } from '../world/path'
import {
  basins,
  bridges,
  eastBank,
  landmarks,
  laneOffset,
  project,
  route,
  segments,
  shared,
  sharedAxis,
  spans,
  waterLevelNHN,
  westBank,
  type Point,
} from './index'

const path = new Path(route)
const orient = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)

function inside(p: Point, ring: Point[]) {
  let hit = false
  let a = ring[ring.length - 1]
  for (const b of ring) {
    if (a.z > p.z !== b.z > p.z && p.x < mix(a.x, b.x, (p.z - a.z) / (b.z - a.z))) hit = !hit
    a = b
  }
  return hit
}

describe('Golzheim – Uerdingen', () => {
  it('starts on the right bank facing northwest and passes the bridges in order', () => {
    expect(horizontal(route[0], project(51.25107, 6.75635))).toBeLessThan(4)
    expect(path.at(0).dx).toBeLessThan(0)
    expect(path.at(0).dz).toBeLessThan(0)
    expect(segments[0]).toEqual({ name: 'Golzheim', index: 0 })
    expect(
      segments.every(
        ({ index }, i) =>
          Number.isInteger(index) && index < route.length && (i === 0 || index > segments[i - 1].index),
      ),
    ).toBe(true)
    const names = ['Flughafenbrücke', 'Drehbrücke', 'Rheinbrücke Uerdingen']
    expect(bridges.map((b) => b.name)).toEqual(names)
    expect(spans.map((b) => b.name)).toEqual(names)
    expect(shared).toHaveLength(2)
    const ranges = [shared[0], ...spans, shared[1]]
    expect(
      ranges.every(
        ({ from, to }, i) =>
          0 <= from && from < to && to < path.length && (!i || ranges[i - 1].to < from),
      ),
    ).toBe(true)
  })

  it('rounds every bend, slope transition and the closing edge', () => {
    const edges = route.map((p, i) => {
      const q = route[(i + 1) % route.length]
      const length = horizontal(p, q)
      return { length, grade: (q.y - p.y) / length, angle: Math.atan2(q.z - p.z, q.x - p.x) }
    })
    expect(path.length).toBeCloseTo(36903, -1)
    expect(edges.every((e) => e.length > 3.95 && e.length < 4.05 && Math.abs(e.grade) < 0.045)).toBe(
      true,
    )
    const smooth = edges.every((e, i) => {
      const next = edges[(i + 1) % edges.length]
      const angle = e.angle - next.angle
      return (
        Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.125 &&
        Math.abs(e.grade - next.grade) < 0.005
      )
    })
    expect(smooth).toBe(true)
  })

  it('extends the paired Rhine cross sections beyond both ends of the course', () => {
    expect(eastBank.length).toBe(westBank.length)
    for (const bank of [eastBank, westBank]) {
      expect(bank[0].z).toBeLessThan(-14800)
      expect(bank[bank.length - 1].z).toBeGreaterThan(route[0].z + 1500)
      expect(bank.every((p) => p.y === 0)).toBe(true)
    }
    expect(eastBank.every((p, i) => horizontal(p, westBank[i]) > 245)).toBe(true)
    const upright = eastBank.slice(1).every((b, i) => {
      const a = eastBank[i],
        c = westBank[i + 1],
        d = westBank[i]
      return orient(a, b, d) > 0 && orient(c, d, b) > 0 && orient(a, b, c) > 0 && orient(c, d, a) > 0
    })
    expect(upright).toBe(true)
  })

  it('keeps the river level flat while compensating the northward fall in NHN', () => {
    expect(waterLevelNHN(0)).toBe(27.7)
    expect(waterLevelNHN(-5400)).toBe(26.6)
    expect(waterLevelNHN(-13300)).toBe(23.4)
    expect(waterLevelNHN(-16000)).toBe(23.4)
    for (let z = -16000; z < 0; z += 100) {
      const rise = waterLevelNHN(z + 100) - waterLevelNHN(z)
      expect(rise).toBeGreaterThanOrEqual(0)
      expect(rise).toBeLessThan(0.14)
    }
    const heights = route.map((p) => p.y)
    expect(Math.min(...heights)).toBeGreaterThan(2)
    expect(Math.max(...heights)).toBeLessThan(24)
    const ascent = route.reduce(
      (sum, p, i) => sum + Math.max(0, route[(i + 1) % route.length].y - p.y),
      0,
    )
    expect(ascent).toBeCloseTo(65, 0)
  })

  it('rides to the right of one common axis on both dike passes', () => {
    const centre = new Path(sharedAxis, false)
    expect(centre.length).toBeGreaterThan(4500)
    for (const [i, { from, to }] of shared.entries()) {
      expect(Math.abs(to - from - centre.length)).toBeLessThan(5)
      const aligned = route.every((_, j) => {
        const d = path.distances[j]
        if (d < from || d > to) return true
        const bike = path.at(d)
        const axis = centre.at(centre.project(bike).distance)
        const right = (bike.z - axis.z) * bike.dx - (bike.x - axis.x) * bike.dz
        const margin = Math.min(d - from, to - d) < 25 ? 0.4 : 0.08
        const direction = bike.dx * axis.dx + bike.dz * axis.dz
        return (
          Math.abs(right - laneOffset) < margin &&
          Math.abs(bike.y - axis.y) < 0.05 &&
          (i === 0 ? direction : -direction) > 0.98
        )
      })
      expect(aligned).toBe(true)
    }
  })

  it('crosses itself only at the two separated levels of the A44', () => {
    // Sweep by x to avoid checking every pair of edges of a 37 km loop.
    const edges = route
      .map((a, i) => {
        const b = route[(i + 1) % route.length]
        return { a, b, i, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x) }
      })
      .sort((a, b) => a.left - b.left)
    const lowPasses: number[] = []
    for (const [k, e] of edges.entries()) {
      for (let j = k + 1; j < edges.length && edges[j].left <= e.right; j++) {
        const f = edges[j]
        const a = orient(f.a, f.b, e.a),
          b = orient(f.a, f.b, e.b)
        const c = orient(e.a, e.b, f.a),
          d = orient(e.a, e.b, f.b)
        if (a * b >= 0 || c * d >= 0) continue
        const y1 = mix(e.a.y, e.b.y, a / (a - b))
        const y2 = mix(f.a.y, f.b.y, c / (c - d))
        expect(Math.abs(y1 - y2)).toBeGreaterThan(8)
        const high = path.distances[y1 > y2 ? e.i : f.i]
        const low = path.distances[y1 > y2 ? f.i : e.i]
        expect(high).toBeGreaterThan(spans[0].from)
        expect(high).toBeLessThan(spans[0].to)
        lowPasses.push(shared.findIndex((r) => r.from <= low && low <= r.to))
      }
    }
    expect(lowPasses.sort()).toEqual([0, 1])
  })

  it('joins the harbour to the west bank and crosses water only on the right decks', () => {
    const river = [...eastBank, ...[...westBank].reverse()]
    const [basin] = basins
    expect(basin.every((p) => p.y === 0)).toBe(true)
    const bank = new Path(westBank, false)
    const mouth = basin.filter((p) => bank.project(p).separation < 0.01)
    expect(horizontal(mouth[0], mouth[mouth.length - 1])).toBeGreaterThan(200)
    for (const name of ['Krefelder Rheinhafen', 'Wendebecken']) {
      const p = landmarks.find((m) => m.name === name)!.point
      expect(inside(p, basin)).toBe(true)
      expect(inside(p, river)).toBe(false)
    }
    const decks = bridges.map((b) => new Path(b.points, false))
    const offsets = [17.1, 4.2, 11]
    const crossings: string[] = []
    let previous = ''
    for (const [i, p] of route.entries()) {
      const water = inside(p, river) ? 'Rhine' : inside(p, basin) ? 'Harbour' : ''
      if (water) {
        const d = path.distances[i]
        const n = spans.findIndex((r) => r.from <= d && d <= r.to)
        expect(n).toBeGreaterThanOrEqual(0)
        if (water !== previous) crossings.push(water + ' / ' + spans[n].name)
        const hit = decks[n].project(p)
        expect(Math.abs(hit.separation - offsets[n])).toBeLessThan(0.35)
        expect(Math.abs(decks[n].position(hit.distance).y - p.y)).toBeLessThan(0.15)
      }
      previous = water
    }
    expect(crossings).toEqual([
      'Rhine / Flughafenbrücke',
      'Harbour / Drehbrücke',
      'Harbour / Rheinbrücke Uerdingen',
      'Rhine / Rheinbrücke Uerdingen',
    ])
  })

  it('places each pylon at deck height and clear of the rider', () => {
    expect(bridges.map((b) => b.pylons.length)).toEqual([2, 0, 4])
    for (const { points, pylons } of bridges) {
      expect(points.every((p, i) => !i || p.x > points[i - 1].x)).toBe(true)
      const axis = new Path(points, false)
      for (const p of pylons) {
        const { distance } = axis.project(p)
        expect(Math.abs(p.y - axis.position(distance).y)).toBeLessThan(0.05)
        expect(path.project(p).separation).toBeGreaterThan(3.8)
      }
    }
  })

  it('turns off the B288 before Mündelheim and steps through the fields to the dike', () => {
    const [, , bridge] = bridges
    const east = path.project(bridge.points[bridge.points.length - 1]).distance
    const exit = path.project({ x: -6691, z: -14020 }).distance
    expect(exit - east).toBeGreaterThan(600)
    expect(exit - east).toBeLessThan(850)
    const checkpoints = [
      [-6615, -13842],
      [-6263, -13770],
      [-6337, -13416],
      [-6126, -13236],
      [-6099, -13105],
    ]
    let last = exit
    for (const [x, z] of checkpoints) {
      const hit = path.project({ x, z })
      expect(hit.separation).toBeLessThan(15)
      expect(hit.distance).toBeGreaterThan(last)
      last = hit.distance
    }
  })
})
