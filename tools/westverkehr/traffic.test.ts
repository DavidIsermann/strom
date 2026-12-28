import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3, type BufferGeometry } from 'three'
import { expect, it } from 'vitest'
import { createEichkamp } from '../../src/eichkamp'
import { cars, coachwork } from '../../src/eichkamp/coachwork'
import survey from '../../src/eichkamp/streets.json'
import { circuits } from '../../src/world/course'
import { offset } from '../../src/world/path'
import { groundFor } from '../encounters/ground'

const course = circuits.havel

// Measure the midpoint of the two edges of the lowest tread from the index
// range in use. A disconnected wheel, wrong tag or LOD cannot pass by simply
// reproducing the constants used to compute the suspension.
function contacts(g: BufferGeometry, start: number, count: number) {
  const patches = Array.from({ length: 4 }, () => new Box3())
  const { position, finish } = g.attributes
  const p = new Vector3()
  for (let i = start; i < start + count; i++) {
    const j = g.index!.getX(i)
    const wheel = finish.getX(j) - 4
    if (wheel < 0 || position.getY(j) > 0) continue
    patches[wheel].expandByPoint(p.fromBufferAttribute(position, j))
  }
  return patches.map((patch) => {
    expect(patch.getSize(p).x).toBeGreaterThan(0.16)
    return patch.getCenter(new Vector3())
  })
}

it('keeps all three envelopes, wheel locations and the close and distant geometry budgets', () => {
  const envelopes = [
    [1.01, 1.431, 2.127, 2.103],
    [1.01, 1.621, 2.127, 2.273],
    [1.075, 1.981, 2.407, 2.453],
  ]
  for (const [i, body] of cars.entries()) {
    const geometry = coachwork(body)
    const { distantCount, shadowStart } = geometry.userData
    geometry.computeBoundingBox()
    const [width, height, front, rear] = envelopes[i]
    const hull = new Box3(new Vector3(-width, -0.013, -front), new Vector3(width, height, rear))
    expect(hull.containsBox(geometry.boundingBox!)).toBe(true)
    const far = contacts(geometry, 0, distantCount)
    const close = contacts(geometry, distantCount, shadowStart - distantCount)
    expect(close).toEqual(far)
    expect(distantCount / 3).toBeLessThan(1100)
    expect((shadowStart - distantCount) / 3).toBeLessThan(2500)
    expect((geometry.index!.count - shadowStart) / 3).toBe(44)
    geometry.dispose()
  }
})

it('fits the visible pavement, preserves surveyed parking and shares the contact draw', async () => {
  const stage = createEichkamp(course, await groundFor(course))
  try {
    const plots = stage.root.children.filter(
      (m): m is Mesh => m instanceof Mesh && m.name === 'Eichkamp · Straßenraum',
    )
    const instances = stage.root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
    const fleet = instances.filter((m) => /^Eichkamp · (Verkehr|Parkbucht)$/.test(m.name))
    expect(fleet).toHaveLength(6)
    expect(new Set(fleet.map((m) => m.material)).size).toBe(2)
    expect(instances).toHaveLength(7)
    const shadow = instances.find((m) => m.name === 'Eichkamp · Reifenaufstand')!
    expect(shadow.castShadow).toBe(false)
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1.8)
    const m = new Matrix4(),
      pt = new Vector3()
    const stationary = new Set<number>()
    const footprints = fleet.map(({ geometry: g }) => contacts(g, 0, g.userData.distantCount))
    const bays = survey.spaces.map(([s, r]) => ({ s, ...offset(course.at(s), r) }))
    let maxTilt = 0,
      moving = 0,
      lowest = Infinity,
      highest = -Infinity
    for (let s = 16150; s < course.length + 200; s += 60) {
      const { x, z } = course.position(s)
      stage.update(x, z, 24 + s / 7)
      if (!stage.root.visible) continue
      // Exclude the painted markings and the tree wells from the independent
      // downward ray. Leave the entire street mesh in the test.
      for (const p of plots) p.geometry.setDrawRange(0, p.geometry.userData.distantCount)
      for (const [index, mesh] of fleet.entries()) {
        const travel = mesh.geometry.attributes.travel
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m)
          const e = m.elements
          if (Math.hypot(e[12] - x, e[14] - z) > 110) continue
          if (mesh.name.endsWith('Parkbucht')) {
            const bay = bays.find((b) => Math.hypot(e[12] - b.x, e[14] - b.z) < 0.001)
            if (!bay) throw Error('Parking outside a surveyed bay')
            if (stationary.has(bay.s)) continue
            stationary.add(bay.s)
            if (bay.s === 17346.7 || bay.s === 17354.4) maxTilt = Math.max(maxTilt, Math.abs(e[1]))
          } else moving++
          for (const [j, point] of footprints[index].entries()) {
            pt.copy(point)
            pt.y += travel.getComponent(i, j)
            pt.applyMatrix4(m)
            ray.ray.origin.copy(pt).y += 0.9
            const hit = ray.intersectObjects(plots)[0]
            if (!hit) throw Error('No pavement under ' + mesh.name + ' near ' + s)
            const gap = pt.y - hit.point.y
            lowest = Math.min(lowest, gap)
            highest = Math.max(highest, gap)
          }
        }
      }
    }
    console.info('Wheel contact in metres', {
      parked: stationary.size,
      moving,
      lowest,
      highest,
      maxTilt,
    })
    expect(stationary.size).toBeGreaterThan(0)
    if (process.env.STROM_ASSETS) {
      expect(stationary.size).toBe(98)
      expect(stationary.has(17346.7) && stationary.has(17354.4)).toBe(true)
      expect(maxTilt).toBeLessThan(0.035)
      expect(moving).toBeGreaterThan(150)
    }
    expect(highest).toBeLessThan(0.002)
    expect(lowest).toBeGreaterThan(-0.017)
  } finally {
    stage.dispose()
  }
}, 30000)
