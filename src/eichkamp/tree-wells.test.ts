import { describe, expect, it } from 'vitest'
import { sections } from '../havel-course'
import { plan, type Tree } from '../grunewald/plan'
import { circuits } from '../world/course'
import { havelSites } from '../world/havelSites'
import { data, streetLevel, track } from './pavement'
import streets from './streets.json'
import { streetTrees, treeWells } from './tree-wells'

describe('Berliner Baumscheiben', () => {
  it('handles a paving island, its hole, exact vertices and a negative row', () => {
    const tree = (x: number, z: number, species: Tree['species'] = 'B'): Tree => ({
      x,
      y: 2,
      z,
      species,
      diameter: 0.35,
      height: 10,
    })
    // 6 x 6 m of slabs with an unpaved 2 x 2 m centre, delta-encoded
    // continuously across the two closed polygons.
    const outer = [-60, -60, 120, 0, 0, 120, -120, 0]
    const hole = [40, -80, 0, 40, 40, 0, 0, -40]
    const source = [tree(0, 0), tree(-2, -2), tree(0, -3), tree(0, 3), tree(2, 1.5, 'S')]
    const result = streetTrees(source, {
      sidewalk: [[[outer, hole], []]],
      asphalt: [],
      motorway: [],
      mosaic: [],
    })
    expect(result.wells.map((w) => w.tree)).toEqual([source[1], source[2]])
    expect(result.trees).toEqual(source.slice(0, 4))
    expect(source).toHaveLength(5)
  })
  it('fits the actual kerbs outside both gutters and the four traffic paths', async () => {
    const course = circuits.havel,
      ground = () => 10
    const woods = await plan(course, sections, ground, havelSites(course, ground).trees)
    const { trees, wells } = streetTrees(woods, data)
    expect(wells.filter((w) => w.street).length).toBeGreaterThan(60)
    expect(wells.filter((w) => !w.street).length).toBeGreaterThan(320)
    expect(wells.some((w) => w.street && w.tree.x === 1312 && w.tree.z === -729.5)).toBe(true)
    expect(wells.every((w) => w.tree.species !== 'S')).toBe(true)
    expect(woods.length).toBeGreaterThan(trees.length)
    const level = streetLevel(course, ground)
    const paths = streets.paths.map(track)
    let room = Infinity,
      traffic = Infinity
    for (const well of wells) {
      const p = course.at(course.project(well.tree).distance)
      treeWells([well], course, level, (a, b, c, d, kind) => {
        if (kind !== 7) return
        for (const v of [a, b, c, d]) {
          const r = (v.z - p.z) * p.dx - (v.x - p.x) * p.dz
          room = Math.min(room, r > 0 ? r - 2.33 : -r - 3.83)
          paths.forEach((lane, i) => {
            traffic = Math.min(traffic, lane.project(v).separation - [5.05, 3.54, 2.1, 2.1][i])
          })
        }
      })
    }
    expect(room).toBeGreaterThan(0.07)
    expect(traffic).toBeGreaterThan(1)
  })
})
