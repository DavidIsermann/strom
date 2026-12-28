// Run explicitly with TERRAIN_CACHE pointing at a generated, uncommitted directory.
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import * as THREE from 'three'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { blendWidth, rebuildStep, rhine, north } from '../../src/terrain/grid'
import { buildMesh } from '../../src/terrain/mesh'
import { quayProfile } from '../../src/terrain/quay'

const cache = process.env.TERRAIN_CACHE

// Raycaster reads CPU vertices. Apply the same smoothstep as the vertex
// shader before intersecting them. Each full update rewrites the buffer.
function applyBlend(mesh, x, z) {
  const { position, terrainMorph } = mesh.root.children[0].geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const radius = terrainMorph.getX(i)
    if (!radius) continue
    const d = Math.hypot(position.getX(i)-x, position.getZ(i)-z)
    const t = Math.max(0, Math.min(1, (d-radius+blendWidth)/blendWidth))
    const offset = terrainMorph.getY(i)*.005*t*t*(3-2*t)
    position.setY(i, position.getY(i)+offset)
  }
}

it.skipIf(!cache).each([rhine, north])('fits ground lanes and leaves decks clear in $file', grid => {
  const course = JSON.parse(execFileSync('node', [
    'tools/terrain/course.mjs', process.env.COURSE || 'src/course',
  ]))
  const { eastBank, westBank } = course
  const route = grid === north ? course.northRoute : course.route
  const [approach, descent] = grid === north ? [2382, 2737] : [1398, 1718]
  const bytes = readFileSync(join(cache, grid.file))
  const { heights, rgba } = decodeField(gunzipSync(bytes), grid)
  const ground = groundSampler(heights, grid)
  let min = Infinity, max = 0, probes = 0, worstWall = 0
  for (let i = 0; i < route.length; i++) {
    const a = route[i], b = route[(i+1) % route.length]
    const len = Math.hypot(b.x-a.x, b.z-a.z)
    const nx = (b.z-a.z)/len, nz = (a.x-b.x)/len
    const airborne = (i >= 557 && i < 880) || (i >= approach && i < descent)
    for (let j = 0; j < 4; j++) {
      const t = j/4
      for (const d of [-3, -2, -1, 0, 1, 2, 3]) {
        const h = ground(a.x + (b.x-a.x)*t + nx*d, a.z + (b.z-a.z)*t + nz*d)
        const gap = a.y + (b.y-a.y)*t - h
        min = Math.min(min, gap)
        if (!airborne) {
          if (h <= 0) throw new Error('Flooded lane at route index ' + i)
          max = Math.max(max, gap)
        }
        probes++
      }
    }
    if (a.z >= 0 && a.z <= 1020 && nx > 0 && a.x > -300) {
      const { offset, top } = quayProfile(a.z)
      const upper = ground(a.x + (offset+2.6)*nx, a.z + (offset+2.6)*nz)
      worstWall = Math.max(worstWall, Math.abs(upper - top))
    }
  }
  expect(min).toBeGreaterThan(.12)
  expect(max).toBeLessThan(.20)
  expect(worstWall).toBeLessThan(.11)
  let wet = 0
  for (let i = 0; i < westBank.length; i++) {
    const x = (eastBank[i].x+westBank[i].x)*.5
    const z = (eastBank[i].z+westBank[i].z)*.5
    if (x >= grid.X + 10 && z >= grid.Z + 10) {
      if (ground(x,z) >= 0) throw new Error('Dry river at cross-section ' + i)
      wet++
    }
  }
  expect(wet).toBeGreaterThan(300)
  const material = new THREE.MeshLambertMaterial()
  const mesh = buildMesh(heights, material, grid, route)
  expect(mesh.root.children.length).toBeLessThan(30)
  const ray = new THREE.Raycaster()
  ray.ray.direction.set(0, -1, 0)
  const camera = new THREE.PerspectiveCamera(64, 16/9, .1, 1350)
  const frustum = new THREE.Frustum()
  const transform = new THREE.Matrix4()
  const updateTimes = []
  let peak = 0, peakVisible = 0, peakCalls = 0, rayCount = 0, closest = Infinity
  for (let i = 0; i < route.length; i += 8) {
    const { x, y, z } = route[i]
    const ahead = route[(i+7) % route.length]
    camera.position.set(x, y+2, z)
    camera.lookAt(ahead.x, ahead.y+1, ahead.z)
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const start = performance.now()
    mesh.update(x, z)
    updateTimes.push(performance.now()-start)
    let triangles = 0, visible = 0, calls = 0
    for (const child of mesh.root.children) {
      const count = child.geometry.drawRange.count / 3
      triangles += count
      if (frustum.intersectsObject(child)) {
        visible += count
        calls++
      }
    }
    peak = Math.max(peak, triangles)
    peakVisible = Math.max(peakVisible, visible)
    peakCalls = Math.max(peakCalls, calls)
    // Intersect the actual draw ranges including far LODs, independently of
    // ground(). A coarse plane through a hairpin can otherwise hide the road.
    if (i % 96 === 0) {
      applyBlend(mesh, x, z)
      for (const step of [0, 15, 40, 100]) {
        const a = route[(i+step) % route.length], b = route[(i+step+1) % route.length]
        const len = Math.hypot(b.x-a.x, b.z-a.z)
        for (const d of [-3, 0, 3]) {
          ray.ray.origin.set(a.x + (b.z-a.z)*d/len, 35, a.z - (b.x-a.x)*d/len)
          const hit = ray.intersectObject(mesh.root, true)[0]
          if (!hit) throw new Error('Mesh hole at ' + (i+step))
          closest = Math.min(closest, a.y-hit.point.y)
          rayCount++
        }
      }
    }
  }
  // Compare the same physical viewpoint immediately before and after
  // a topology rebuild. Include slopes, the quay and the waterline.
  const focus = route[36]
  const probe = () => {
    applyBlend(mesh, focus.x, focus.z)
    return Array.from({ length: 60 }, (_, i) => {
      const t = i*2.399963, r = 15 + i*2.7
      ray.ray.origin.set(focus.x + r*Math.cos(t), 35, focus.z + r*Math.sin(t))
      return ray.intersectObject(mesh.root, true)[0].point.y
    })
  }
  mesh.update(focus.x-rebuildStep, focus.z)
  const before = probe()
  mesh.update(focus.x, focus.z)
  const after = probe()
  const jump = Math.max(...before.map((y, i) => Math.abs(y-after[i])))
  expect(jump).toBeLessThan(.001)
  expect(closest).toBeGreaterThan(.12)
  expect(peak).toBeLessThan(120000)
  expect(peakCalls).toBeLessThan(30)
  const medianMs = updateTimes.sort((a,b) => a-b)[Math.floor(updateTimes.length/2)]
  const geometry = mesh.root.children[0].geometry
  const gpu = Object.values(geometry.attributes).reduce((sum, attr) => sum + attr.array.byteLength,
    geometry.index.array.byteLength) + (rgba.byteLength + 4*512*512*4)*4/3
  expect(gpu).toBeLessThan(110*1024*1024)
  console.log({ rayCount, closest, jump, probes, min, max, worstWall, wet,
    peak, peakVisible, peakCalls, medianMs, bytes: bytes.length, gpu })
  mesh.dispose()
  material.dispose()
}, 60_000)
