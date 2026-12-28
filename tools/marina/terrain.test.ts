import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Box3, Mesh, MeshBasicMaterial, Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { afloat, harbour, origin, site, type Ground } from '../../src/marina/layout'
import { groundSampler, decodeField } from '../../src/terrain/field'
import { north, rhine, blendWidth } from '../../src/terrain/grid'
import { buildMesh } from '../../src/terrain/mesh'
import { createMarina } from '../../src/marina'
import { rideCamera, type CameraView } from '../../src/world/rideCamera'
import { circuits, type Circuit } from '../../src/world/course'
import { clamp } from '../../src/world/path'

const groups = harbour().map((g) =>
  [...g.floats, ...g.boats].map((f) => {
    const w = ('length' in f ? f.length + 0.7 : f.width) / 2
    const d = ('beam' in f ? f.beam + 0.4 : f.depth) / 2
    return new Box3(new Vector3(f.u - w, -0.61, f.v - d), new Vector3(f.u + w, 24, f.v + d))
  }),
)

// Reproduce terrain/material's per-vertex collapse before checking intersections.
// The sampler alone describes the finest one-metre surface, even far away.
function aboveBed(mesh: Mesh, x: number, z: number, boxes: Box3[]) {
  const g = mesh.geometry,
    idx = g.index!
  const { position: p, terrainMorph: m } = g.attributes
  const tri = new Triangle()
  const bounds = new Box3()
  const area = new Box3()
  for (const box of boxes) area.union(box)
  function vertex(v: Vector3, i: number) {
    const j = idx.getX(i)
    const u = p.getX(j),
      w = p.getZ(j)
    const radius = m.getX(j)
    const t = radius ? clamp(1 + (Math.hypot(u - x, w - z) - radius) / blendWidth, 0, 1) : 0
    const y = p.getY(j) + m.getY(j) * 0.005 * t * t * (3 - 2 * t)
    const dx = u - origin.x,
      dz = w - origin.z
    return v.set(dx * Math.sqrt(0.75) - dz * 0.5, y, -dx * 0.5 - dz * Math.sqrt(0.75))
  }
  for (let i = g.drawRange.start; i < g.drawRange.start + g.drawRange.count; i += 3) {
    const a = vertex(tri.a, i),
      b = vertex(tri.b, i + 1),
      c = vertex(tri.c, i + 2)
    if (Math.max(a.y, b.y, c.y) < area.min.y) continue
    bounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
    if (!bounds.intersectsBox(area)) continue
    for (const box of boxes) {
      if (bounds.intersectsBox(box) && box.intersectsTriangle(tri))
        throw Error('Terrain enters berth ' + JSON.stringify({ x, z, box, tri }))
    }
  }
}

// Count unobstructed terrain sight lines, independently of occlusion by
// other boats, foliage and the rider. Match the regular 16:9 camera.
function sightLines(course: Circuit, ground: Ground, s: number, view: CameraView) {
  const { eye, target, fov } = rideCamera(course, s, view)
  const angle = Math.atan2(target.z - eye.z, target.x - eye.x)
  const half = Math.atan((Math.tan((fov * Math.PI) / 360) * 16) / 9)
  return harbour()
    .flatMap((g) => g.boats)
    .filter((boat) => {
      const p = site(boat.u, boat.v)
      const dx = p.x - eye.x,
        dz = p.z - eye.z
      if (Math.cos(angle - Math.atan2(dz, dx)) < Math.cos(half)) return false
      const length = Math.hypot(dx, dz)
      for (let d = 0.4; d < length; d += 0.4) {
        const t = d / length
        if (ground(eye.x + dx * t, eye.z + dz * t) > eye.y + (1.5 - eye.y) * t) return false
      }
      return true
    }).length
}

describe.runIf(process.env.MARINA_TERRAIN === '1')('Handelshafen · local DGM1 cache', () => {
  it.each([
    ['city', rhine],
    ['north', north],
  ] as const)(
    'clears both the height field and the morphed %s mesh',
    (id, grid) => {
      const course = circuits[id]
      const { heights } = decodeField(gunzipSync(readFileSync('public/terrain/' + grid.file)), grid)
      const ground = groundSampler(heights, grid)
      const layout = harbour()
      for (const group of layout) expect(afloat(group, ground), group.name).toBe(true)
      expect(sightLines(course, ground, 1545, 'chase')).toBeGreaterThanOrEqual(7)
      expect(sightLines(course, ground, 1640, 'chase')).toBeGreaterThanOrEqual(12)
      expect(sightLines(course, ground, 1620, 'cockpit')).toBeGreaterThanOrEqual(20)
      const material = new MeshBasicMaterial()
      const marina = createMarina(course, ground)
      const fleets = layout.map((g) => marina.root.getObjectByName(g.name)!)
      const terrain = buildMesh(heights, material, grid, course.geography.route)
      try {
        for (let s = 950; s <= 2200; s += 5) {
          const { x, z } = course.at(s)
          marina.update(x, z, 0)
          const boxes = groups.flatMap((list, i) => (fleets[i].visible ? list : []))
          if (!boxes.length) continue
          terrain.update(x, z)
          for (const mesh of terrain.root.children) {
            if (!(mesh instanceof Mesh)) continue
            const box = mesh.geometry.boundingBox!
            if (box.max.x < -930 || box.min.x > -620 || box.max.z < 1300 || box.min.z > 1520) continue
            aboveBed(mesh, x, z, boxes)
          }
        }
      } finally {
        marina.dispose()
        terrain.dispose()
        material.dispose()
      }
    },
    90000,
  )
})
