// Does the simplified mirror show the harbour entrance where the survey has it? Follows the ray of
// every water pixel on the CPU, once to the banks of the mirror and once to the terrain.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type BufferGeometry, type Mesh, PerspectiveCamera, Scene, Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { silhouettes } from '../../src/flusslicht/silhouettes'
import { createHafenmund } from '../../src/hafenmund'
import { beach, section } from '../../src/hafenmund/profile'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { rhine } from '../../src/terrain/grid'
import { circuits } from '../../src/world/course'
import { rideCamera } from '../../src/world/rideCamera'

const assets = process.env.STROM_ASSETS
const course = circuits.city
const width = 320
const height = 180
type Eye = { x: number; y: number; z: number }
/** Distance and height of everything above the water along one direction. */
type Profile = [r: number, y: number][]
type Spot = { x: number; z: number }
/** The left-out bank line runs across the mesh itself. Room for rounding only, in metres. */
const tolerance = 0.25
/** Longer than any face in plan, so that faces further away need no measuring. */
const reach = 20

describe.skipIf(!assets)('mirror at the harbour entrance', () => {
  const ground = assets
    ? groundSampler(
        decodeField(gunzipSync(readFileSync(join(assets, 'terrain/rhine.bin')))).heights,
        rhine,
      )
    : () => 0
  const { eastBank } = course.geography
  const corner = eastBank.findIndex((p) => p.z > 1200 && p.x < -790)
  const end = eastBank.findIndex((p) => p.z > 1100 && p.x < -1200)

  function capture(s: number, shore: boolean) {
    const world = new Scene()
    world.userData.riverBanks = course.geography
    const stage = createHafenmund(course, ground)
    if (shore) world.add(stage.root)
    world.updateMatrixWorld()
    const layer = silhouettes(new Vector3(0, 1, 0))
    const { eye, target, fov } = rideCamera(course, s, 'chase')
    const camera = new PerspectiveCamera(fov * 1.15, 16 / 9, 1, 2400)
    camera.position.set(eye.x, -eye.y, eye.z)
    camera.lookAt(target.x, -target.y, target.z)
    camera.updateMatrixWorld()
    layer.update(world, camera)
    const meshes = (layer.scene.children as Mesh<BufferGeometry>[]).filter((m) => m.visible)
    return { eye, target, fov, meshes, dispose: () => (layer.dispose(), stage.dispose()) }
  }

  /** Banks of the mirror along one direction. */
  function mirrored(meshes: Mesh<BufferGeometry>[], eye: Eye, az: number) {
    const [dx, dz] = [Math.cos(az), Math.sin(az)]
    const profile: Profile = []
    for (const { geometry } of meshes) {
      const p = geometry.attributes.position
      const index = geometry.index!
      const side = Float64Array.from(
        { length: p.count },
        (_, i) => (p.getX(i) - eye.x) * dz - (p.getZ(i) - eye.z) * dx,
      )
      for (let i = 0; i < index.count; i++) {
        const a = index.getX(i)
        const b = index.getX(i % 3 === 2 ? i - 2 : i + 1)
        if (side[a] > 0 === side[b] > 0) continue
        const t = side[a] / (side[a] - side[b])
        const x = p.getX(a) + t * (p.getX(b) - p.getX(a)) - eye.x
        const z = p.getZ(a) + t * (p.getZ(b) - p.getZ(a)) - eye.z
        const y = p.getY(a) + t * (p.getY(b) - p.getY(a))
        if (y > 0) profile.push([x * dx + z * dz, y])
      }
    }
    return profile
  }

  /** The terrain along one direction: visible water, then the first bank and 300 m behind it. */
  function surveyed(eye: Eye, az: number) {
    const profile: Profile = []
    let [horizon, from, to] = [-Infinity, 0, 0]
    for (let r = 1; r < 1500 && (!to || r < to + 300); r++) {
      const y = ground(eye.x + Math.cos(az) * r, eye.z + Math.sin(az) * r)
      if (y > 0) {
        if (from) {
          to ||= r
          profile.push([r, y])
        } else horizon = Math.max(horizon, (y - eye.y) / r)
      } else if (!from && -eye.y / r > horizon) from = r
    }
    return { from, to: to || 1500, profile }
  }

  /** Water pixels of the picture, and how many reflect a bank that is not there or miss one. */
  function compare({
    eye,
    target,
    fov,
    meshes,
  }: Pick<ReturnType<typeof capture>, 'eye' | 'target' | 'fov' | 'meshes'>) {
    const camera = new PerspectiveCamera(fov, width / height, 1, 2400)
    camera.position.set(eye.x, eye.y, eye.z)
    camera.lookAt(target.x, target.y, target.z)
    camera.updateMatrixWorld()
    const profiles = new Map<number, ReturnType<typeof surveyed> & { mirror: Profile }>()
    const ray = new Vector3()
    let [water, invented, missing] = [0, 0, 0]
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        ray
          .set((2 * i + 1) / width - 1, 1 - (2 * j + 1) / height, 0.5)
          .unproject(camera)
          .sub(camera.position)
        const slope = -ray.y / Math.hypot(ray.x, ray.z)
        if (slope <= 0) continue
        const step = Math.round(Math.atan2(ray.z, ray.x) * 200)
        let line = profiles.get(step)
        if (!line) {
          line = { ...surveyed(eye, step / 200), mirror: mirrored(meshes, eye, step / 200) }
          profiles.set(step, line)
        }
        const r = eye.y / slope
        if (!line.from || r < line.from || r >= line.to) continue
        water++
        const bank = (profile: Profile) => profile.some(([d, y]) => d > r && y + eye.y > slope * d)
        const [real, shown] = [bank(line.profile), bank(line.mirror)]
        if (shown && !real) invented++
        if (real && !shown) missing++
      }
    return { water, invented, missing }
  }

  /** The bank line in steps of at most 1 m, wherever the mirror does not draw its wall. */
  function leftOut(wall: BufferGeometry) {
    const p = wall.attributes.position
    const index = wall.index!
    const key = (x: number, z: number) => `${Math.fround(x)},${Math.fround(z)}`
    const drawn = new Set<string>()
    for (let i = 0; i < index.count; i += 6) {
      const [a, b] = [index.getX(i), index.getX(i + 2)]
      drawn.add(`${key(p.getX(a), p.getZ(a))} ${key(p.getX(b), p.getZ(b))}`)
    }
    const spots: Spot[] = []
    for (let i = 1; i < eastBank.length; i++) {
      const [a, b] = [eastBank[i - 1], eastBank[i]]
      if (drawn.has(`${key(a.x, a.z)} ${key(b.x, b.z)}`)) continue
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))
      for (let k = 0; k <= steps; k++)
        spots.push({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps })
    }
    return spots
  }

  /** Plan of the faces as the mirror shows them: cut off at the water. */
  function plan({ attributes: { position }, index }: BufferGeometry, skip = (_: number[]) => false) {
    const faces: Triangle[] = []
    for (let i = 0; i < index!.count; i += 3) {
      const ids = [0, 1, 2].map((k) => index!.getX(i + k))
      if (skip(ids)) continue
      const corners = ids.map((n) => new Vector3().fromBufferAttribute(position, n))
      const cut = corners.flatMap((a, k) => {
        const b = corners[(k + 1) % 3]
        const kept = a.y >= 0 ? [a] : []
        return a.y >= 0 === b.y >= 0 ? kept : [...kept, a.clone().lerp(b, a.y / (a.y - b.y))]
      })
      for (const p of cut) p.y = 0
      for (let k = 2; k < cut.length; k++) {
        const face = new Triangle(cut[0], cut[k - 1], cut[k])
        if (face.getArea() > 1e-6) faces.push(face)
      }
    }
    return faces
  }

  /** Splits the left-out line: on the surface of the shore, over open water, or a hole in the bank. */
  function sort(spots: Spot[], faces: Triangle[]) {
    const [at, nearest] = [new Vector3(), new Vector3()]
    const result = { covered: [] as Spot[], open: [] as Spot[], missing: [] as Spot[] }
    for (const spot of spots) {
      at.set(spot.x, 0, spot.z)
      const near = faces.some(
        (f) =>
          Math.abs(f.a.x - at.x) < reach &&
          Math.abs(f.a.z - at.z) < reach &&
          f.closestPointToPoint(at, nearest).distanceTo(at) <= tolerance,
      )
      const kind = near ? 'covered' : ground(spot.x, spot.z) < -1 ? 'open' : 'missing'
      result[kind].push(spot)
    }
    return result
  }

  it('leaves out only open water and the shore that has its own mesh', () => {
    const { meshes, dispose } = capture(1200, true)
    const p = meshes[0].geometry.attributes.position
    const kept = new Set(Array.from({ length: p.count }, (_, i) => `${p.getX(i)},${p.getZ(i)}`))
    eastBank.forEach((q, i) => {
      if (!kept.has(`${Math.fround(q.x)},${Math.fround(q.z)}`)) {
        expect(i).toBeGreaterThanOrEqual(corner)
        return
      }
      // From the mole upstream the low wall stands for a natural bank.
      if (i < end || i > 499) return
      const [a, b] = [eastBank[i - 1], eastBank[i]]
      const l = Math.hypot(b.x - a.x, b.z - a.z)
      const height = ground(q.x + ((b.z - a.z) / l) * 6, q.z - ((b.x - a.x) / l) * 6)
      expect(height).toBeGreaterThan(1)
      expect(height).toBeLessThan(1.6)
    })
    const { covered, open, missing } = sort(leftOut(meshes[0].geometry), plan(meshes[1].geometry))
    console.info(
      `bank line left out: ${open.length} spots over open water, ${covered.length} on the surveyed shore, ` +
        `${missing.length} without a bank`,
    )
    expect(missing).toEqual([])
    expect(open.length).toBeGreaterThan(70)
    expect(covered.length).toBeGreaterThan(500)
    // The entrance is the only opening. Every spot west of the mole lies on the mesh.
    expect(Math.min(...open.map((q) => q.x))).toBeGreaterThan(Math.max(...covered.map((q) => q.x)))
    dispose()
  })

  // The vertices all stay, so only the surface tells. Sections of 12, 12, 6 and 3 m.
  it.each([-1360, -1241, -1150, -920])('notices a missing section of the shore at x = %i', (x) => {
    const { meshes, dispose } = capture(1200, true)
    const spots = leftOut(meshes[0].geometry)
    const k = beach.findIndex((p, i) => p.x <= x && beach[i + 1].x > x)
    const row = section(beach, k, ground, 'shelf').length
    // The two rows of vertices at stations k and k + 1.
    const hole = plan(meshes[1].geometry, (ids) => ids.every((n) => n >= k * row && n < (k + 2) * row))
    const { missing } = sort(spots, hole)
    const width = beach[k + 1].x - beach[k].x
    expect(missing.length).toBeGreaterThan(0.5 * width)
    for (const q of missing) {
      expect(q.x).toBeGreaterThan(beach[k].x - 1)
      expect(q.x).toBeLessThan(beach[k + 1].x + 1)
    }
    dispose()
  })

  it('notices a shore that is not there at all', () => {
    const { meshes, dispose } = capture(1200, true)
    const spots = leftOut(meshes[0].geometry)
    const { covered, missing } = sort(spots, [])
    expect(covered).toEqual([])
    expect(missing.length).toBeGreaterThan(500)
    dispose()
  })

  it.each([1060, 1200, 1255, 1330, 1380, 1405, 1433, 1475])(
    'reflects the surveyed banks at %i m',
    (s) => {
      const [before, after] = [false, true].map((shore) => {
        const view = capture(s, shore)
        const triangles = view.meshes.map((m) => m.geometry.index!.count / 3)
        const pixels = compare(view)
        view.dispose()
        return { ...pixels, triangles }
      })
      console.info(
        `${s} m: ${after.water} water pixels, invented bank ${before.invented} -> ${after.invented}, ` +
          `missing ${before.missing} -> ${after.missing}, triangles ${before.triangles} -> ${after.triangles}`,
      )
      expect(after.water).toBeGreaterThan(500)
      // The mesh of the shore stands slightly above the bare terrain, which counts as invented.
      expect(after.invented).toBeLessThan(0.03 * after.water)
      expect(after.missing).toBeLessThan(before.missing)
      expect(after.invented + after.missing).toBeLessThan(0.8 * (before.invented + before.missing))
    },
  )
})
