import * as T from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { circuits } from '../../src/world/course'
import { haze, kinds, lamplight, lightField, shoulder } from '../../src/world/lamplight'
import { horizontal, offset, type XYZ } from '../../src/world/path'
import { rideCamera } from '../../src/world/rideCamera'
import { lampsOf } from './load'
import { budget, place, pool, visited, type Lamp } from './model'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// One metre is about five frames at riding speed.
const travel = 1
const between = (a: XYZ, b: XYZ) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
/** Paving below a lens. The reported pools lie beside the course, on the
 * upper promenade and along the edge of the quay. */
const foot = ({ x, y, z, kind }: Lamp): XYZ => ({ x, y: y - [4.2, 7, 2.4][kind], z })
/** Light under all lamps along the reported stretch, north from Burgplatz. */
const reported = { from: 600, to: 680, places: [640, 740] }

/** Read the colour on the clothes from the uniforms of the running module. */
function rider(street: Lamp[], pendants: Lamp[], high: Lamp[]) {
  const bike = new T.Group()
  const cloth = new T.MeshLambertMaterial()
  bike.add(new T.Mesh(new T.BufferGeometry(), cloth))
  const root = new T.Group()
  // Restore the rows of five from which the module keeps the first shade.
  const shades = pendants.flatMap((p) => [p, p, p, p, p])
  const lights = lamplight([{ root, lamps: street, pendants: shades, lampPositions: high }], bike)
  const program = { fragmentShader: '', uniforms: {} as Record<string, T.IUniform> }
  cloth.onBeforeCompile(program as never, {} as T.WebGLRenderer)
  lights.setDusk(true)
  return { lights, colour: program.uniforms.lampRider.value as T.Vector3 }
}

describe.each(Object.values(circuits))('$title', (course) => {
  it('keeps every pool in place on the whole lap', async () => {
    const { street, pendants, high } = await lampsOf(course)
    const lamps = [...street, ...pendants, ...high]
    const field = lightField(street, pendants, high)
    const { lights, colour } = rider(street, pendants, high)
    const road = course.distances.map((d) => place(field, course.position(d))).filter((q) => q.slope > 0)
    const places = [...road, ...lamps.map((l) => place(field, foot(l)))]
    const peak = { before: 0, after: 0, at: 0 }
    const jump = { before: 0, at: 0, ahead: 0, near: 0, far: 0 }
    const visits = { most: 0, mean: 0 }
    let error = 0,
      excess = 0
    const spots = Math.ceil(course.length / travel)
    let around: Lamp[] = [],
      visible: { q: (typeof places)[number]; before: number; after: number; range: number }[] = []
    let previous: XYZ | undefined
    for (let i = 0; i <= spots; i++) {
      const s = i * travel
      const p = course.at(s, 3.8)
      const { eye } = rideCamera(course, s, 'chase', false, p)
      const old = budget(around, offset(p, 0, 0, 4))
      if (previous && visible.length) {
        const moved = between(eye, previous)
        // The same places, seen from two successive positions.
        for (const v of visible) {
          const range = between(v.q.p, eye)
          const after = v.q.spill(range)
          const before = old(v.q.p)
          const change = Math.abs(after - v.after)
          const leap = Math.abs(before - v.before) / travel
          if (leap > jump.before) Object.assign(jump, { before: leap, at: s, ahead: Math.round(range) })
          if (Math.max(range, v.range) < haze.pendant[0]) jump.near = Math.max(jump.near, change)
          jump.far = Math.max(jump.far, change / travel)
          excess = Math.max(excess, change - moved * v.q.slope)
          Object.assign(v, { before, after, range })
        }
      }
      previous = eye
      if (i % 40 === 0) {
        // Everything within reach of the next forty metres.
        around = lamps.filter((l) => horizontal(l, p) < 140)
        const now = budget(around, offset(p, 0, 0, 4))
        visible = places
          .filter((q) => horizontal(q.p, p) < 140)
          .map((q) => {
            const range = between(q.p, eye)
            return { q, range, before: now(q.p), after: q.spill(range) }
          })
      }
      if (!around.length) continue
      // The grid must agree with the plain sum over all lamps, at the
      // wheels and on the clothes.
      const here = place(field, p).spill(0)
      error = Math.max(error, Math.abs(here - shoulder(around.reduce((sum, l) => sum + pool(l, p), 0))))
      lights.update(p, 0, 720)
      const kit = around.reduce((sum, l) => {
        const up = l.y - p.y
        const light = Math.max(0, 1 - (l.kind === kinds.high ? 0.0032 : 0.009) * horizontal(l, p) ** 2)
        const top = l.kind === kinds.high ? 13 : 9
        const ramp = (n: number) => Math.min(1, Math.max(0, n))
        return sum + light * light * ramp((up - 1) * 0.52) * ramp((top - up) * 0.35)
      }, 0)
      error = Math.max(error, Math.abs(colour.x - 0.072 - 0.54 * shoulder(kit)))
      peak.before = Math.max(peak.before, budget(around, offset(p, 0, 0, 4))(p))
      if (here > peak.after) Object.assign(peak, { after: here, at: s })
      const count = visited(field, p.x, p.z).length
      visits.most = Math.max(visits.most, count)
      visits.mean += count / (spots + 1)
    }
    console.info(
      course.id,
      lamps.length,
      JSON.stringify({ grid: field.grid, visits, error, peak, jump, excess }),
    )
    lights.dispose()
    field.dispose()
    expect(lamps.length).toBeGreaterThan(100)
    expect(visits.most).toBeLessThanOrEqual(12)
    expect(error).toBeLessThan(1e-3)
    // The former budget has to fail here, otherwise the ride proves nothing.
    expect(jump.before).toBeGreaterThan(0.2)
    // Nothing changes near the rider. Further out only the haze does.
    expect(jump.near).toBe(0)
    expect(excess).toBeLessThan(1e-6)
    expect(peak.after).toBeLessThan(peak.before + 0.01)
    if (course.downtownRhine) {
      const [from, to] = reported.places
      const near = lamps
        .map((l) => ({ l, at: course.project(l) }))
        .filter(({ at }) => at.distance > from && at.distance < to && at.separation < 25)
        .sort((a, b) => a.at.distance - b.at.distance)
      expect(near.length).toBeGreaterThan(5)
      let dark = 0
      for (const { l, at } of near) {
        const q = place(field, foot(l))
        const before: number[] = [],
          after: number[] = []
        for (let s = reported.from; s <= reported.to; s += 20) {
          const p = course.at(s, 3.8)
          const { eye } = rideCamera(course, s, 'chase', false, p)
          before.push(+budget(lamps, offset(p, 0, 0, 4))(q.p).toFixed(2))
          after.push(+q.spill(between(q.p, eye)).toFixed(2))
        }
        if (at.distance > 690 && before[0] === 0 && before[2] === 0) dark++
        // Lit from the start and never dimmer on the approach.
        expect(after[0]).toBeGreaterThan(0.25)
        after.slice(1).forEach((v, i) => expect(v).toBeGreaterThanOrEqual(after[i]))
        console.info(course.id, Math.round(at.distance), 'm', JSON.stringify({ before, after }))
      }
      expect(dark).toBeGreaterThan(0)
    }
  }, 120000)
})
