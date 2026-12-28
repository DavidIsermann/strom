import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  type BufferGeometry,
  type Material,
  Mesh,
  Raycaster,
  ShaderLib,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { describe, expect, it } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { passages } from '../../tools/clearance/passages'
import { harbour, site } from '../marina/layout'
import { banks, walkWidth } from '../parlamentsufer/profile'
import { groundSampler } from '../terrain/field'
import { north, rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { offset } from '../world/path'
import { approach, bank, forecourt } from './entrance'
import { createHandelshafen, ranges } from './index'
import { coat } from './shape'
import { stations, east, entrance, living, verge, west, type Ground } from './survey'

const meshes = (stage: { root: { children: unknown[] } }) =>
  stage.root.children as Mesh<BufferGeometry>[]

/** Harbour and banks as plain steps, for tests without the surveyed terrain. */
const sketch: Ground = (x, z) => {
  const between = (axis: typeof entrance.axis, from: number, to: number) => {
    const s = (x - axis.from[0]) * axis.dx + (z - axis.from[1]) * axis.dz
    return s > from && s < to
  }
  if (x < -1085) return between(living.axis, 6, 136) ? -2 : 8.3
  return between(entrance.axis, 16, 88) ? -2 : x < -930 ? 4.6 : 8.2
}

/** The paved link between path and ramp: flush at both ends, and banked up on all open sides. */
function checkLanding(course: Circuit, ground: Ground, solid: Mesh) {
  const { before, behind, near, far } = forecourt
  const [first] = approach(course)
  const { distance } = course.project(first)
  const [from, to] = [distance - before, distance + behind]
  const ray = new Raycaster()
  /** Height of the bridge mesh above or below the ridden line, seen from above. */
  const surface = (s: number, right: number) => {
    const p = course.at(s, 4.4)
    const q = offset(p, right)
    ray.set(new Vector3(q.x, p.y + 0.3, q.z), new Vector3(0, -1, 0))
    const [hit] = ray.intersectObject(solid)
    return { up: hit ? hit.point.y - p.y : -Infinity, land: ground(q.x, q.z) - p.y }
  }
  for (let s = from + 0.02; s < distance - 0.1; s += 0.2) {
    // The granite beside the path ends at 2.35 m, 35 mm below the ridden line.
    const joint = surface(s, near - 0.03).up
    expect(joint, `below the edge at ${s}`).toBeLessThan(-0.035)
    expect(joint, `no gap at ${s}`).toBeGreaterThan(-0.06)
    let last = surface(s, near + 0.01).up
    expect(Math.abs(last + 0.035), `flush at ${s}`).toBeLessThan(0.01)
    for (let right = near + 0.1; right < far; right += 0.1) {
      const { up, land } = surface(s, right)
      expect(Math.abs(up - last), `step at ${s}, ${right}`).toBeLessThan(0.01)
      expect(up, `covers the ground at ${s}, ${right}`).toBeGreaterThan(land)
      last = up
    }
  }
  const foot = course.at(distance, 4.4).y + surface(distance - 0.1, 6.45).up
  expect(Math.abs(foot - first.y)).toBeLessThan(0.015)

  // Walking outwards, the bank never breaks off before it has reached the ground.
  const step = 0.1
  const out = (s: number, right: number, ds: number, dr: number) => {
    let last = surface(s, right).up
    for (let i = 1; i < 100; i++) {
      const { up, land } = surface(s + ds * i * step, right + dr * i * step)
      expect(last - up, `edge at ${s + ds * i * step}, ${right + dr * i * step}`).toBeLessThan(
        step / bank.hidden + 0.03,
      )
      if (up < land) return
      last = up
    }
    throw new Error(`The bank floats at ${s}, ${right}`)
  }
  for (let right = near + 0.05; right < far; right += 0.25) out(from + 0.02, right, -1, 0)
  for (let s = from + 0.05; s < to; s += 0.25) out(s, far - 0.02, 0, 1)
}

/** Towards the sun by day, as in world/sky.ts. */
const sun = new Vector3(-0.91, 0.607, 0.43).normalize()

/** The grass around the link reads as part of the lawn: lit, without creases, off the walk. */
function checkGrass(course: Circuit, ground: Ground, solid: Mesh<BufferGeometry>) {
  const { position, normal, color, uv, coat: kind } = solid.geometry.attributes
  const start = course.project(approach(course)[0]).distance - forecourt.before
  const river = banks(course, ground)
  const seen = new Map<string, Vector3>()
  let count = 0
  for (let i = 0; i < position.count; i++) {
    if (kind.getX(i) !== coat.lawn) continue
    count++
    const p = new Vector3().fromBufferAttribute(position, i)
    const n = new Vector3().fromBufferAttribute(normal, i)
    const { distance } = course.project(p)
    const q = course.at(distance, 4.4)
    const right = (p.z - q.z) * q.dx - (p.x - q.x) * q.dz
    // Facing back along the route it still gets half the sun of level ground.
    expect(n.dot(sun), `sun at ${distance}, ${right}`).toBeGreaterThan(sun.y / 2)
    // One normal per place, so no edge between the sides or at the corners.
    const place = p
      .toArray()
      .map((v) => v.toFixed(3))
      .join()
    expect(n.dot(seen.get(place) ?? n), `crease at ${distance}, ${right}`).toBeGreaterThan(0.999)
    seen.set(place, n)
    // The pattern runs through in plan. Tints stay between dry grass and bare soil.
    const k = [uv.getX(i) - p.x, uv.getY(i) - p.z]
    expect(Math.hypot(k[0] + approach(course)[0].x, k[1] + approach(course)[0].z)).toBeLessThan(0.01)
    for (const c of [color.getX(i), color.getY(i), color.getZ(i)]) {
      expect(c).toBeGreaterThan(0.6)
      expect(c).toBeLessThan(1.6)
    }
    if (distance < start - 0.5 && right < 4.6) expect(color.getX(i)).toBeGreaterThan(color.getY(i) * 1.5)
    // The clinker walk of the Parlamentsufer stays clear.
    const walk = river.find((b) => Math.abs(b.p.distance - distance) <= 1)
    if (walk && right > walk.edge - walkWidth) expect(p.y).toBeLessThan(walk.level - 0.14)
  }
  expect(count).toBeGreaterThan(100)
  expect(count).toBeLessThan(260)
}

function check(course: Circuit, ground: Ground) {
  const stage = createHandelshafen(course, ground)
  try {
    expect(meshes(stage)).toHaveLength(2)
    const { scan, body, camera } = inspection(course)
    scan(stage.root)
    expect(body).toEqual([])
    expect(camera).toEqual([])
    // Walkers beside the path keep their strip up to 4.6 m, over the full height.
    const strip = passages(course, { left: 4.6, right: 4.6, floor: 0.03, height: 14 })
    expect(strip(stage.root)).toEqual([])

    checkLanding(course, ground, meshes(stage)[0])
    checkGrass(course, ground, meshes(stage)[0])

    // Piers and walls end in the ground, and nothing floats in the harbour.
    const [solid] = meshes(stage)
    const { position } = solid.geometry.attributes
    let low = Infinity
    for (let i = 0; i < position.count; i++) low = Math.min(low, position.getY(i))
    expect(low).toBeGreaterThan(-4)
    for (const list of [approach(course), stations(west)])
      for (const p of list) expect(p.y, `${p.c}`).toBeGreaterThan(ground(p.x, p.z) - 0.3)

    // Boats and pontoons stay well away from both bridges.
    let nearest = Infinity
    const afloat = harbour().flatMap((g) => [...g.boats, ...g.floats].map((b) => site(b.u, b.v)))
    for (const b of afloat)
      for (let i = 0; i < position.count; i++)
        nearest = Math.min(nearest, Math.hypot(position.getX(i) - b.x, position.getZ(i) - b.z))
    expect(nearest).toBeGreaterThan(25)
  } finally {
    stage.dispose()
  }
}

for (const id of ['city', 'north'] as const)
  describe(id, () => {
    const course = circuits[id]
    const grid = id === 'city' ? rhine : north
    const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', grid.file)

    it('leaves path, cameras, walkers and boats alone', () => check(course, sketch), 30000)
    it.skipIf(!existsSync(file))(
      'does so on DGM1',
      () => {
        const bytes = gunzipSync(readFileSync(file))
        const field = heightPlanes(grid.vertices, () => grid.stride)
        field.write(bytes.subarray(4, 4 + grid.vertices * 2))
        check(course, groundSampler(field.heights, grid))
      },
      30000,
    )
    it('builds nothing over the meadow of the simplified terrain', () => {
      const stage = createHandelshafen(course, relief(course).ground)
      expect(stage.root.children).toHaveLength(0)
      stage.update(0, 0, 0)
      stage.dispose()
    })
  })

it('stays empty on the other courses', () => {
  for (const id of ['long', 'havel'] as const)
    expect(createHandelshafen(circuits[id], sketch).root.children).toHaveLength(0)
})

describe('survey', () => {
  it('has the measured deck, crown and span', () => {
    // Median heights of the laser points on the deck.
    for (const [s, y] of [
      [6, 15.82],
      [18, 16.05],
      [34, 16.24],
      [52, 16.32],
      [70, 16.26],
      [86, 16.09],
      [98, 15.86],
    ])
      expect(Math.abs(entrance.deck(s) - y), `${s}`).toBeLessThan(0.06)
    expect(entrance.foot[1] - entrance.foot[0]).toBeCloseTo(96, 0)
    const { crown, tube } = entrance
    // Highest points of the scan lie at 36.8 m, on top of the crown.
    expect(crown.y + tube).toBeCloseTo(36.8, 1)
    // Ramps of eight per cent with landings.
    for (const ramp of [east, west])
      ramp.profile.slice(1).forEach(([c, y], i) => {
        const [c0, y0] = ramp.profile[i]
        expect(Math.abs(y - y0) / (c - c0)).toBeLessThan(0.081)
      })
  })

  it('moves only the foot of the ramp off the simplified path', () => {
    const course = circuits.city
    const real = stations(east)
    const built = approach(course)
    built.forEach((p, i) => {
      const shift = Math.hypot(p.x - real[i].x, p.z - real[i].z)
      if (p.c > 54) expect(shift, `${p.c}`).toBe(0)
      expect(shift).toBeLessThan(7)
      expect(course.project(p).separation).toBeGreaterThan(verge - 0.05)
      if (!i) return
      // No kinks where it returns to its place.
      const q = built[i - 1]
      expect(p.rx * q.rx + p.rz * q.rz, `${p.c}`).toBeGreaterThan(0.985)
    })
  })
})

describe('model', () => {
  const stage = createHandelshafen(circuits.city, sketch)
  const [solid, lace] = meshes(stage)

  it('faces outwards everywhere and carries unit normals', () => {
    const { position, normal, uv, color } = solid.geometry.attributes
    for (const a of [position, normal, uv, color]) expect(a.array.every(Number.isFinite)).toBe(true)
    for (const a of Object.values(lace.geometry.attributes))
      expect(a.array.every(Number.isFinite)).toBe(true)
    const index = solid.geometry.index!
    const [a, b, c, n, m] = Array.from({ length: 5 }, () => new Vector3())
    let bad = 0
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i))
      b.fromBufferAttribute(position, index.getX(i + 1)).sub(a)
      c.fromBufferAttribute(position, index.getX(i + 2)).sub(a)
      n.crossVectors(b, c)
      if (n.length() < 1e-9) bad++
      n.normalize()
      for (let k = 0; k < 3; k++) {
        m.fromBufferAttribute(normal, index.getX(i + k))
        // Six flat sides share smooth normals on the thinnest tubes.
        if (Math.abs(m.length() - 1) > 1e-4 || m.dot(n) < 0.85) bad++
      }
    }
    expect(bad).toBe(0)
  })

  it('keeps the grass matt in the shader of the bridges', () => {
    const shader = {
      ...ShaderLib.standard,
      uniforms: {},
    } as unknown as WebGLProgramParametersWithUniforms
    ;(solid.material as Material).onBeforeCompile(shader, null as never)
    const { fragmentShader } = shader
    const lights = fragmentShader.indexOf('#include <lights_physical_fragment>')
    expect(fragmentShader.indexOf('int kind =')).toBeGreaterThan(0)
    expect(lights).toBeGreaterThan(fragmentShader.indexOf('int kind ='))
    expect(fragmentShader.indexOf('material.specularF90 = 0.')).toBeGreaterThan(lights)
    // The grass takes no more texture lookups than steel or concrete.
    expect(fragmentShader.match(/texture2D\(harbourNoise/g)).toHaveLength(3)
  })

  it('stays within two draw calls and drops them with distance', () => {
    const triangles = [solid, lace].map((mesh) => mesh.geometry.index!.count / 3)
    expect(triangles[0]).toBeLessThan(7500)
    expect(triangles[1]).toBeLessThan(600)
    const state = (d: number) => {
      stage.update(-793 + d, 1330, 0)
      return [solid.visible, lace.visible, solid.castShadow]
    }
    expect(state(10)).toEqual([true, true, true])
    expect(state(ranges.shadow + 1)).toEqual([true, true, false])
    expect(state(ranges.lace + 1)).toEqual([true, false, false])
    expect(state(ranges.solid + 1)).toEqual([false, false, false])
    expect(lace.castShadow).toBe(false)
  })

  it('releases its geometry, materials and texture once', () => {
    const own = createHandelshafen(circuits.city, sketch)
    let count = 0
    for (const mesh of meshes(own)) {
      mesh.geometry.addEventListener('dispose', () => count++)
      ;(mesh.material as { addEventListener(type: 'dispose', f: () => void): void }).addEventListener(
        'dispose',
        () => count++,
      )
    }
    own.setDusk?.(true)
    own.dispose()
    own.dispose()
    expect(count).toBe(4)
    expect(own.root.children).toHaveLength(0)
  })
})
