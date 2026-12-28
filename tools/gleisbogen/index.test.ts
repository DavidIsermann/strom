import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  CustomBlending,
  OneFactor,
  ZeroFactor,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Raycaster,
  ShaderLib,
  Vector3,
} from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { baseRange, createGleisbogen, treeExclusions } from '../../src/gleisbogen'
import { band, finish, weave, wire } from '../../src/gleisbogen/finish'
import { lines } from '../../src/gleisbogen/railway'
import { fenceAt, runs, sprayLimit } from '../../src/gleisbogen/verge'
import tracks from '../../src/gleisbogen/tracks.json'
import stations from '../../src/havelbruecken/survey.json'
import { circuits } from '../../src/world/course'
import { offset } from '../../src/world/path'
import { rideCamera } from '../../src/world/rideCamera'
import type { Stage } from '../../src/world/renderer'
import { passages } from '../clearance/passages'
import { groundFor } from '../encounters/ground'

const course = circuits.havel
const assets = process.env.STROM_ASSETS ?? 'public'
const measured = existsSync(join(assets, 'havel-terrain/grunewald-v1.bin'))

it('meets the four Heerstraße and five Messe Süd approaches exactly and shares both switches', () => {
  const ends = [
    [tracks.s1[0], stations.heer1.at(-1)],
    [tracks.s2[0], stations.heer2.at(-1)],
    [tracks.south[0], stations.heerSouth.at(-1)],
    [tracks.north[0], stations.heerNorth.at(-1)],
    [tracks.s1.at(-1), stations.messe1[0]],
    [tracks.s2.at(-1), stations.messe2[0]],
    [tracks.exitSouth.at(-1), stations.messeSouth[0]],
    [tracks.exitNorth.at(-1), stations.messeNorth[0]],
    [tracks.yard.at(-1), stations.siding[0]],
  ]
  for (const [a, b] of ends) expect(a).toEqual(b)
  for (const p of [tracks.loop[0], tracks.loop.at(-1)]) expect(tracks.yard).toContainEqual(p)
  for (const path of Object.values(lines)) {
    for (const p of path.sections(1)) {
      expect(treeExclusions.some((t) => (t.x - p.x) ** 2 + (t.z - p.z) ** 2 <= t.radius ** 2)).toBe(true)
    }
  }
})

it('is inert off the Berlin course', () => {
  const ground = vi.fn(() => 0)
  const stage = createGleisbogen(circuits.city, ground)
  stage.update(900, -1700, 0)
  expect(stage.root.children).toHaveLength(0)
  expect(ground).not.toHaveBeenCalled()
  stage.dispose()
})

function budget(stage: Stage) {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.12, 4250)
  const frustum = new Frustum()
  const matrix = new Matrix4()
  let calls = 0,
    triangles = 0,
    active = 0,
    memory = 0
  stage.root.updateMatrixWorld(true)
  for (const mesh of stage.root.children as Mesh[]) {
    const g = mesh.geometry
    memory += g.index!.array.byteLength
    for (const a of Object.values(g.attributes)) memory += a.array.byteLength
  }
  for (let s = 19100; s <= 20800; s += 3) {
    const p = course.at(s)
    stage.update(p.x, p.z, 0)
    active = Math.max(active, stage.root.children.filter((m) => m.visible).length)
    for (const view of ['chase', 'cockpit', 'wide', 'side'] as const) {
      const { eye, target, fov } = rideCamera(course, s, view)
      camera.position.copy(eye)
      camera.lookAt(target.x, target.y, target.z)
      camera.fov = fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      let draw = 0,
        count = 0
      stage.root.traverseVisible((mesh) => {
        if (mesh instanceof Mesh && frustum.intersectsObject(mesh)) {
          draw++
          count += mesh.geometry.drawRange.count / 3
        }
      })
      calls = Math.max(calls, draw)
      triangles = Math.max(triangles, count)
    }
  }
  return { calls, triangles, active, memory }
}

// Exercise an independently cut track bed even in a clean checkout. Use
// only open alignments so the grade-separated crossing stays intact.
function excavated(x: number, z: number) {
  let y = 28
  for (const path of Object.values(lines)) {
    const { separation, distance } = path.project({ x, z })
    if (separation < 10)
      y = Math.min(y, path.position(distance).y - 0.12 + 0.27 * Math.max(0, separation - 2) ** 2)
  }
  return y
}

for (const variant of ['base', 'dgm', 'cut'])
  describe.skipIf(variant === 'dgm' && !measured)(variant, () => {
    let stage: Stage
    let ground: (x: number, z: number) => number
    beforeAll(async () => {
      ground = variant === 'cut' ? excavated : await groundFor(course, variant === 'dgm' ? assets : '')
      stage = createGleisbogen(course, ground)
      stage.root.updateMatrixWorld(true)
    }, 120000)
    afterAll(() => stage?.dispose())

    it('clears the rider, lateral camera sweep and rail envelopes', () => {
      const check = passages(course, { left: 3.85, right: 3.85, floor: -1, height: 5.2 })
      expect.soft(check(stage.root)).toEqual([])
      for (const [name, axis] of Object.entries(lines)) {
        const main = ['south', 'north', 'exitSouth', 'exitNorth'].includes(name)
        const clearance = passages(axis, {
          left: 1.55,
          right: 1.55,
          floor: 0.55,
          height: main ? 4.93 : 4.09,
        })
        expect.soft(clearance(stage.root), name).toEqual([])
      }
    }, 60000)

    it('keeps all scrub along Jafféstraße in small sprays behind the fence', () => {
      const [low, high] = band.scrub.map((v) => v / 1024)
      const parts = { west: 0, middle: 0, east: 0 }
      const crossing: string[] = [],
        buried: string[] = [],
        hidden: string[] = []
      let widest = 0,
        tallest = 0,
        crests = 0
      for (const mesh of stage.root.children as Mesh[]) {
        if (!mesh.name.includes('Bahndamm')) continue
        const { position, uv } = mesh.geometry.attributes
        for (let i = 0; i < position.count; i += 4) {
          if (uv.getY(i) !== low || uv.getY(i + 2) !== high) continue
          const corners = [0, 1, 2, 3].map((k) => new Vector3().fromBufferAttribute(position, i + k))
          const places = corners.map((p) => {
            const { distance } = course.project(p)
            const f = course.at(distance)
            const right = (p.z - f.z) * f.dx - (p.x - f.x) * f.dz
            return { distance, right, beyond: right - fenceAt(distance), road: f.y }
          })
          // The bank on the near side only, the far one starts beyond the tracks.
          const s = (places[0].distance + places[1].distance) / 2
          if (s < runs[0][0] - 3 || s > runs.at(-1)![1] + 3) continue
          if (places.every((p) => p.beyond > 6)) continue
          parts[s < 19630 ? 'west' : s < 20190 ? 'middle' : 'east']++
          const name = `${s.toFixed(1)} ${places.map((p) => p.beyond.toFixed(2)).join(' ')}`
          if (places.some((p) => p.beyond < 0.05)) crossing.push(name)
          widest = Math.max(widest, corners[0].distanceTo(corners[1]))
          tallest = Math.max(tallest, corners[0].distanceTo(corners[3]))
          const top = corners[2].y - places[2].road
          // Below the steepest line of sight over the foot of the fence.
          if (top < -1 - Math.max(...places.map((p) => p.beyond))) buried.push(name)
          const run = runs.find(([from, to]) => s > from + 38 && s < to - 8)
          if (run && run[2] > 1.8) {
            // The panel stands on the walkway or on higher ground beside it.
            const foot = offset(course.at(s), fenceAt(s))
            const edge = Math.max(-0.34, ground(foot.x, foot.z) + 0.035 - places[0].road) + run[2]
            const depth = Math.max(...places.map((p) => p.beyond))
            if (top > edge) crests++
            else if (top < edge - 0.05 - 0.45 * depth) hidden.push(name)
          }
        }
      }
      expect.soft(crossing).toEqual([])
      expect.soft(buried).toEqual([])
      expect.soft(hidden).toEqual([])
      expect(widest).toBeLessThan(sprayLimit.width + 0.01)
      expect(tallest).toBeLessThan(sprayLimit.height * 1.03)
      // Greenery remains in every part, and above the closed panels.
      // The artificial cut also removes the narrow bank at the inner siding.
      expect(parts.west).toBeGreaterThan(variant === 'cut' ? 15 : 45)
      expect(parts.middle).toBeGreaterThan(200)
      expect(parts.east).toBeGreaterThan(300)
      expect(crests).toBeGreaterThan(30)
    }, 60000)

    it('draws the chain link of all fences and the bridge as one blended mesh', () => {
      const chains = (stage.root.children as Mesh[]).filter((m) => m.name.includes('Maschendraht'))
      expect(chains).toHaveLength(1)
      const [{ geometry, material, receiveShadow }] = chains
      expect(material).toMatchObject({
        transparent: true,
        depthWrite: false,
        alphaTest: 0,
        forceSinglePass: true,
      })
      expect(receiveShadow).toBe(true)
      const { position, uv } = geometry.attributes
      const a = new Vector3(),
        b = new Vector3(),
        d = new Vector3()
      for (let i = 0; i < position.count; i += 4) {
        a.fromBufferAttribute(position, i)
        b.fromBufferAttribute(position, i + 1)
        d.fromBufferAttribute(position, i + 3)
        // Meshes stay 12.7 to 13.1 cm wide along the fence and 13 to 17 cm high.
        const wide = a.distanceTo(b) / (uv.getX(i + 1) - uv.getX(i)) / weave.meshes[0]
        const high = a.distanceTo(d) / (uv.getY(i + 3) - uv.getY(i)) / weave.meshes[1]
        expect(wide).toBeGreaterThan(0.12)
        expect(wide).toBeLessThan(0.135)
        expect(high).toBeGreaterThan(0.12)
        expect(high).toBeLessThan(0.175)
        // Large coordinates would leave too few bits for the width of a wire.
        expect(Math.abs(uv.getX(i))).toBeLessThan(1)
        expect(Math.abs(uv.getX(i + 1))).toBeLessThan(40)
      }
      // No other cell may still use the range of the weave in the atlas.
      for (const mesh of stage.root.children as Mesh[]) {
        if (!mesh.name.includes('Bahndamm')) continue
        const v = mesh.geometry.attributes.uv
        for (let i = 0; i < v.count; i++) expect(v.getY(i) * 1024 === band.mesh[0]).toBe(false)
      }
    })

    it('keeps the open railheads on gauge at the survey height', () => {
      const down = new Vector3(0, -1, 0)
      const ray = new Raycaster(new Vector3(), down, 0, 0.03)
      let visible = 0
      for (const path of Object.values(lines)) {
        for (let d = 3; d < path.length - 2; d += 38) {
          const p = path.at(d)
          for (const sign of [-1, 1]) {
            const q = offset(p, sign * 0.752, 0.376)
            if (ground(q.x, q.z) > p.y + 0.15) continue
            visible++
            ray.ray.origin.copy(q)
            const hits = ray.intersectObject(stage.root)
            expect
              .soft(
                hits.some((hit) => Math.abs(hit.distance - 0.015) < 0.002),
                JSON.stringify(q),
              )
              .toBe(true)
          }
        }
      }
      if (variant !== 'base') expect(visible).toBeGreaterThan(210)
    }, 30000)

    it('stays inside the main-pass budget and switches off away from Westend', () => {
      const stats = budget(stage)
      if (process.env.GLEIS_STATS)
        writeFileSync(
          join(process.env.GLEIS_STATS, 'gleisbogen-' + variant + '.json'),
          JSON.stringify(stats),
        )
      expect(stats.calls).toBeLessThanOrEqual(6)
      expect(stats.triangles).toBeLessThan(20000)
      expect(stats.memory).toBeLessThan(5 * 1024 * 1024)
      stage.update(0, 0, 0)
      expect(stage.root.visible).toBe(false)
      for (const s of [19520, 20290]) {
        const p = course.at(s)
        stage.update(p.x, p.z, 0)
        expect(stage.root.visible).toBe(true)
      }
    }, 30000)
  })

it('releases all cells, shared material and atlas once', () => {
  const stage = createGleisbogen(course, () => 23)
  const scene = new Group()
  scene.add(stage.root)
  const meshes = stage.root.children as Mesh[]
  const { material } = meshes[0]
  if (!(material instanceof MeshLambertMaterial) || !material.map)
    throw new Error('Expected single mapped material')
  const gone = vi.fn()
  const count = meshes.length
  const chain = meshes.find((mesh) => mesh.name.includes('Maschendraht'))!
    .material as MeshLambertMaterial
  chain.addEventListener('dispose', gone)
  for (const mesh of meshes) mesh.geometry.addEventListener('dispose', gone)
  material.addEventListener('dispose', gone)
  material.map.addEventListener('dispose', gone)
  stage.dispose()
  stage.dispose()
  expect(gone).toHaveBeenCalledTimes(count + 3)
  expect(scene.children).toHaveLength(0)
  expect(stage.root.children).toHaveLength(0)
})

it('hooks both materials into the shader of the installed Three.js', () => {
  function compile(material: MeshLambertMaterial, antialias: boolean) {
    const { vertexShader, fragmentShader } = ShaderLib.lambert
    const program = {
      vertexShader,
      fragmentShader,
      uniforms: {},
      defines: {} as Record<string, unknown>,
    }
    const renderer = { getContext: () => ({ getContextAttributes: () => ({ antialias }) }) }
    material.onBeforeCompile(program as never, renderer as never)
    return program
  }
  const plants = finish(),
    chain = wire()
  // Leaves and blades blend over the samples, or fall back to a hard cut.
  expect(plants.alphaToCoverage).toBe(true)
  expect(plants.blending).toBe(CustomBlending)
  expect([plants.blendSrc, plants.blendDst]).toEqual([OneFactor, ZeroFactor])
  expect([plants.blendSrcAlpha, plants.blendDstAlpha]).toEqual([ZeroFactor, OneFactor])
  expect(compile(plants, true).defines).toHaveProperty('SPRAY_MSAA')
  expect(compile(plants, false).defines).not.toHaveProperty('SPRAY_MSAA')
  const cut = compile(plants, true).fragmentShader
  expect(cut).toContain('SPRAY_MSAA')
  expect(cut).not.toContain('#include <alphatest_fragment>')
  const woven = compile(chain, true).fragmentShader
  expect(woven).toContain('vec2 wiresUpTo(vec2 p)')
  expect(woven).toContain('diffuseColor.a *= wireCover(')
  expect(woven).not.toContain('#include <map_fragment>')
  expect(Object.keys(chain.defines!)).toEqual(['USE_UV', 'WIRE'])
  // Lamps along the road must keep lighting both.
  for (const material of [plants, chain]) expect(material.userData.roadLight).toBe(true)
  plants.map!.dispose()
  plants.dispose()
  chain.dispose()
})

it('fades the chain link out before the posts of its cell can disappear', () => {
  expect(weave.fade[0]).toBeLessThan(weave.fade[1])
  expect(weave.fade[1]).toBeLessThanOrEqual(baseRange)
})
