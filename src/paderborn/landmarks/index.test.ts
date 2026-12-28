import { Mesh, type MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { circuits } from '../../world/course'
import { buildings } from '../buildings.json'
import { createField } from '../field'
import { castle } from './hamborn'
import { replaced } from '../town'
import { createLandmarks, exclusions, ranges } from './index'
import { shells } from './shell'
import { tower } from './dom'

const course = circuits.haxterberg
const field = createField(course)
const stage = createLandmarks(course, field)
const meshes = stage.root.children as Mesh[]
const find = (name: string) => meshes.find((mesh) => mesh.name.includes(name))!
afterAll(() => stage.dispose())

/** Height of the first surface below the sky. */
function above(x: number, z: number) {
  stage.update(x, z, 0)
  const ray = new Raycaster(new Vector3(x, 300, z), new Vector3(0, -1, 0))
  return ray.intersectObjects(meshes, false)[0]?.point.y ?? NaN
}

describe('Wahrzeichen von Paderborn', () => {
  it('puts every tower where the DOM1 shows it', () => {
    // Highest DOM1 cell of each tower. A 1 m grid may miss a slender tip by a few metres.
    for (const [x, z, peak, slack] of [
      [229.5, 464, 101.8, 2.5],
      [291, 549.5, 61, 1.5],
      [591, 470.8, 70, 2.5],
      [-451.6, 848.1, 74.7, 4.5],
      [-3762.5, 4206.7, 60.9, 1.5],
      [-2042.6, 6093.4, 68, 2],
      [-2031.7, 6093.4, 68.3, 2],
      [-1683.3, 7157, 67.3, 1],
      [1318.5, 6747.3, 109.5, 3],
      [1350.2, 6745.9, 108.8, 3],
    ]) {
      const top = above(x + 0.55, z + 0.5)
      expect(top, `${x}/${z}`).toBeGreaterThan(peak - 2.6)
      expect(top, `${x}/${z}`).toBeLessThan(peak + slack)
    }
  })

  it('keeps ridges and the canopy at their surveyed level', () => {
    // Nave, cathedral transept side, Gaukirche, Schloß wings, portal canopy.
    for (const [x, z, y] of [
      [262, 461.4, 46.5],
      [1326, 6766, 105.9],
      [1345, 6753.5, 106],
      [1334.4, 6766.4, castle.canopy.top],
    ])
      expect(Math.abs(above(x, z) - y), `${x}/${z}`).toBeLessThan(0.8)
    expect(tower.helmTip - tower.gableTop).toBeGreaterThan(29)
  })

  it('replaces the houses below the models and leaves their neighbours', () => {
    const near = (row: number[], site: { x: number; z: number }) =>
      Math.hypot(row[4] / 10 - site.x, row[5] / 10 - site.z) < 75
    const removed = buildings.filter((row) => replaced(row, exclusions))
    for (const [name, site] of Object.entries(shells))
      expect(
        removed.some((row) => near(row, site)),
        name,
      ).toBe(true)
    expect(removed.every((row) => Object.values(shells).some((site) => near(row, site)))).toBe(true)
    expect(removed).toHaveLength(78)
    for (const { x, z, circles } of Object.values(shells))
      for (const [u, v] of circles) expect(Math.hypot(u - x, v - z)).toBeLessThan(75)
  })

  it('draws ornament only near by and nothing out of sight', () => {
    for (const mesh of meshes) {
      const { center } = mesh.geometry.boundingSphere!
      const counts = [0, 200, 600].map((d) => {
        stage.update(center.x + d, center.z, 0)
        return mesh.geometry.drawRange.count
      })
      expect(counts[0], mesh.name).toBeGreaterThanOrEqual(counts[1])
      expect(counts[1], mesh.name).toBeGreaterThanOrEqual(counts[2])
      expect(counts[0]).toBe(mesh.geometry.index!.count)
      stage.update(center.x + ranges.tower[2] + 1, center.z, 0)
      expect(mesh.visible).toBe(false)
      expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
    }
  })

  it('stays within the budget at every metre of the ride', () => {
    let triangles = 0,
      calls = 0
    for (let s = 0; s < course.length; s += 20) {
      const p = course.at(s)
      stage.update(p.x, p.z, 0)
      const shown = meshes.filter((mesh) => mesh.visible)
      calls = Math.max(calls, shown.length)
      triangles = Math.max(
        triangles,
        shown.reduce((n, mesh) => n + mesh.geometry.drawRange.count / 3, 0),
      )
    }
    expect(calls).toBeLessThanOrEqual(10)
    expect(triangles).toBeLessThan(60_000)
  })

  it('shares one material and releases it', () => {
    const material = find('Hoher Dom').material as MeshStandardMaterial
    expect(new Set(meshes.map((mesh) => mesh.material)).size).toBe(1)
    const other = createLandmarks(course, field)
    const freed = vi.fn()
    for (const mesh of other.root.children as Mesh[]) mesh.geometry.addEventListener('dispose', freed)
    const own = (other.root.children[0] as Mesh).material as MeshStandardMaterial
    own.addEventListener('dispose', freed)
    const total = other.root.children.length + 1
    other.dispose()
    expect(freed).toHaveBeenCalledTimes(total)
    expect(material).not.toBe(own)
  })
})
