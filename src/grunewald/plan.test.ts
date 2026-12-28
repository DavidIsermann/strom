import { describe, expect, it } from 'vitest'
import { Path } from '../world/path'
import { clearance, plan, sites, type Site } from './plan'

const road = Object.assign(
  new Path([
    { x: 0, y: 0, z: 0 },
    { x: 200, y: 0, z: 0 },
    { x: 200, y: 0, z: 200 },
    { x: 0, y: 0, z: 200 },
  ]),
  { geography: { spans: [{ from: 449, to: 480 }] } },
)
// Split long straights so the width of one street does not affect its neighbour.
const course = Object.assign(new Path(road.sections(4).slice(0, -1)), { geography: road.geography })
const sections = [
  { from: 0, to: 100, kind: 'krone' },
  { from: 100, to: 340, kind: 'chaussee' },
  { from: 340, to: 800, kind: 'urban' },
] as const
const pine = (x: number, z: number): Site => ({ x, z, height: 23, diameter: 0.36, species: 'K' })

describe('Grunewald – Standorte', () => {
  it('hält die Fahrbahn auf beiden Seiten, Übergänge, Brücken und Sperrkreise frei', () => {
    const clear = clearance(course, sections, [{ x: 70, z: 70, radius: 25 }])
    expect(clear(pine(33, -4.5))).toBe(false)
    expect(clear(pine(33, 3.5))).toBe(true)
    expect(clear(pine(33, -5))).toBe(true)
    expect(clear(pine(81, -6.5))).toBe(false)
    expect(clear(pine(150, -7.25))).toBe(false)
    expect(clear(pine(150, 3))).toBe(false)
    expect(clear(pine(150, 4))).toBe(true)
    expect(clear({ ...pine(150, 4.2), species: 'L', height: 6 })).toBe(false)
    expect(clear({ ...pine(150, 4), species: 'S', height: 1.9 })).toBe(false)
    expect(clear({ ...pine(150, 5), species: 'S', height: 1.9 })).toBe(true)
    expect(clear(pine(141, 209))).toBe(false)
    expect(clear(pine(-4, 105))).toBe(false)
    expect(clear(pine(96, 70))).toBe(false)
    expect(clear(pine(100, 70))).toBe(true)
  })
  it('markiert nur starke, straßennahe Alleebäume der Havelchaussee zur Straße hin', () => {
    const check = clearance(course, sections, [])
    const oak = (x: number, z: number): Site => ({
      ...pine(x, z),
      species: 'L',
      avenue: true,
      diameter: 0.55,
    })
    expect(check(oak(120, 4))).toEqual({ x: 0, z: -1 })
    expect(check(oak(120, -8))).toEqual({ x: 0, z: 1 })
    expect(check(oak(120, 8))).toBe(true)
    expect(check(oak(150, 4))).toBe(true)
    expect(check(oak(51, 4))).toBe(true)
    expect(check({ ...oak(120, 4), diameter: 0.28 })).toBe(true)
    expect(check({ ...oak(120, 4), avenue: false })).toBe(true)
  })
  it('enthält vier Wuchsformen, eindeutige Stammfüße und eine freie Turmlichtung', () => {
    const points = [...sites()]
    expect(points.length).toBeGreaterThan(30000)
    expect(new Set(points.map((p) => [p.x, p.z].join(','))).size).toBe(points.length)
    expect(new Set(points.map((p) => p.species))).toEqual(new Set(['K', 'B', 'L', 'S']))
    expect(
      points.every((p) => Number.isFinite(p.x + p.z + p.diameter) && p.height >= 0.8 && p.height <= 32),
    ).toBe(true)
    expect(points.some((p) => Math.hypot(p.x + 3616.86, p.z - 1314.06) < 28)).toBe(false)
    const sideView = new Path(
      [
        { x: -3531.26, y: 0, z: 1290.65 },
        { x: -3616.85, y: 0, z: 1314.08 },
      ],
      false,
    )
    expect(points.some((p) => sideView.project(p).separation < 10)).toBe(false)
  })
  it('bricht auch während der Bodenabfragen ab und verwirft Wasser und Datenlücken', async () => {
    const controller = new AbortController()
    let count = 0
    await expect(
      plan(
        course,
        sections,
        () => {
          if (++count === 100) controller.abort()
          return 8
        },
        [],
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(count).toBeLessThan(4100)
    expect(await plan(course, sections, (x) => (x > 0 ? NaN : 0), [])).toEqual([])
  })
})
