import * as THREE from 'three'
import { offset } from '../../world/path'
import type { stations, Side } from '../profile'
import { terraceEdge } from '../terraces'
import { wearingCourse } from './material'

type Profile = ReturnType<typeof stations>

// Service covers [metres from Burgplatz, metres right of the route]. Artistic
// placement along the built-up section. Keep the ironwork out of the steps.
const covers = [
  [-176, -1.7],
  [-108, -1.42],
  [-48, -1.58],
  [4.5, 1.65],
  [71.6, 1.75],
  [149.8, 1.38],
  [196.2, -1.16],
  [259.5, -1.2],
  [314, -1.37],
  [392.8, -1.21],
]

// The stair foot is fixed by staircase() in burgplatz.ts.
const apron = -3.72

// The approach from the north has negative distances. Keep them signed
// across station zero so the joints and repairs continue through the start.
export function pavingGeometry({ first, last, at }: Profile) {
  const pos: number[] = [],
    uv: number[] = [],
    margins: number[] = [],
    index: number[] = []
  for (let i = first; i < last; i++) {
    const a = at(i),
      b = at(i + 1)
    const front = terraceEdge(i)
    // Supply the same local origin on both sides when a cover straddles a joint.
    const cover = covers.find(([s]) => s >= a.p.distance - 1 && s <= b.p.distance + 1)
    const base = pos.length / 3

    function section(side: Side) {
      const { p, wall, rail, water } = side
      // The quay edge is surveyed separately and can be oblique to our
      // centreline. Keep that skew out of the ridden part of the surface.
      const river = rail + 0.36
      const foot = a.step && !a.site ? apron : front === undefined ? wall : front - 0.24
      for (const x of [wall - 0.06, apron, 3.72, river]) {
        const point = x === river ? water : offset(p, x)
        pos.push(point.x, p.y, point.z)
        uv.push(x, p.distance)
        margins.push(x - foot, river - x)
        if (cover) margins.push(x - cover[1], p.distance - cover[0])
        else margins.push(1, 1)
      }
    }
    section(a)
    section(b)
    for (let j = base; j < base + 3; j++) index.push(j, j + 1, j + 5, j + 5, j + 4, j)
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute('quay', new THREE.Float32BufferAttribute(margins, 4))
  geo.setIndex(index)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  return geo
}

export function lowerWalk(profile: Profile) {
  const floor = new THREE.Mesh(pavingGeometry(profile), wearingCourse())
  floor.name = 'Unteres Rheinwerft'
  floor.receiveShadow = true
  return floor
}
