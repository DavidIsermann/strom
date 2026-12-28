import { describe, expect, it } from 'vitest'
import {
  bridges, eastBank, landmarks, northRoute, northSegments, project,
  route as mainRoute, segments as mainSegments, westBank, type Point,
} from './index'

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
const orientation = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)

function closestOnLine(p: Point, line: Point[]) {
  let closest = { offset: Infinity, y: 0 }
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]
    const b = line[i]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const fraction = ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)
    const t = Math.max(0, Math.min(1, fraction))
    const offset = Math.hypot(a.x + t * dx - p.x, a.z + t * dz - p.z)
    if (offset < closest.offset) closest = { offset, y: a.y + t * (b.y - a.y) }
  }
  return closest
}

describe.each([
  { name: 'Rheinkurs', route: mainRoute, segments: mainSegments, length: 9149, underNorthBridge: 0 },
  { name: 'Nordschleife', route: northRoute, segments: northSegments, length: 13225, underNorthBridge: 1 },
])('$name', ({ route, segments, length, underNorthBridge }) => {
  it('uses the requested metre projection and starts facing south towards the Rheinturm', () => {
    expect(project(51.23, 6.77)).toEqual({ x: 0, z: 0, y: 0 })
    const p = project(51.24, 6.78, 4)
    expect(p.x).toBeCloseTo(697)
    expect(p.z).toBeCloseTo(-1112.5)
    expect(p.y).toBe(4)
    const start = route[0]
    const tower = landmarks.find(({ name }) => name === 'Rheinturm')!.point
    expect(distance(start, project(51.22738, 6.77058))).toBeLessThan(5)
    expect(distance(start, tower)).toBeCloseTo(1220, -2)
    const bearing = (to: Point) => Math.atan2(to.x - start.x, to.z - start.z)
    expect(bearing(route[1])).toBeLessThan(0)
    expect(Math.abs(bearing(route[1]) - bearing(tower))).toBeLessThan(Math.PI / 7)
    expect(Math.min(...route.map(q => distance(q, tower)))).toBeGreaterThan(30)
  })

  it('has ordered section indices and starts at Burgplatz', () => {
    expect(segments[0]).toEqual({ name: 'Burgplatz', index: 0 })
    expect(segments.every(({ index }, i) => Number.isInteger(index)
      && index < route.length && (!i || index > segments[i - 1].index))).toBe(true)
  })

  it('keeps spacing, grade and curvature smooth across every edge including the finish', () => {
    const edges = route.map((p, i) => {
      const q = route[(i + 1) % route.length]
      const step = distance(p, q)
      return { length: step, grade: (q.y - p.y) / step, angle: Math.atan2(q.z - p.z, q.x - p.x) }
    })
    expect(edges.reduce((sum, e) => sum + e.length, 0)).toBeCloseTo(length, -1)
    expect(edges.every(e => e.length > 3.9 && e.length < 4.1)).toBe(true)
    expect(Math.max(...edges.map(e => Math.abs(e.grade)))).toBeLessThan(0.05)
    const changes = edges.map((e, i) => {
      const next = edges[(i + 1) % edges.length]
      const delta = next.angle - e.angle
      return {
        grade: Math.abs(e.grade - next.grade),
        turn: Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))),
      }
    })
    expect(Math.max(...changes.map(c => c.grade))).toBeLessThan(0.005)
    expect(Math.max(...changes.map(c => c.turn))).toBeLessThan(0.13)
  })

  it('separates both levels where the cycleway crosses itself', () => {
    const clearances: number[] = []
    for (let i = 0; i < route.length; i++) {
      const a = route[i]
      const b = route[(i + 1) % route.length]
      for (let j = i + 2; j < route.length; j++) {
        const c = route[j]
        const d = route[(j + 1) % route.length]
        if (Math.abs(c.x - a.x) > 10 || Math.abs(c.z - a.z) > 10) continue
        const ca = orientation(c, d, a)
        const cb = orientation(c, d, b)
        if (ca * cb >= 0) continue
        const ac = orientation(a, b, c)
        const ad = orientation(a, b, d)
        if (ac * ad >= 0) continue
        const y1 = a.y + (b.y - a.y) * ca / (ca - cb)
        const y2 = c.y + (d.y - c.y) * ac / (ac - ad)
        clearances.push(Math.abs(y1 - y2))
      }
    }
    expect(clearances).toHaveLength(2 + underNorthBridge)
    expect(Math.min(...clearances)).toBeGreaterThan(8)
  })

  it('pairs banks without inverted triangles and crosses water only on the two decks', () => {
    expect(westBank.length).toBe(eastBank.length)
    const river: boolean[] = route.map(() => false)
    for (let i = 1; i < eastBank.length; i++) {
      const a = eastBank[i - 1]
      const b = eastBank[i]
      const c = westBank[i]
      const d = westBank[i - 1]
      expect(orientation(a, b, d)).toBeGreaterThan(0)
      expect(orientation(c, d, b)).toBeGreaterThan(0)
      expect(distance(b, c)).toBeGreaterThan(230)
      for (let j = 0; j < route.length; j++) {
        const p = route[j]
        if (orientation(a, b, p) >= 0 && orientation(b, c, p) >= 0
          && orientation(c, d, p) >= 0 && orientation(d, a, p) >= 0) river[j] = true
      }
    }
    expect(river.filter((wet, i) => wet && !river[i - 1])).toHaveLength(2)
    const crossings = new Set<string>()
    route.forEach((p, i) => {
      if (!river[i]) return
      const [deck] = bridges.map(b => ({ name: b.name, ...closestOnLine(p, b.points) }))
        .sort((a, b) => a.offset - b.offset)
      crossings.add(deck.name)
      expect(deck.offset).toBeGreaterThan(10)
      expect(deck.offset).toBeLessThan(13)
      expect(Math.abs(p.y - deck.y)).toBeLessThan(0.15)
    })
    expect([...crossings]).toEqual(['Rheinkniebrücke', 'Theodor-Heuss-Brücke'])
  })

  it('keeps pylons on their deck and leaves room at every underpass', () => {
    expect(bridges.map(b => b.pylons.length)).toEqual([2, 1, 4])
    for (const { points, pylons } of bridges) {
      expect(points[0].x).toBeLessThan(points[points.length - 1].x)
      for (const pylon of pylons) {
        expect(Math.abs(closestOnLine(pylon, points).y - pylon.y)).toBeLessThan(0.1)
        expect(closestOnLine(pylon, route).offset).toBeGreaterThan(2.5)
      }
    }
    const passes = bridges.map(({ points }) => {
      const below = route.map(p => {
        const { offset, y } = closestOnLine(p, points)
        if (offset < 3) expect(y - p.y).toBeGreaterThan(8)
        return offset < 3
      })
      return below.filter((hit, i) => hit && !below[i - 1]).length
    })
    expect(passes).toEqual([2, 2, underNorthBridge])
  })
})
