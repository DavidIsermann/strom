import { Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh } from 'three'
import { cars as bodies, coachwork } from '../../eichkamp/coachwork'
import { lacquer } from '../../eichkamp/lacquer'
import { contactShadow, settle, suspension } from '../../eichkamp/tyreContact'
import type { Circuit } from '../../world/course'
import { seeded } from '../../world/path'
import type { Stage } from '../../world/renderer'
import type { Level } from './level'
import { cars as rows } from './life.json'
import { ranges } from './ranges'

// Silver, grey, black and white rule German streets, with a few blues and reds between them.
const paints = [
  0xb4b8ba, 0x8d9396, 0x55595c, 0x55595c, 0x22262a, 0x22262a, 0x1b1d20, 0xe6e5e0, 0xdedcd5, 0x2c4568,
  0x4a6a8c, 0x842a27, 0x6d665a, 0x3e5a4c,
]

export function parkedCars(level: Level) {
  const random = seeded(3380)
  return rows.map(([dx, dz, yaw]) => {
    const u = random()
    const a = (yaw * Math.PI) / 180
    const x = dx / 10,
      z = dz / 10
    const at = { x, z, y: level(x, z), dx: -Math.sin(a), dz: -Math.cos(a), distance: 0 }
    const model = u < 0.56 ? 0 : u < 0.92 ? 1 : 2
    const pose = settle(at, level, (x, z) => level(x, z), bodies[model], suspension())
    return { x, z, model, color: new Color(paints[Math.floor(random() * paints.length)]), pose }
  })
}

/** Kerbside cars from the pool of the Eichkamp. Plates carry strokes, no letters. */
export function createParking(course: Circuit, level: Level): Stage & { showAll(): void } {
  const root = new Group()
  root.name = 'Paderborn · Parkende Autos'
  const cars = parkedCars(level)
  const { m: material, dusk } = lacquer(false)
  const [close, far, touch] = ranges.cars
  const pools = bodies.map((body, model) => {
    const all = cars.filter((c) => c.model === model)
    return [true, false].map((near) => {
      const geometry = coachwork(body)
      const { distantCount, shadowStart } = geometry.userData as Record<string, number>
      const travel = new InstancedBufferAttribute(new Float32Array(4 * all.length), 4)
      travel.setUsage(DynamicDrawUsage)
      geometry.setAttribute('travel', travel)
      const mesh = new InstancedMesh(geometry, material, Math.max(1, all.length))
      mesh.name = 'Parkplätze · ' + body.kind + (near ? ' nah' : '')
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.castShadow = near
      mesh.setColorAt(0, new Color())
      mesh.count = 0
      const range = () =>
        near
          ? geometry.setDrawRange(distantCount, shadowStart - distantCount)
          : geometry.setDrawRange(0, distantCount)
      range()
      mesh.onBeforeShadow = () => geometry.setDrawRange(shadowStart, geometry.index!.count - shadowStart)
      mesh.onAfterShadow = range
      root.add(mesh)
      return { mesh, travel, geometry }
    })
  })
  const shadow = contactShadow(Math.max(1, cars.length))
  shadow.name = 'Parkplätze · Bodenkontakt'
  root.add(shadow)

  function fill(x: number, z: number, reach: number) {
    for (const pair of pools) for (const { mesh } of pair) mesh.count = 0
    shadow.count = 0
    for (const { x: u, z: v, model, color, pose } of cars) {
      const d = Math.hypot(u - x, v - z)
      if (d > reach) continue
      const { mesh, travel } = pools[model][d < close ? 0 : 1]
      mesh.setColorAt(mesh.count, color)
      mesh.setMatrixAt(mesh.count, pose.matrix)
      pose.travel.toArray(travel.array, mesh.count * 4)
      mesh.count++
      if (d < touch) shadow.setMatrixAt(shadow.count++, pose.shadow)
    }
    for (const { mesh, travel } of pools.flat()) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = travel.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    shadow.visible = shadow.count > 0
    shadow.instanceMatrix.needsUpdate = true
  }
  let lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number) {
    if (Math.hypot(x - lastX, z - lastZ) < 4) return
    lastX = x
    lastZ = z
    fill(x, z, far)
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk(active) {
      dusk.value = Number(active)
    },
    /** Every place at once, for the clearance check. */
    showAll: () => fill(0, 0, Infinity),
    dispose() {
      root.removeFromParent()
      for (const { mesh, geometry } of pools.flat()) {
        geometry.dispose()
        mesh.dispose()
      }
      shadow.geometry.dispose()
      ;[shadow.material].flat().forEach((m) => m.dispose())
      shadow.dispose()
      material.dispose()
      root.clear()
    },
  }
}
