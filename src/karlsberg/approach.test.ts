import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Mesh, PerspectiveCamera, Vector3 } from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { plan } from '../grunewald/plan'
import { sections, spans } from '../havel-course'
import { fallback } from '../havel-terrain/fallback'
import { decode, sampler } from '../havel-terrain/field'
import { fitRoad } from '../havel-terrain/road'
import { planHavelPeople } from '../havelmenschen'
import { roadWidth } from '../havelweg/profile'
import { clearance } from '../waldgrund/clearance'
import { scatter, stride } from '../waldgrund/scatter'
import { exclusions as fittings } from '../waldsaum/exclusions'
import { circuits } from '../world/course'
import { havelSites } from '../world/havelSites'
import { rideCamera } from '../world/rideCamera'
import { signs } from './approach'
import { drive, square, vergeExclusions, type Pair } from './drive'
import { createKarlsberg, karlsberg } from './index'
import { yaw } from './site'

const course = circuits.havel
const profile = roadWidth(sections, spans)
const relief = join(process.env.STROM_ASSETS ?? 'public', 'havel-terrain/grunewald-v1.bin')
const c = Math.cos(yaw),
  s = Math.sin(yaw)
const local = (p: { x: number; z: number }): Pair => {
  const x = p.x - karlsberg.x,
    z = p.z - karlsberg.z
  return [c * x - s * z, s * x + c * z]
}
const outline = (rows: typeof drive) => [
  ...rows.map((r) => r.left),
  ...rows.map((r) => r.right).reverse(),
]
const areas = [outline(drive), outline(square)]

/** Signed distance to the outline, negative on the paving. */
function outside([u, v]: Pair) {
  return Math.min(
    ...areas.map((ring) => {
      let best = Infinity,
        inside = false
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[i],
          [p, q] = ring[j]
        const t = Math.max(
          0,
          Math.min(1, ((u - a) * (p - a) + (v - b) * (q - b)) / ((p - a) ** 2 + (q - b) ** 2 || 1)),
        )
        best = Math.min(best, Math.hypot(a + t * (p - a) - u, b + t * (q - b) - v))
        if (b > v !== q > v && u < ((p - a) * (v - b)) / (q - b) + a) inside = !inside
      }
      return inside ? -best : best
    }),
  )
}

describe.each(['base', 'dgm'])('approach on the %s relief', { timeout: 30000 }, (mode) => {
  const missing = mode === 'dgm' && !existsSync(relief)
  let ground: ReturnType<typeof sampler>
  let stage: ReturnType<typeof createKarlsberg>
  let paving: Mesh
  const world: Record<string, Vector3[]> = {}

  beforeAll(async () => {
    if (missing) return
    const route = { points: course.points, distances: course.distances, sections, spans }
    const field =
      mode === 'base'
        ? fallback(route)
        : await decode(
            new Response(readFileSync(relief)).body!.pipeThrough(new DecompressionStream('gzip')),
          )
    fitRoad(field, route)
    ground = sampler(field)
    stage = createKarlsberg(course, ground)
    stage.root.updateMatrixWorld()
    for (const mesh of stage.root.children as Mesh[]) {
      const p = mesh.geometry.getAttribute('position')
      world[mesh.name] = Array.from({ length: p.count }, (_, i) =>
        new Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld),
      )
    }
    paving = stage.root.getObjectByName('Karlsberg · Pflaster der Zufahrt') as Mesh
  }, 60000)
  afterAll(() => stage?.dispose())

  it.skipIf(missing)('drapes the setts closely and joins the asphalt from below', () => {
    const v = world[paving.name],
      index = paving.geometry.index!.array
    let low = Infinity,
      high = -Infinity,
      above = -Infinity,
      joint = -Infinity,
      where: Pair = [0, 0]
    const p = new Vector3()
    for (let i = 0; i < index.length; i += 3) {
      const corners = [v[index[i]], v[index[i + 1]], v[index[i + 2]]]
      const buried = corners.some((q) => q.y < ground(q.x, q.z) - 0.02)
      for (const w of [
        [1 / 3, 1 / 3, 1 / 3],
        [0.5, 0.5, 0],
        [0, 0.5, 0.5],
        [0.5, 0, 0.5],
      ]) {
        p.set(0, 0, 0)
        for (let k = 0; k < 3; k++) p.addScaledVector(corners[k], w[k])
        const [, y] = local(p)
        let depth = Infinity
        if (y > 80) {
          const { distance, separation } = course.project(p)
          depth = separation + profile(distance).left
          const road = course.position(distance).y
          if (depth < 0.83) above = Math.max(above, p.y - road)
          if (depth > 0.8 && depth < 0.9 && !buried)
            joint = Math.max(joint, Math.abs(p.y - road + 0.041))
        }
        if (depth < 2.5) continue
        const gap = p.y - ground(p.x, p.z)
        if (!buried && gap < low) [low, where] = [gap, local(p)]
        high = Math.max(high, gap)
      }
    }
    console.info(mode, 'paving', { low, where, high, above, joint })
    expect(low).toBeGreaterThan(0)
    expect(high).toBeLessThan(0.16)
    expect(above).toBeLessThan(0)
    expect(joint).toBeLessThan(0.03)
    const n = paving.geometry.getAttribute('normal')
    let up = 0
    for (let i = 0; i < n.count; i++) if (n.getY(i) > 0.5) up++
    expect(up / n.count).toBeGreaterThan(0.7)
  })

  it.skipIf(missing)('keeps every upright piece away from the riders, cameras and walkers', () => {
    const walkers = planHavelPeople(course, ground).people.filter(
      (p) => Math.hypot(p.x - karlsberg.x, p.z - karlsberg.z) < 110,
    )
    expect(walkers.length).toBeGreaterThan(4)
    const lines = walkers.flatMap((p) => [p, ...(p.path ?? [])])
    let road = Infinity,
      people = Infinity,
      step = 0
    for (const [name, points] of Object.entries(world)) {
      if (name.endsWith('Kontaktschatten') || name === paving.name) continue
      for (const p of points) {
        const [u, v] = local(p)
        if (v > 60) {
          const { distance, separation } = course.project(p)
          road = Math.min(road, separation + profile(distance).left)
        }
        // Only the new street furniture and the parapets, not the podium
        // on which two of the visitors stand.
        if (v < 13.9 || Math.abs(u) > 20 || p.y < ground(p.x, p.z) + 0.12) continue
        for (const q of lines)
          if (q.y < p.y + 0.2) people = Math.min(people, Math.hypot(p.x - q.x, p.z - q.z))
      }
    }
    for (const q of lines) {
      const at = local(q)
      if (outside(at) > -0.3) continue
      let best = Infinity,
        y = 0
      for (const p of world[paving.name]) {
        const d = (p.x - q.x) ** 2 + (p.z - q.z) ** 2
        if (d < best) [best, y] = [d, p.y - ground(p.x, p.z)]
      }
      step = Math.max(step, Math.abs(y))
    }
    console.info(mode, 'clearance', { road, people, step })
    // Outer edge of the verge strip is at 0.83 m, the camera keeps to the asphalt.
    expect(road).toBeGreaterThan(1.5)
    expect(people).toBeGreaterThan(0.9)
    expect(step).toBeLessThan(0.06)
    for (const at of [...signs.stops, signs.entry]) expect(outside([...at])).toBeGreaterThan(0.45)
  })

  it.skipIf(missing)(
    'stays clear of trees, lamps, buildings and the furniture of the forest',
    async () => {
      const sites = havelSites(course, ground)
      const trees = await plan(course, sections, ground, sites.trees)
      const gap = (list: readonly { x: number; z: number }[]) =>
        Math.min(...list.filter((p) => Math.hypot(...local(p)) < 200).map((p) => outside(local(p))), 99)
      const stems = gap(trees),
        lamps = gap(sites.lights),
        seats = gap(fittings)
      const posts = [...signs.stops, signs.entry].map(([u, v]) =>
        Math.min(
          ...trees.map((t) => {
            const [a, b] = local(t)
            return Math.hypot(a - u, b - v) - (t.species === 'S' ? t.height * 0.47 : t.diameter)
          }),
        ),
      )
      console.info(mode, 'neighbours', { stems, lamps, seats, posts })
      expect(stems).toBeGreaterThan(1)
      expect(lamps).toBeGreaterThan(2)
      expect(seats).toBeGreaterThan(2)
      expect(Math.min(...posts)).toBeGreaterThan(0.4)
    },
  )

  it.skipIf(missing)('offers matching gaps for the grasses at the mouth', () => {
    const count = (discs: typeof vergeExclusions) => {
      const clear = clearance(course, discs)
      let middle = 0,
        rim = 0
      for (let d = 11212; d < 11420; d += 8) {
        const data = scatter(course, d, ground, clear)
        for (let i = 0; i < data.length; i += stride) {
          const gap = outside(local({ x: data[i], z: data[i + 2] }))
          if (gap < -0.35) middle++
          else if (gap < 1.2) rim++
        }
      }
      clear.dispose()
      return { middle, rim }
    }
    const before = count([]),
      after = count(havelSites(course, ground).verges)
    console.info(mode, 'grass', before, after, vergeExclusions.length)
    expect(before.middle).toBeGreaterThan(300)
    expect(after.middle).toBe(0)
    // Leave a natural seam instead of a wide bare margin.
    expect(after.rim).toBeGreaterThan(40)
  })

  it.skipIf(missing)('shows the mouth and the staircase from the unmodified ride camera', () => {
    // Projected area at 1920 × 1080, clipped to whole triangles in the frame
    // and tested against the hill in between.
    const camera = new PerspectiveCamera(50, 16 / 9, 0.12, 4250)
    const area = (
      mesh: Mesh,
      at: number,
      view: 'chase' | 'wide' | 'cockpit',
      keep: (v: Pair) => boolean,
    ) => {
      const shot = rideCamera(course, at, view)
      camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z)
      camera.fov = shot.fov
      camera.updateProjectionMatrix()
      camera.lookAt(shot.target.x, shot.target.y, shot.target.z)
      camera.updateMatrixWorld()
      const v = world[mesh.name],
        index = mesh.geometry.index!.array
      const mid = new Vector3(),
        ray = new Vector3()
      let sum = 0
      for (let i = 0; i < index.length; i += 3) {
        const t = [v[index[i]], v[index[i + 1]], v[index[i + 2]]]
        mid.copy(t[0]).add(t[1]).add(t[2]).divideScalar(3)
        if (!keep(local(mid))) continue
        const q = t.map((p) => p.clone().project(camera))
        if (q.some((p) => p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1)) continue
        const n = Math.ceil(camera.position.distanceTo(mid) / 0.8)
        let open = true
        for (let k = 1; open && k < n - 1; k++) {
          ray.copy(camera.position).lerp(mid, k / n)
          open = ground(ray.x, ray.z) < ray.y
        }
        if (open)
          sum +=
            0.5 *
            Math.abs((q[1].x - q[0].x) * (q[2].y - q[0].y) - (q[2].x - q[0].x) * (q[1].y - q[0].y)) *
            960 *
            540
      }
      return Math.round(sum)
    }
    const stone = stage.root.getObjectByName('Karlsberg · Werkstein') as Mesh
    const result: Record<string, number> = {}
    for (const view of ['chase', 'wide', 'cockpit'] as const) {
      for (const at of [11240, 11280, 11304, 11316])
        result[`${view} mouth ${at}`] = area(paving, at, view, () => true)
      for (const at of [11150, 11200, 11236])
        result[`${view} stairs ${at}`] = area(
          stone,
          at,
          view,
          ([u, v]) => v > 14.5 && v < 20 && Math.abs(u) < 9,
        )
    }
    console.info(mode, 'pixels', result)
    if (mode === 'dgm') {
      expect(result['chase mouth 11304']).toBeGreaterThan(12000)
      expect(result['chase stairs 11236']).toBeGreaterThan(600)
    }
  })
})
