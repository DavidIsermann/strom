import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three'
import { describe, expect, it } from 'vitest'
import { axes } from '../revetments/sites'
import { fairway, ferryStation } from '../riverlife/navigation'
import { rhineCircuits as circuits, type Circuit } from '../world/course'
import { clamp, horizontal, offset, Path } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { flight, reaches } from './flight'
import { gullGeometry, plumage } from './gull'
import { createBirds } from './index'

const courses = Object.values(circuits)

describe('Rhine gulls', () => {
  it('keeps the complete flight corridor over water, away from roads, bridges and the ferry', () => {
    for (const course of courses) {
      const { eastBank, westBank, bridges } = course.geography
      const banks = [new Path(eastBank, false), new Path(westBank, false)]
      const spans = bridges.map((b) => new Path(b.points, false))
      for (const site of reaches(course)) {
        // The entire orbit fits inside a capsule around the 186 m centre
        // line. Include 7.1 m drift, 1 m for the bird and 1 m sample error.
        const margin = 30 + 7.1 + 1 + 1
        let shore = Infinity,
          road = Infinity,
          bridge = Infinity
        for (let d = -93; d <= 93; d += 2) {
          const p = offset(site, site.side * (site.offshore + 30), 0, d)
          for (const bank of banks) shore = Math.min(shore, bank.project(p).separation)
          for (const span of spans) bridge = Math.min(bridge, span.project(p).separation)
          road = Math.min(road, course.project(p).separation)
        }
        const mid = offset(site, site.side * (site.offshore + 30))
        const [east, west] = banks.map((bank) => {
          const p = bank.at(bank.project(mid).distance)
          return (mid.z - p.z) * p.dx - (mid.x - p.x) * p.dz
        })
        expect(east).toBeGreaterThan(0)
        expect(west).toBeLessThan(0)
        expect(shore - margin).toBeGreaterThan(4)
        expect(road - margin).toBeGreaterThan(10)
        expect(bridge - margin).toBeGreaterThan(140)
        expect(horizontal(mid, { ...ferryStation, y: 0 })).toBeGreaterThan(500)
      }
    }
  })

  it('regroups in flight and alternates powered climbs and gliding above the 10 m masts', () => {
    let slow = Infinity,
      fast = 0,
      low = Infinity,
      spacing = Infinity,
      compact = Infinity,
      spread = 0,
      radius = 0
    const points = Array.from({ length: 6 }, () => new Vector3())
    const next = new Vector3()
    let power = 0,
      glide = 0
    for (const c of [circuits.north, circuits.long])
      for (const site of reaches(c)) {
        const mid = offset(site, site.side * (site.offshore + 30))
        for (let t = 0; t < 270; t += 0.25) {
          for (let i = 0; i < site.birds; i++) {
            const p = points[i]
            const effort = flight(site, i, t, p)
            flight(site, i, t + 0.02, next)
            const speed = p.distanceTo(next) / 0.02
            const x = p.x - mid.x,
              z = p.z - mid.z
            const d = clamp(x * site.dx + z * site.dz, -93, 93)
            radius = Math.max(radius, Math.hypot(x - d * site.dx, z - d * site.dz))
            slow = Math.min(slow, speed)
            fast = Math.max(fast, speed)
            low = Math.min(low, p.y)
            if (effort > 0.95 && next.y > p.y) power++
            if (effort === 0 && next.y < p.y) glide++
            for (let j = 0; j < i; j++) spacing = Math.min(spacing, p.distanceTo(points[j]))
          }
          const gap = points[0].distanceTo(points[2])
          compact = Math.min(compact, gap)
          spread = Math.max(spread, gap)
        }
      }
    expect(radius).toBeLessThanOrEqual(37.1)
    expect(slow).toBeGreaterThan(5)
    expect(fast).toBeLessThan(19)
    expect(low - 1).toBeGreaterThan(11.5)
    expect(spacing).toBeGreaterThan(3)
    expect(compact).toBeLessThan(25)
    expect(spread).toBeGreaterThan(75)
    expect(power).toBeGreaterThan(100)
    expect(glide).toBeGreaterThan(power * 2)
  })

  it('has a full-span glide, a folding recovery stroke and finite pose normals', () => {
    const geo = gullGeometry()
    const pose = new Mesh(geo, new MeshBasicMaterial())
    const p = new Vector3()
    const rest = geo.attributes.position
    let tip = 0,
      height = -Infinity,
      depth = Infinity,
      radius = 0
    for (let i = 1; i < rest.count; i++) if (rest.getX(i) > rest.getX(tip)) tip = i
    expect(2 * rest.getX(tip)).toBeGreaterThan(1.34)
    expect(2 * rest.getX(tip)).toBeLessThan(1.48)
    let shortest = Infinity
    for (let i = 0; i < 48; i++) {
      plumage(pose, i / 48, 1, 0)
      pose.getVertexPosition(tip, p)
      shortest = Math.min(shortest, p.x)
      height = Math.max(height, p.y)
      depth = Math.min(depth, p.y)
      for (let j = 0; j < rest.count; j++)
        radius = Math.max(radius, pose.getVertexPosition(j, p).length())
    }
    for (const n of geo.morphAttributes.normal!) expect(n.array.every(Number.isFinite)).toBe(true)
    geo.computeBoundingBox()
    const length = geo.boundingBox!.max.z - geo.boundingBox!.min.z
    expect(length).toBeGreaterThan(0.54)
    expect(length).toBeLessThan(0.65)
    expect(radius).toBeLessThan(0.9)
    expect(height - depth).toBeGreaterThan(0.75)
    expect(shortest).toBeLessThan(0.5)
    geo.dispose()
    pose.material.dispose()
  })
})

function visible(course: Circuit, distance: number, t: number) {
  const part = createBirds(course)
  const { x, z } = course.position(distance)
  part.update(x, z, t)
  const flock = part.root.getObjectByName('Möwen') as InstancedMesh
  const { eye, target, fov } = rideCamera(course, distance, 'chase')
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.12, 4250)
  camera.position.copy(eye)
  camera.lookAt(target.x, target.y, target.z)
  camera.updateMatrixWorld()
  let count = 0
  const m = new Matrix4()
  for (let i = 0; i < flock.count; i++) {
    flock.getMatrixAt(i, m)
    const p = new Vector3().setFromMatrixPosition(m)
    if (p.distanceTo(camera.position) > 128) continue
    p.project(camera)
    if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) < 1) count++
  }
  part.dispose()
  return count
}

describe('bird stage', () => {
  it('places the opening pass and riverside encounters in the actual chase frustum', () => {
    for (const course of [circuits.city, circuits.north]) {
      expect(visible(course, 0, 0)).toBe(3)
      expect(visible(course, 100, 12.5)).toBe(3)
      expect(visible(course, 520, 65)).toBeGreaterThan(0)
    }
    expect(visible(circuits.north, 7615, 59)).toBeGreaterThan(0)
    expect(visible(circuits.long, 24090, 2)).toBeGreaterThan(1)
  })

  it('uses the absolute clock after jumps, culls inland and releases all batches', () => {
    for (const c of courses) {
      const stage = createBirds(c)
      const scene = new Group().add(stage.root)
      const flock = stage.root.getObjectByName('Möwen') as InstancedMesh
      const site = reaches(c)[0]
      function frame(t: number) {
        stage.update(site.x, site.z, t)
        return [Array.from(flock.instanceMatrix.array), Array.from(flock.morphTexture!.image.data!)]
      }
      const first = frame(5)
      const second = frame(5.18)
      expect(first[0]).not.toEqual(second[0])
      expect(first[1]).not.toEqual(second[1])
      stage.update(2000, 2000, 36000)
      expect(flock.visible).toBe(false)
      expect(frame(5)).toEqual(first)
      let released = 0,
        resources = 0
      stage.root.traverse((node) => {
        if (!(node instanceof InstancedMesh)) return
        for (const resource of [node, node.geometry, node.material]) {
          resource.addEventListener('dispose', () => released++)
          resources++
        }
      })
      stage.dispose()
      expect(flock.morphTexture).toBeNull()
      expect(released).toBe(resources)
      expect(scene.children).toHaveLength(0)
    }
  })

  it('fits a single flight batch or two water-level batches on all rides', () => {
    for (const course of courses) {
      const stage = createBirds(course)
      let peak = 0,
        calls = 0,
        active = 0
      for (const [i, p] of course.points.entries()) {
        stage.update(p.x, p.z, i * 0.52)
        let visible = 0,
          triangles = 0
        stage.root.traverseVisible((obj) => {
          if (!(obj instanceof InstancedMesh)) return
          if (obj.count > obj.instanceMatrix.count) throw new RangeError('Bird instance overflow')
          visible++
          triangles += (obj.geometry.index!.count * obj.count) / 3
        })
        if (visible) active++
        calls = Math.max(calls, visible)
        peak = Math.max(peak, triangles)
      }
      expect(peak).toBeLessThan(12000)
      expect(calls).toBe(course.id === 'long' ? 2 : 1)
      expect(active / course.points.length).toBeLessThan(0.35)
      stage.dispose()
    }
  })

  it('keeps both pairs between the groynes, inshore of all freight and on the water', () => {
    const c = circuits.long
    const stage = createBirds(c)
    const ducks = stage.root.getObjectByName('Stockenten')!
    const [pair, wake] = ducks.children as InstancedMesh[]
    const shore = new Path(c.geography.eastBank, false)
    const groynes = axes
      .filter(([id]) => id >= 115164931 && id <= 115164935)
      .map(
        ([, x, z, u, v]) =>
          new Path(
            [
              { x, y: 0, z },
              { x: u, y: 0, z: v },
            ],
            false,
          ),
      )
    const lanes = [false, true].map((up) => {
      const lane = fairway(c.geography, up)
      return new Path(
        Array.from({ length: Math.floor(lane.length / 8) }, (_, i) => ({
          ...lane.pose(8 * i, 110),
          y: 0,
        })),
        false,
      )
    })
    let bank = Infinity,
      stone = Infinity,
      ship = Infinity,
      gap = Infinity
    const m = new Matrix4()
    const p = [new Vector3(), new Vector3()]
    for (const distance of [24580, 25788]) {
      const site = c.position(distance)
      for (let t = 0; t < 125; t += 1) {
        stage.update(site.x, site.z, t)
        expect(ducks.visible).toBe(true)
        for (let i = 0; i < 2; i++) {
          pair.getMatrixAt(i, m)
          const q = p[i].setFromMatrixPosition(m)
          expect(Math.abs(q.y)).toBeLessThan(0.006)
          wake.getMatrixAt(i, m)
          expect(m.elements[13]).toBe(0)
          bank = Math.min(bank, shore.project(q).separation)
          for (const path of groynes) stone = Math.min(stone, path.project(q).separation)
          for (const path of lanes) ship = Math.min(ship, path.project(q).separation)
        }
        gap = Math.min(gap, p[0].distanceTo(p[1]))
      }
    }
    expect(bank).toBeGreaterThan(4)
    expect(stone).toBeGreaterThan(25)
    expect(ship - Math.hypot(55, 6)).toBeGreaterThan(15)
    expect(gap).toBeGreaterThan(0.8)
    stage.dispose()
  })
})
