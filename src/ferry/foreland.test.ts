import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { columns, decodeStrip, groundSampler, rows, strips } from '../fernrelief/field'
import { samples } from '../landwege/surfaces'
import * as course from '../long-course'
import { readSites } from '../nordgruen/plan'
import sites from '../nordgruen/sites.csv?raw'
import { rhineCircuits } from '../world/course'
import { relief } from '../world/fallback/relief'
import { Path } from '../world/path'
import { reach, terminals, type Ground } from './crossing'
import {
  createForeland,
  footing,
  furnish,
  mouths,
  neighbourhood,
  toLocal,
  tracks,
  trackPaint,
} from './foreland'
import { Builder } from '../riverlife/geometry'
import { createFerry } from './index'
import { approach } from './shore'

const lap = neighbourhood(course.route)!
const landing = terminals(course)[1]
const strip = (i: number) => join(process.env.STROM_ASSETS ?? 'public', 'fernrelief', i + '.bin')
const surveyed = Array.from({ length: strips }, (_, i) => i).every((i) => existsSync(strip(i)))

type Relief = { ground: Ground; mesh?: Mesh }
function offline(): Relief {
  const { positions, indices, ground } = relief(rhineCircuits.long)
  // Only the triangles beside the landing; the lap has several hundred thousand.
  const local: number[] = []
  for (let i = 0; i < indices.length; i += 3) {
    const x = positions[3 * indices[i]],
      z = positions[3 * indices[i] + 2]
    if (x > -2960 && x < -2690 && z > -7600 && z < -7280) local.push(...indices.subarray(i, i + 3))
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setIndex(local)
  return { ground, mesh: new Mesh(geometry, new MeshBasicMaterial()) }
}
function dgm(): Relief {
  const tiles = Array.from({ length: strips }, (_, i) =>
    decodeStrip(gunzipSync(readFileSync(strip(i))), i),
  ).flat()
  return { ground: groundSampler({ tiles, width: columns, depth: rows }) }
}

describe.each([
  ['Basisgelände', offline, true],
  ['DGM1', dgm, surveyed],
] as const)('Vorland am Fährerweg · %s', (_, load, available) => {
  if (!available) return it.skip('Höhenmodell fehlt', () => {})
  let ground: Ground, floor: Mesh | undefined
  let ferry: ReturnType<typeof createFerry>
  let paths: Mesh, plants: Mesh, slip: Mesh, root: Object3D
  beforeAll(() => {
    ;({ ground, mesh: floor } = load())
    ferry = createFerry(course, ground)
    ferry.update(-2786, -7490, 200)
    ferry.root.updateMatrixWorld(true)
    root = ferry.root.getObjectByName('Fährerweg · Vorland')!
    paths = root.getObjectByName('Trampelpfade und Herbert-Eulenberg-Weg') as Mesh
    plants = root.getObjectByName('Ufersaum') as Mesh
    slip = ferry.root.getObjectByName('Fährerweg')!.getObjectByName('Zufahrt') as Mesh
  }, 60000)
  afterAll(() => ferry.dispose())

  const points = (mesh: Mesh) => {
    const position = mesh.geometry.attributes.position
    return Array.from({ length: position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
    )
  }

  it('lays every track just above the ground, facing up, dry and off the lap', () => {
    const normals = paths.geometry.attributes.normal
    const base = footing(lap, approach(landing, ground), ground)
    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    const above: number[] = [],
      wedge: number[] = [],
      mesh: number[] = [],
      up: number[] = [],
      gap: number[] = [],
      dry: number[] = []
    points(paths).forEach((q, i) => {
      const soil = ground(q.x, q.z)
      dry.push(soil)
      const side = base.separation(q.x, q.z)
      gap.push(side)
      // The two rim columns dive into the ground on purpose.
      if (i % 7 === 0 || i % 7 === 6) return
      up.push(normals.getY(i))
      const { off } = base.across(q.x, q.z)
      if (side < 3.5) return
      ;(off > 7.4 ? above : wedge).push(q.y - (off > 7.4 ? base.fill(q.x, q.z) : soil))
      if (!floor || off <= 7.4 || i % 3) return
      down.ray.origin.set(q.x, 30, q.z)
      mesh.push(q.y - down.intersectObject(floor)[0].point.y)
    })
    expect(above.length).toBeGreaterThan(2000)
    expect(Math.min(...above)).toBeGreaterThan(0.03)
    expect(Math.max(...above)).toBeLessThan(0.09)
    expect(Math.min(...wedge)).toBeGreaterThan(0.03)
    expect(Math.max(...wedge)).toBeLessThan(1.1)
    if (floor) {
      expect(Math.min(...mesh)).toBeGreaterThan(0.02)
      expect(Math.max(...mesh)).toBeLessThan(0.12)
    }
    // The steepest corners average with the flank of a kerb wedge.
    expect(Math.min(...up)).toBeGreaterThan(0.35)
    expect(Math.min(...gap)).toBeGreaterThan(1.57)
    expect(Math.min(...dry)).toBeGreaterThan(0.3)
  })

  it('joins the lap and the ferry road without a step or gap', () => {
    const road = approach(landing, ground)
    const base = footing(lap, road, ground)
    // Skip the two rims, which may drop to the soil beside a raised mouth.
    const all = points(paths).filter((_, i) => i % 7 > 0 && i % 7 < 6)
    for (const { line } of [tracks.link, tracks.north, tracks.meadow]) {
      const mouth = all
        .filter((q) => Math.hypot(q.x - line[0][0], q.z - line[0][1]) < 3)
        .map((q) => ({ q, gap: base.separation(q.x, q.z) }))
        .sort((a, b) => a.gap - b.gap)
      expect(mouth[0].gap).toBeLessThan(1.6)
      const { distance } = lap.project(mouth[0].q)
      expect(Math.abs(mouth[0].q.y - lap.position(distance).y)).toBeLessThan(0.02)
    }
    const nearest = Math.min(...all.map((q) => base.across(q.x, q.z).off))
    expect(nearest).toBeGreaterThan(3.5)
    expect(nearest).toBeLessThan(3.77)
    for (const q of all) {
      const { off, y } = base.across(q.x, q.z)
      if (off < 3.72) expect(Math.abs(q.y - y)).toBeLessThan(0.05)
    }
  })

  it('climbs to the kerb on a grassy fill, evenly and without a break', () => {
    const base = footing(lap, approach(landing, ground), ground)
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    const top = (mesh: Mesh, q: { x: number; z: number }) => {
      ray.ray.origin.set(q.x, 30, q.z)
      return ray.intersectObject(mesh).at(-1)?.point.y ?? NaN
    }
    for (const { line } of [tracks.shore, tracks.bank]) {
      const curve = new CatmullRomCurve3(
        line.map(([x, z]) => new Vector3(x, 0, z)),
        false,
        'centripetal',
      )
      const n = Math.round(curve.getLength() / 0.5)
      const climb = curve
        .getSpacedPoints(n)
        .slice(-40)
        .filter((q) => base.across(q.x, q.z).off > 4.85)
      const y = climb.map((q) => top(paths, q))
      const grade = y.slice(1).map((h, i) => (h - y[i]) / 0.5)
      expect(Math.max(...grade)).toBeLessThan(0.52)
      // Formerly 28 % turned into 70 % from one metre to the next.
      for (let i = 1; i < grade.length; i++) expect(Math.abs(grade[i] - grade[i - 1])).toBeLessThan(0.17)
      let carried = 0
      climb.forEach((q, i) => {
        if (base.fill(q.x, q.z) - ground(q.x, q.z) < 0.2) return
        carried++
        const gap = y[i] - top(plants, q)
        expect(gap).toBeGreaterThan(0.02)
        expect(gap).toBeLessThan(0.08)
      })
      expect(carried).toBeGreaterThan(1)
      // The kerb of kaiserswerth stays visible as an unbroken line.
      const end = climb.at(-1)!
      const kerb = base.height(end.x, end.z, 0, true)
      expect(kerb - y.at(-1)!).toBeGreaterThan(0.04)
      expect(kerb - y.at(-1)!).toBeLessThan(0.2)
    }
  })

  it('sets stones, scrub and grass on the ground and leaves walkers, road and lap free', () => {
    const road = approach(landing, ground)
    const base = footing(lap, road, ground)
    const bench = lap.at(lap.project({ x: -2792.2, z: -7467.2 }).distance)
    const all = points(plants)
    const least = (f: (q: Vector3) => number) => all.reduce((n, q) => Math.min(n, f(q)), Infinity)
    expect(least((q) => q.y - ground(q.x, q.z))).toBeGreaterThan(-0.75)
    expect(least((q) => ground(q.x, q.z) - q.y)).toBeGreaterThan(-1.75)
    expect(least((q) => base.separation(q.x, q.z))).toBeGreaterThan(5.4)
    expect(least((q) => Math.hypot(q.x - bench.x, q.z - bench.z))).toBeGreaterThan(5.4)
    expect(
      least((q) => {
        return Math.abs(base.across(q.x, q.z).off)
      }),
    ).toBeGreaterThan(4.6)
    for (const mesh of [plants, slip, paths]) {
      expect(
        passages(new Path(course.route.slice(6900, 7300), false), {
          left: 1.5,
          right: 1.5,
          floor: 0.09,
          height: 2.4,
        })(mesh),
      ).toEqual([])
    }
  })

  it('keeps the ferry in full view from the lap', () => {
    const [, east] = terminals(course)
    const boat = new Vector3(east.x - reach * east.dx, 0, east.z - reach * east.dz)
    const ray = new Raycaster()
    const eye = new Vector3(),
      target = new Vector3()
    const blocked: string[] = []
    let clear = 0
    // The base model has its own rise in front of the slip. Judge only
    // lines of sight which the bare terrain leaves open.
    const open = () => {
      const q = new Vector3()
      for (let t = 0.02; t < 0.99; t += 0.01)
        if (ground(q.lerpVectors(eye, target, t).x, q.z) > q.y - 0.12) return false
      return true
    }
    for (let d = 0; d <= lap.length; d += 7) {
      const p = lap.position(d)
      if (p.z > -7440) continue
      eye.set(p.x, p.y + 1.38, p.z)
      for (let along = -15; along <= 15; along += 5) {
        for (const h of [0.5, 2, 5]) {
          target.set(boat.x + along * east.dx, h, boat.z + along * east.dz)
          ray.set(eye, target.clone().sub(eye).normalize())
          ray.far = eye.distanceTo(target)
          if (!open()) continue
          clear++
          if (ray.intersectObjects([plants, paths]).length) blocked.push([d, along, h].join(' '))
        }
      }
    }
    if (!floor) expect(clear).toBeGreaterThan(300)
    expect(blocked).toEqual([])
  })

  it('stays small, and disappears with distance', () => {
    const size = (m: Mesh) => (m.geometry.index ?? m.geometry.attributes.position).count / 3
    expect(size(paths)).toBeLessThan(6500)
    // Dry tips stay close to the surveyed turf, about 0.18 in linear light.
    const { color, rise } = plants.geometry.attributes
    for (let i = 0; i < rise.count; i++) if (rise.getX(i)) expect(color.getY(i)).toBeLessThan(0.3)
    expect(size(plants)).toBeLessThan(16000)
    expect(size(slip)).toBeLessThan(9000)
    ferry.update(-3025, -7550, 116)
    expect(root.visible).toBe(false)
    ferry.update(-2786, -7490, 200)
    expect(root.visible).toBe(true)
  })
})

it('clears only grass at the three mouths, never a surveyed tree', () => {
  for (const m of mouths) {
    expect(lap.project(m).separation).toBeGreaterThan(3.1)
    for (const tree of readSites(sites))
      expect(Math.hypot(tree.x - m.x, tree.z - m.z)).toBeGreaterThan(m.radius + 3)
  }
  for (const tree of readSites(sites))
    for (const { line, half } of Object.values(tracks)) {
      const path = new Path(
        line.map(([x, z]) => ({ x, y: 0, z })),
        false,
      )
      expect(path.project(tree).separation).toBeGreaterThan(half[0] + 0.6)
    }
})

it('faces every new solid outwards and adds the mapped post and signpost', () => {
  const road = approach(landing, () => 3)
  const b = new Builder(2)
  furnish(b, road, lap, () => 3)
  const geometry = b.finish()
  const { position, normal } = geometry.attributes
  const at = (x: number, z: number) => {
    const [u, w] = toLocal(landing, x, z)
    let top = 0
    for (let i = 0; i < position.count; i++)
      if (Math.hypot(position.getX(i) - u, position.getZ(i) - w) < 0.12)
        top = Math.max(top, position.getY(i))
    return top - 3
  }
  expect(at(-2837.9, -7340.5)).toBeCloseTo(0.92, 1)
  expect(at(-2844.3, -7322.6)).toBeCloseTo(3.2, 1)
  // Each block is five quads; its upper one is wound upwards.
  let tops = 0
  for (let i = 0; i < position.count; i++) if (normal.getY(i) > 0.6) tops++
  expect(tops).toBeGreaterThan(700)
  geometry.dispose()
})

it('extends the shared track shader and maps the landing frame without mirroring', () => {
  const map = samples(),
    paint = trackPaint(map)
  const shader = {
    uniforms: {},
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <map_fragment>\n#include <normal_fragment_maps>',
  } as WebGLProgramParametersWithUniforms
  paint.onBeforeCompile(shader, {} as WebGLRenderer)
  expect(shader.vertexShader).toContain('.002*loft*')
  expect(shader.fragmentShader).toContain('smoothstep(125.,185.,metres)')
  const [u, w] = toLocal(landing, landing.x + landing.dx, landing.z + landing.dz)
  expect(u).toBeCloseTo(0)
  expect(w).toBeCloseTo(1)
  paint.dispose()
  map.dispose()
})

it('releases its buffers once and does nothing on another lap', () => {
  expect(neighbourhood([{ x: 0, y: 0, z: 0 }])).toBeUndefined()
  const stage = createForeland(
    lap,
    approach(landing, () => 3),
    () => 3,
  )
  let count = 0
  for (const mesh of stage.root.children as Mesh[])
    mesh.geometry.addEventListener('dispose', () => count++)
  stage.dispose()
  expect(count).toBe(2)
})
