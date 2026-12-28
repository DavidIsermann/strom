import { Box3, Mesh, MeshStandardMaterial, Raycaster, Texture, TextureLoader, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import { print } from '../am-strom/print'
import { createBridges } from '../bridges'
import buildings from '../city/rhine.json'
import { readRoofs } from '../city/site'
import { createLandmarks } from '../landmarks'
import { quayProfile } from '../terrain/quay'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { plantBanks } from '../world/planting'
import type { Plant } from '../trees'
import { createQuay } from '../world/quay'
import { rideCamera } from '../world/rideCamera'
import { createTonhallenufer } from './index'
import { crown, endWall, face, gate, street, surface } from './passage'
import { glow, glowMask, signs } from './print'
import { Block } from '../am-strom/mesh'
import { Site } from './site'

// Keep the real placement rules and return the plants instead of meshes.
vi.mock('../trees', () => ({ createTrees: (plants: unknown) => plants }))

const name = 'Joseph-Beuys-Ufer · Tonhallenpassage'
const courses = [circuits.city, circuits.north]

function build(course: Circuit) {
  const { ground } = relief(course)
  const stage = createTonhallenufer(course, ground)
  const mesh = stage.root.getObjectByName(name) as Mesh
  mesh.geometry.setDrawRange(0, Infinity)
  return { ground, stage, mesh }
}

it('follows the surveyed levels with a rideable ramp and regular risers', () => {
  const { ground } = relief(circuits.city)
  const site = new Site(circuits.city, ground, [], new Block(circuits.city, ground))
  for (let z = -343; z < -238; z += 1) {
    const slope = (surface(site, 94, z) - surface(site, 94, z + 1)) / 1
    expect(slope).toBeGreaterThan(-0.001)
    expect(slope).toBeLessThan(0.032)
    // The face stands river-side of OSM way 904199194/904199201, by the
    // width of the slope that the height grid makes of the vertical drop.
    const osm =
      z < -267 ? 101.1 : z < -245.6 ? 101.9 - ((z + 265) / 19.4) * 0.6 : 101.3 - (z + 245.6) * 0.135
    expect(osm - face(z)).toBeGreaterThan(0.9)
    expect(osm - face(z)).toBeLessThan(3)
  }
  const rise = (street - surface(site, 97.8, -265.4)) / 12
  expect(rise).toBeGreaterThan(0.15)
  expect(rise).toBeLessThan(0.18)
  expect(gate.head - surface(site, face(gate.z), gate.z)).toBeGreaterThan(2.1)
  expect(crown).toBeGreaterThan(gate.head + 0.5)
})

it('keeps its own ground beside the ride, the city, the Tonhalle and the bridge', () => {
  for (const course of courses) {
    const { stage, mesh } = build(course)
    const landmarks = createLandmarks()
    const bridges = createBridges(course.geography)
    try {
      const position = mesh.geometry.attributes.position
      // Rounding to half a metre merges the many vertices of each fitting.
      const spots = new Map<string, { x: number; z: number }>()
      for (let i = 0; i < position.count; i++) {
        const x = Math.round(position.getX(i) * 2) / 2,
          z = Math.round(position.getZ(i) * 2) / 2
        // Only the river side can come close to the ride.
        if (x < 91) spots.set(x + '/' + z, { x, z })
      }
      const near = Math.min(...[...spots.values()].map((p) => course.project(p).separation)) - 0.36
      console.info({ route: course.id, near, triangles: mesh.geometry.index!.count / 3 })
      expect(near).toBeGreaterThan(11)
      expect(mesh.geometry.index!.count / 3).toBeLessThan(5200)
      const box = mesh.geometry.boundingBox!.clone()
      expect(
        new Box3().setFromObject(landmarks.root.getObjectByName('Tonhalle')!).intersectsBox(box),
      ).toBe(false)
      const p = new Vector3()
      bridges.root.updateMatrixWorld(true)
      let inside = 0
      bridges.root.traverse((node) => {
        if (!(node instanceof Mesh)) return
        const points = node.geometry.attributes.position
        for (let i = 0; i < points.count; i++)
          if (box.containsPoint(p.fromBufferAttribute(points, i).applyMatrix4(node.matrixWorld)))
            inside++
      })
      expect(inside).toBe(0)
      const overlap = buildings.filter((row) =>
        readRoofs(row).some(({ outside }) =>
          outside.some((q) => q.x > box.min.x && q.x < box.max.x && q.z > box.min.z && q.z < box.max.z),
        ),
      )
      expect(overlap).toEqual([])
    } finally {
      stage.dispose()
      landmarks.dispose()
      bridges.dispose()
    }
  }
}, 20000)

it('leaves the planted trunks outside every new wall', () => {
  for (const course of courses) {
    const { ground, stage, mesh } = build(course)
    const site = new Site(course, ground, [], new Block(course, ground))
    const { frame, inner } = endWall(site)
    const plants = plantBanks(course, ground) as unknown as Plant[]
    const [x, , z] = frame.origin
    const box = mesh.geometry.boundingBox!
    let behind = 0
    for (const p of plants) {
      if (p.x < 70 || p.x > box.max.x || p.z < box.min.z || p.z > box.max.z) continue
      // The ramp starts at 89.2 m, everything west of it stands on the deck.
      expect(p.x).toBeLessThan(88)
      const along = (p.x - x) * Math.cos(frame.angle) + (p.z - z) * Math.sin(frame.angle)
      expect(along - inner).toBeGreaterThan(0.3)
      if (along < 1) behind++
    }
    expect(behind).toBe(2)
    stage.dispose()
  }
})

it('shows the name board on approach and closes the open end of the upper promenade', () => {
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture())
  for (const course of courses) {
    const { stage, mesh } = build(course)
    // Only the tide clock paints a canvas. Its artwork is irrelevant here.
    const context = new Proxy({}, { get: () => () => {} })
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
    const quay = createQuay(course)
    vi.unstubAllGlobals()
    try {
      quay.root.updateMatrixWorld(true)
      const ray = new Raycaster()
      const cast = (m: number, target: Vector3, objects: Mesh[]) => {
        const { eye } = rideCamera(course, course.length - m, 'cockpit')
        const from = new Vector3().copy(eye)
        const reach = from.distanceTo(target)
        ray.set(from, target.clone().sub(from).normalize())
        ray.far = reach + 14
        return { hit: ray.intersectObjects(objects, false)[0], reach }
      }
      const shell: Mesh[] = []
      quay.root.traverse((node) => {
        if (node instanceof Mesh && !('isInstancedMesh' in node)) shell.push(node)
      })
      const board = new Vector3(face(gate.z) - 0.06, gate.head + 0.22, gate.z)
      for (let m = 650; m >= 612; m -= 2) {
        const { hit, reach } = cast(m, board, [...shell, ...(stage.root.children as Mesh[])])
        expect(hit.object.name, 'board from ' + m).toBe(name)
        expect(Math.abs(hit.distance - reach)).toBeLessThan(0.35)
      }
      const c = course.at(-576.1)
      const deck = quayProfile(c.z)
      let open = 0
      for (let r = 12.4; r < deck.offset + 14; r += 1.2)
        for (const y of [6.4, 7.6, 8.4]) {
          const target = new Vector3(c.x + r * c.dz, y, c.z - r * c.dx)
          const before = cast(616, target, shell)
          if (!before.hit || before.hit.distance > before.reach + 0.6) open++
          const after = cast(616, target, [...shell, mesh])
          expect(after.hit.object.name).toBe(name)
          expect(Math.abs(after.hit.distance - after.reach)).toBeLessThan(3.4)
        }
      // Guards the reason for the wall: without it these views enter the shell.
      expect(open).toBeGreaterThan(20)
    } finally {
      stage.dispose()
      quay.dispose()
    }
  }
  vi.restoreAllMocks()
})

it('lights only the passage at dusk', () => {
  const { stage } = build(circuits.city)
  const material = (stage.root.getObjectByName(name) as Mesh).material as MeshStandardMaterial
  const day = material.emissiveIntensity
  stage.setDusk!(true)
  expect(material.emissiveIntensity).toBeGreaterThan(day * 5)
  stage.setDusk!(false)
  expect(material.emissiveIntensity).toBe(day)
  const texture = material.emissiveMap!
  const disposed = vi.spyOn(texture, 'dispose')

  const map = glowMask()
  const { data, width: n } = map.image as { data: Uint8Array; width: number }
  const texel = (u: number, v: number) => {
    const column = Math.floor((u / 1024) * n),
      row = Math.floor((1 - v / 1024) * n)
    return data[4 * (row * n + column)]
  }
  expect([glow.tube, glow.wall, glow.floor].map(([x, y]) => texel(x, y))).toEqual([255, 92, 30])
  // One texel of bilinear reach around every printed tile stays black, as
  // does the white sample behind all untextured geometry.
  const { apollo: _apollo, poster: _poster, ...used } = print
  for (const [x, y, w, h] of [...Object.values(used), ...Object.values(signs), [32, 32, 0, 0]])
    for (let u = Math.max(0, x - 8); u <= Math.min(1023, x + w + 8); u += 4)
      for (let v = Math.max(1, y - 8); v <= Math.min(1023, y + h + 8); v += 4)
        expect(texel(u, v)).toBe(0)
  map.dispose()
  stage.dispose()
  expect(disposed).toHaveBeenCalledTimes(1)
})
