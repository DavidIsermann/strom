import { DoubleSide, Group, MeshStandardMaterial } from 'three'
import type { Face } from '../../portraits'
import { createPeople, type Pedestrian } from '../../promenade-people'
import { hound } from '../../rheinpark/hound'
import type { Patch } from '../../rheinpark/sites'
import type { Circuit } from '../../world/course'
import type { XYZ } from '../../world/path'
import type { Stage } from '../../world/renderer'
import type { Level } from './level'
import data from './life.json'
import { ranges } from './ranges'

const rad = Math.PI / 180

/** Walks, runs, chats and people on benches from life.json, feet on the drawn ground. */
export function plan(level: Level) {
  const people: Pedestrian[] = []
  const place = (x: number, z: number) => ({ x: x / 100, z: z / 100, y: level(x / 100, z / 100) })
  for (const [action, , ...n] of data.people as [string, number, ...number[]][]) {
    const start = place(n[0], n[1])
    if (action === 's' || action === 'b') {
      people.push({ ...start, heading: n[2] * rad, action: action === 's' ? 'stand' : 'sit' })
      continue
    }
    const path: XYZ[] = [start]
    // Extra points where the ground bends between two of the surveyed ones.
    const walk = (b: XYZ) => {
      const a = path.at(-1)!
      const mid = place(50 * (a.x + b.x), 50 * (a.z + b.z))
      if (Math.abs(mid.y - (a.y + b.y) / 2) > 0.02 && Math.hypot(b.x - a.x, b.z - a.z) > 0.5) {
        walk(mid)
        walk(b)
      } else path.push(b)
    }
    for (let i = 2; i < n.length; i += 2) walk(place(n[i], n[i + 1]))
    const next = path[1]
    people.push({
      ...start,
      heading: Math.atan2(start.x - next.x, start.z - next.z),
      action: action === 'w' ? 'walk' : 'run',
      path,
    })
  }
  return people
}

/** Local frame of a dog, forward along -v. */
function site(level: Level, x10: number, z10: number, yaw: number): Patch {
  const x = x10 / 10,
    z = z10 / 10,
    y = level(x, z)
  const heading = yaw * rad
  const c = Math.cos(heading),
    s = Math.sin(heading)
  const world = (u: number, v: number) => ({ x: x + u * c + v * s, z: z - u * s + v * c })
  const floor = (u: number, v: number) => {
    const p = world(u, v)
    return level(p.x, p.z) - y
  }
  const guest = (u: number, v: number, angle: number): Pedestrian => ({
    ...world(u, v),
    y: y + floor(u, v),
    action: 'stand',
    heading: heading + angle,
  })
  return { x, y, z, heading, floor, guest }
}

export const dogs = (level: Level) =>
  (data.dogs as [number, number, number][]).map(([x, z, yaw]) => site(level, x, z, yaw))

export function createPassers(course: Circuit, level: Level, faces?: Face[]): Stage {
  const root = new Group()
  root.name = 'Paderborn · Menschen'
  const people = plan(level)
  const coat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, side: DoubleSide })
  coat.userData.roadLight = 'figure'
  const hounds = dogs(level).map((p) => {
    const dog = hound(p, people, coat)
    dog.mesh.name = 'Hund an der Leine'
    dog.mesh.position.set(p.x, p.y, p.z)
    dog.mesh.rotation.y = p.heading
    dog.mesh.receiveShadow = true
    root.add(dog.mesh)
    return dog
  })
  const crowd = createPeople(people, faces)
  crowd.root.name = 'Paderborn · Passanten'
  root.add(crowd.root)
  function update(x: number, z: number, seconds: number) {
    crowd.update(x, z, seconds)
    for (const dog of hounds) {
      const { mesh } = dog
      const d = Math.hypot(mesh.position.x - x, mesh.position.z - z)
      mesh.visible = d < ranges.dogs
      if (!mesh.visible) continue
      mesh.castShadow = d < ranges.dogShadow
      dog.pose(seconds)
    }
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    dispose() {
      root.removeFromParent()
      crowd.dispose()
      for (const { mesh } of hounds) {
        mesh.skeleton.dispose()
        mesh.geometry.dispose()
      }
      coat.dispose()
      root.clear()
    },
  }
}
