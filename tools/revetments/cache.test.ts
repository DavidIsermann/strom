import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import * as THREE from 'three'
import { columns, decodeStrip, groundSampler, rows } from '../../src/fernrelief/field'
import * as course from '../../src/long-course'
import { createRevetments } from '../../src/revetments'
import { beds, exposedAxis, type Ground } from '../../src/revetments/profiles'
import { axes } from '../../src/revetments/sites'
import { fairway } from '../../src/riverlife/navigation'
import { Path, offset } from '../../src/world/path'

const cache = process.env.FERNRELIEF_CACHE
const track = new Path(course.route)

// Match the real cockpit at 24.355 km and test occlusion against fernrelief.
function sightLines(ground: Ground) {
  const eye = offset(track.at(24355.28, 5), 0, 1.57)
  const aim = offset(track.at(24370, 5), 0, 1.08)
  const camera = new THREE.PerspectiveCamera(65, 16 / 9, 0.12, 4250)
  camera.position.copy(eye)
  camera.lookAt(aim.x, aim.y, aim.z)
  camera.updateMatrixWorld()
  return axes.filter(([id, ...points]) => {
    if (id < 115164931 || id > 115164935) return false
    const axis = exposedAxis(points, ground)
    const { x, z } = axis.position(axis.length - 4)
    const target = new THREE.Vector3(x, 0.75, z)
    const projected = target.clone().project(camera)
    if (Math.max(Math.abs(projected.x), Math.abs(projected.y), Math.abs(projected.z)) > 1) return false
    const distance = camera.position.distanceTo(target)
    for (let d = 0; d < distance; d++) {
      const p = camera.position.clone().lerp(target, d / distance)
      if (ground(p.x, p.z) > p.y) return false
    }
    return true
  }).length
}

function clearances(points: number[]) {
  // A local vertex index keeps the full 37 km pass cheap. Test 3D distance
  // on the track, so the two elevated water crossings remain valid.
  const key = (i: number, j: number) => i * 1000 + j
  const grid = new Map<number, THREE.Vector3[]>()
  const ferry = new Path(
    [
      [-2910.6, -7473.5],
      [-2913.7, -7495.5],
      [-3111.6, -7613],
      [-3150.9, -7614.4],
    ].map(([x, z]) => ({ x, z, y: 0 })),
    false,
  )
  let crossing = Infinity
  for (let i = 0; i < points.length; i += 3) {
    const p = new THREE.Vector3().fromArray(points, i)
    crossing = Math.min(crossing, ferry.project(p).separation)
    const k = key(Math.floor(p.x / 32), Math.floor(p.z / 32))
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k)!.push(p)
  }
  function nearby(x: number, z: number, r: number, probe: (p: THREE.Vector3) => void) {
    for (let j = Math.floor((z - r) / 32); j <= Math.floor((z + r) / 32); j++) {
      for (let i = Math.floor((x - r) / 32); i <= Math.floor((x + r) / 32); i++)
        grid.get(key(i, j))?.forEach(probe)
    }
  }
  let road = Infinity
  const segment = new THREE.Line3(),
    nearest = new THREE.Vector3()
  for (let i = 0; i < course.route.length; i++) {
    const a = course.route[i]
    segment.start.copy(a)
    segment.end.copy(course.route[(i + 1) % course.route.length])
    nearby(a.x, a.z, 15, (p) => {
      road = Math.min(road, segment.closestPointToPoint(p, true, nearest).distanceTo(p))
    })
  }
  const ships = [true, false].map((direction) => {
    let clearance = Infinity
    const lane = fairway(course, direction)
    for (let s = 110; s < lane.length - 110; s += 4) {
      const { x, z, yaw } = lane.pose(s, 110)
      const dx = Math.sin(yaw),
        dz = Math.cos(yaw)
      nearby(x, z, 135, (p) => {
        const along = (p.x - x) * dx + (p.z - z) * dz
        const across = (p.x - x) * dz - (p.z - z) * dx
        const gap = across ** 2 + Math.max(0, Math.abs(along) - 55) ** 2
        clearance = Math.min(clearance, gap)
      })
    }
    return Math.sqrt(clearance) - 6
  })
  return { road, crossing, ships }
}

it.skipIf(!cache)(
  'fits the actual relief, camera, fairways and lap budget',
  () => {
    const tiles = [0, 1, 2, 3].flatMap((i) =>
      decodeStrip(gunzipSync(readFileSync(join(cache!, i + '.bin'))), i),
    )
    const ground = groundSampler({ tiles, width: columns, depth: rows })
    const grid = beds(course, ground)
    let length = 0,
      root = Infinity,
      tip = -Infinity
    for (const [, ...points] of axes) {
      const axis = exposedAxis(points, ground)
      const a = axis.position(0),
        b = axis.position(axis.length)
      root = Math.min(root, ground(a.x, a.z))
      tip = Math.max(tip, ground(b.x, b.z))
      length += axis.length
    }
    expect(root).toBeGreaterThan(0.1)
    expect(tip).toBeLessThan(-0.25)
    const visible = sightLines(ground)
    expect(visible).toBeGreaterThanOrEqual(3)
    for (const indices of [grid.indices, grid.far]) {
      let min = Infinity
      const p = grid.positions
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3,
          b = indices[i + 1] * 3,
          c = indices[i + 2] * 3
        min = Math.min(
          min,
          (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]),
        )
      }
      expect(min).toBeGreaterThan(0)
    }
    const margins = clearances(grid.positions)
    expect(margins.road).toBeGreaterThan(5)
    expect(margins.crossing).toBeGreaterThan(65)
    expect(Math.min(...margins.ships)).toBeGreaterThan(7)
    const stage = createRevetments(course, ground)
    const [bed, blocks, foam] = stage.root.children as [THREE.Mesh, THREE.InstancedMesh, THREE.Mesh]
    const triangles: number[] = []
    const stone = new THREE.Vector3(),
      nearest = new THREE.Vector3()
    const segment = new THREE.Line3()
    let stoneGap = Infinity
    let calls = 0
    for (let i = 0; i < course.route.length; i += 2) {
      const p = course.route[i]
      stage.update(p.x, p.z, i)
      // Include both intervening 4 m road segments for every local stone.
      // 1.4 m bounds the largest stone after shader displacement and tilt.
      for (let j = i; j < Math.min(course.route.length, i + 2); j++) {
        segment.start.copy(course.route[j])
        segment.end.copy(course.route[(j + 1) % course.route.length])
        for (let k = 0; k < blocks.count; k++) {
          stone.fromArray(blocks.instanceMatrix.array, k * 16 + 12)
          segment.closestPointToPoint(stone, true, nearest)
          stoneGap = Math.min(stoneGap, nearest.distanceTo(stone) - 1.4)
        }
      }
      calls += stage.root.children.filter((c) => c.visible).length
      triangles.push(
        (bed.geometry.drawRange.count +
          blocks.count * blocks.geometry.index!.count +
          foam.geometry.drawRange.count) /
          3,
      )
    }
    triangles.sort((a, b) => a - b)
    const q = (fraction: number) => triangles[Math.floor(fraction * (triangles.length - 1))]
    console.log({
      root,
      tip,
      length,
      visible,
      ...margins,
      stoneGap,
      samples: triangles.length,
      calls: calls / triangles.length,
      median: q(0.5),
      p95: q(0.95),
      peak: q(1),
    })
    expect(stoneGap).toBeGreaterThan(4)
    expect(q(0.95)).toBeLessThan(16000)
    expect(q(1)).toBeLessThan(26000)
    stage.dispose()
  },
  30000,
)
