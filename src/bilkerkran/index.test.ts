import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import {
  type DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderLib,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { passages } from '../../tools/clearance/passages'
import { benches } from '../parlamentsufer/details'
import { banks, walkWidth, type Ground } from '../parlamentsufer/profile'
import { groundSampler } from '../terrain/field'
import { north, rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { offset } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { createSky } from '../world/sky'
import { createBilkerKran, ranges } from './index'
import { arrival, craneMaterial } from './material'
import { fittings, size, structure } from './model'
import { lateral, locate, plinth, surveyed } from './site'

vi.mock('../world/skyPanorama', () => ({ loadPanorama: () => {} }))

const meshes = (root: { children: unknown[] }) => root.children as Mesh[]

/** Every vertex as station, offset to the rider's right and height above the path. */
function placed(course: Circuit, root: Group | Mesh['parent']) {
  const at = locateOn(course)
  const p = course.at(at, 4.4)
  const points: { along: number; right: number; y: number }[] = []
  const q = new Vector3()
  for (const mesh of meshes(root!)) {
    const position = mesh.geometry.attributes.position
    for (let i = 0; i < position.count; i++) {
      q.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix)
      const dx = q.x - p.x,
        dz = q.z - p.z
      points.push({ along: dx * p.dx + dz * p.dz, right: dz * p.dx - dx * p.dz, y: q.y })
    }
  }
  return points
}
const locateOn = (course: Circuit) => course.project(surveyed).distance

function check(course: Circuit, ground: Ground, mapped: boolean) {
  const site = locate(course, ground)!
  expect(site.at).toBeCloseTo(1302.8, 0)
  // The real centre lies on the simulated path, so the crane cannot stay there.
  expect(course.project(surveyed).separation).toBeLessThan(1.6)
  const list = banks(course, ground)
  const stage = createBilkerKran(course, ground)
  try {
    const { scan, body, camera } = inspection(course)
    scan(stage.root)
    expect(body).toEqual([])
    expect(camera).toEqual([])
    // Room for people walking beside the path, over the full height.
    expect(passages(course, { left: 4.6, right: 4.6, floor: -0.2, height: 14 })(stage.root)).toEqual([])

    const points = placed(course, stage.root)
    expect(Math.min(...points.map((p) => p.right))).toBeGreaterThan(4.7)
    const near = list.filter((b) => Math.abs(b.p.distance - site.at) < 16)
    const walk = Math.min(...near.map((b) => b.edge)) - walkWidth
    const level = Math.max(...near.map((b) => b.level))
    const inWalk = points.filter((p) => p.right > walk && p.y > level - 0.2)
    // Only the boom reaches over the river walk, including on the fallback.
    expect(Math.min(...inWalk.map((p) => p.y)) - level).toBeGreaterThan(4)
    expect(lateral + plinth).toBeLessThan(walk)
    // The hook hangs clear of the path level.
    const hook = points.filter((p) => p.along < -8 && p.right > 9)
    expect(Math.min(...hook.map((p) => p.y)) - level).toBeGreaterThan(6)
    // Plinth: buried all round, and never drowned by lawn or terrain.
    const centre = course.at(site.at, 4.4)
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24
      const q = offset(centre, lateral + plinth * Math.sin(a), 0, plinth * Math.cos(a))
      expect(site.footing).toBeLessThan(ground(q.x, q.z) - 0.3)
      expect(ground(q.x, q.z)).toBeLessThan(site.centre.y)
    }
    for (const b of near)
      if (Math.abs(b.p.distance - site.at) < 2)
        for (const [d, y] of b.lawn)
          if (Math.abs(d - lateral) < 2.4) expect(y).toBeLessThan(site.centre.y)
    if (mapped) expect(site.centre.y - level).toBeLessThan(0.45)
    for (const s of benches) expect(Math.abs(s - site.at)).toBeGreaterThan(plinth + 3)

    // In view from the saddle for the whole straight approach.
    const lens = new PerspectiveCamera(50, 16 / 9, 0.12, 4250)
    for (const s of [1200, 1240, 1260, 1280, 1290])
      for (const view of ['chase', 'cockpit', 'wide'] as const) {
        const { eye, target, fov } = rideCamera(course, s, view)
        lens.fov = fov
        lens.position.copy(eye)
        lens.lookAt(target.x, target.y, target.z)
        lens.updateMatrixWorld()
        lens.updateProjectionMatrix()
        const cab = new Vector3(site.centre.x, site.centre.y + 3, site.centre.z)
        const seen = cab.clone().project(lens)
        expect(Math.abs(seen.x), view + ' ' + s).toBeLessThan(0.95)
        expect(Math.abs(seen.y), view + ' ' + s).toBeLessThan(0.95)
        for (let t = 0.02; t < 0.93; t += 0.01) {
          const q = new Vector3().copy(eye).lerp(cab, t)
          expect(ground(q.x, q.z), view + ' ' + s).toBeLessThan(q.y)
        }
      }
  } finally {
    stage.dispose()
  }
}

for (const id of ['city', 'north'] as const)
  describe(id, () => {
    const course = circuits[id]
    const grid = id === 'city' ? rhine : north
    const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', grid.file)
    it('stands clear of path, cameras and walkers on the fallback', () => {
      check(course, relief(course).ground, false)
    }, 30000)
    it.skipIf(!existsSync(file))(
      'stands on the lawn between path and river walk on DGM1',
      () => {
        const bytes = gunzipSync(readFileSync(file))
        const field = heightPlanes(grid.vertices, () => grid.stride)
        field.write(bytes.subarray(4, 4 + grid.vertices * 2))
        check(course, groundSampler(field.heights, grid), true)
      },
      30000,
    )
  })

describe('model', () => {
  const parts = { structure: structure(-1), fittings: fittings() }
  it('has the measured size', () => {
    const { min, max } = parts.structure.boundingBox!
    expect(max.y).toBeCloseTo(size.tip + 0.3, 0)
    expect(max.x).toBeCloseTo(size.reach + 0.1, 0)
    expect(min.x).toBeCloseTo(size.tail - 0.1, 1)
    expect(max.z - min.z).toBeLessThan(5.7)
  })
  it('faces outwards everywhere and carries unit normals', () => {
    for (const [name, geometry] of Object.entries(parts)) {
      const { position, normal, uv, plate } = geometry.attributes
      for (const a of [position, normal, uv, plate]) expect(a.array.every(Number.isFinite)).toBe(true)
      const index = geometry.index!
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
          if (Math.abs(m.length() - 1) > 1e-4 || m.dot(n) < 0.3) bad++
        }
      }
      expect(bad, name).toBe(0)
    }
  })
})

it('stays within its budget and fades out with distance', () => {
  const course = circuits.city
  const stage = createBilkerKran(course, relief(course).ground)
  let triangles = 0
  for (const mesh of meshes(stage.root)) {
    triangles += mesh.geometry.index!.count / 3
    expect(mesh.material).toBe(meshes(stage.root)[0].material)
  }
  expect(stage.root.children).toHaveLength(2)
  expect(triangles).toBeLessThan(12000)
  const { x, z } = locate(course, relief(course).ground)!.centre
  const state = (d: number) => {
    stage.update(x + d, z, 0)
    return meshes(stage.root).map((m) => [m.visible, m.castShadow])
  }
  expect(state(10)).toEqual([
    [true, true],
    [true, true],
  ])
  expect(state(ranges.shadow + 1)).toEqual([
    [true, false],
    [true, false],
  ])
  expect(state(ranges.fittings + 1).map(([visible]) => visible)).toEqual([true, false])
  expect(state(ranges.structure + 1).map(([visible]) => visible)).toEqual([false, false])
  stage.dispose()
})

describe.each(['city', 'north'] as const)('changes with distance on %s', (id) => {
  const course = circuits[id]
  const ground = relief(course).ground

  it('casts its shadow before any part of it reaches the shadow map', () => {
    const stage = createBilkerKran(course, ground)
    const [body, parts] = meshes(stage.root)
    const scene = new Scene()
    const sky = createSky(scene, { toneMappingExposure: 1 } as WebGLRenderer, 'day')
    const sun = scene.children.find(
      (o) => (o as DirectionalLight).isDirectionalLight,
    ) as DirectionalLight
    const q = new Vector3()
    for (const light of ['day', 'sunset', 'dusk'] as const) {
      sky.change(light)
      let switches = 0,
        inside = 0,
        casting: boolean | undefined
      // The light never turns, so the crane keeps its box in light space and only slides.
      const box = {
        min: new Vector3(Infinity, Infinity, Infinity),
        max: new Vector3().subScalar(Infinity),
      }
      const origin = new Vector3()
      const project = (s: number) => {
        const f = course.at(s + 4, 4)
        sky.update(f.x, f.y, f.z)
        scene.updateMatrixWorld()
        sun.shadow.updateMatrices(sun)
        return sun.shadow.camera.matrixWorldInverse
      }
      const first = project(1100)
      for (const mesh of [body, parts]) {
        const { position } = mesh.geometry.attributes
        for (let i = 0; i < position.count; i++) {
          q.fromBufferAttribute(position, i).applyMatrix4(mesh.matrix).applyMatrix4(first)
          box.min.min(q)
          box.max.max(q)
        }
      }
      origin.set(0, 0, 0).applyMatrix4(first)
      const { left, right, bottom, top, near, far } = sun.shadow.camera
      for (let s = 1100; s < 1450; s += 0.25) {
        const { x, z } = course.at(s, 3.8)
        stage.update(x, z, 0)
        const slide = q.set(0, 0, 0).applyMatrix4(project(s)).sub(origin)
        const reached =
          box.max.x + slide.x > left &&
          box.min.x + slide.x < right &&
          box.max.y + slide.y > bottom &&
          box.min.y + slide.y < top &&
          box.max.z + slide.z > -far &&
          box.min.z + slide.z < -near
        inside += +reached
        expect(parts.castShadow).toBe(body.castShadow)
        if (reached) expect(body.castShadow, light + ' ' + s).toBe(true)
        if (casting !== undefined && casting !== body.castShadow) switches++
        casting = body.castShadow
      }
      expect(inside).toBeGreaterThan(300)
      expect(switches).toBe(2)
    }
    sky.dispose()
    stage.dispose()
  })

  it('lets the fittings arrive part by part, complete at 170 m and gone at the switch', () => {
    const stage = createBilkerKran(course, ground)
    const [body, parts] = meshes(stage.root)
    const salts = (mesh: Mesh) => {
      const { plate } = mesh.geometry.attributes
      return Array.from({ length: plate.count }, (_, i) => plate.getZ(i))
    }
    expect(salts(body).every((v) => v >= 0 && v < 1)).toBe(true)
    const loose = salts(parts)
    expect(loose.every((v) => v >= 1 && v < 2)).toBe(true)
    // No triangle may stretch between a hidden and a visible part.
    const index = parts.geometry.index!
    for (let i = 0; i < index.count; i += 3)
      for (const k of [1, 2]) expect(loose[index.getX(i + k)]).toBe(loose[index.getX(i)])

    const { position } = parts.geometry.attributes
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    const areas = Array.from({ length: index.count / 3 }, (_, i) => {
      a.fromBufferAttribute(position, index.getX(3 * i))
      b.fromBufferAttribute(position, index.getX(3 * i + 1)).sub(a)
      c.fromBufferAttribute(position, index.getX(3 * i + 2)).sub(a)
      return b.cross(c).length() / 2
    })
    const total = areas.reduce((sum, v) => sum + v, 0)
    const shown = (eye: { x: number; z: number }) => {
      if (!parts.visible) return 0
      const d = Math.hypot(eye.x - parts.position.x, eye.z - parts.position.z)
      const limit = (v: number) => arrival.all + (arrival.none - arrival.all) * (v - 1)
      return areas.reduce((sum, v, i) => sum + (d > limit(loose[index.getX(3 * i)]) ? 0 : v), 0) / total
    }
    for (const view of ['chase', 'side', 'wide', 'cockpit'] as const) {
      let last = 0,
        step = 0
      for (let s = 1050; s < 1150; s += 0.25) {
        const { x, z } = course.at(s, 3.8)
        stage.update(x, z, 0)
        const now = shown(rideCamera(course, s, view).eye)
        step = Math.max(step, Math.abs(now - last))
        if (Math.hypot(x - parts.position.x, z - parts.position.z) < 170) expect(now).toBeCloseTo(1, 9)
        last = now
      }
      expect(last).toBeCloseTo(1, 9)
      expect(step, view).toBeLessThan(0.1)
    }
    stage.dispose()

    const { material, map } = craneMaterial()
    const { vertexShader, fragmentShader } = ShaderLib.standard
    const shader = { uniforms: {}, vertexShader, fragmentShader }
    material.onBeforeCompile(shader as never, undefined as never)
    expect(shader.vertexShader).toContain(`mix(${arrival.all}., ${arrival.none}., cranePlate.z)`)
    expect(shader.fragmentShader).not.toContain('distance(cameraPosition')
    material.dispose()
    map.dispose()
  })
})

it('stays empty on other courses and without a bank', () => {
  for (const [course, level] of [
    [circuits.long, -2],
    [circuits.havel, -2],
    [circuits.city, 8],
  ] as const) {
    const stage = createBilkerKran(course, () => level)
    expect(stage.root.children).toHaveLength(0)
    stage.update(0, 0, 0)
    stage.dispose()
  }
})

it('releases geometries, material and texture once', () => {
  const stage = createBilkerKran(circuits.city, relief(circuits.city).ground)
  const scene = new Group().add(stage.root)
  const freed = vi.fn()
  const [body, parts] = meshes(stage.root)
  const material = body.material as import('three').Material
  expect(material.userData.roadLight).toBe('figure')
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '',
    fragmentShader: '',
  }
  material.onBeforeCompile(shader as never, undefined as never)
  const map = shader.uniforms.craneNoise.value as import('three').Texture
  for (const r of [body.geometry, parts.geometry]) r.addEventListener('dispose', freed)
  material.addEventListener('dispose', freed)
  map.addEventListener('dispose', freed)
  stage.dispose()
  stage.dispose()
  stage.update(0, 0, 1)
  expect(freed).toHaveBeenCalledTimes(4)
  expect(scene.children).toHaveLength(0)
})
