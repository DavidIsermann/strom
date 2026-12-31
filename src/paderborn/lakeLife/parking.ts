import { Color, Group, InstancedBufferAttribute, InstancedMesh } from 'three'
import { cars as models, coachwork } from '../../eichkamp/coachwork'
import { lacquer } from '../../eichkamp/lacquer'
import { contactShadow, settle, suspension } from '../../eichkamp/tyreContact'
import { disposeGroup } from '../../world/geometry'
import { seeded } from '../../world/path'
import type { Stage } from '../../world/renderer'
import type { Field } from '../lakeField'
import { ranges } from '../life/ranges'
import { cars } from './sites.json'

const paints = [0xabb1b3, 0x596062, 0x303335, 0xdedfdc, 0x29466c, 0x843d35, 0x242729, 0x878887, 0x5e655a]
const NEAR_LIMIT = 7

export function parked(level: Field['ground']) {
  const random = seeded(7005)
  return cars.map(([east, south, angle]) => {
    const x = east / 10,
      z = south / 10,
      a = (angle * Math.PI) / 180
    const at = { x, z, y: level(x, z), dx: -Math.sin(a), dz: -Math.cos(a), distance: 0 }
    const u = random(),
      model = u < 0.56 ? 0 : u < 0.92 ? 1 : 2
    const pose = settle(at, level, level, models[model], suspension())
    const color = new Color(paints[Math.floor(random() * paints.length)])
    return { x, z, model, pose, color, d: Infinity }
  })
}

/** Only the nearest cars use detailed coachwork. In particular, a whole
 * row of bays faces the rider at the start on Maspernplatz. */
export function parking(level: Field['ground']): Stage & { showAll(): void } {
  const root = new Group()
  root.name = 'Seentour · Parkplätze'
  const all = parked(level)
  const { m, dusk } = lacquer(false)
  const contact = contactShadow(all.length)
  root.add(contact)
  const [near, far, touch] = ranges.cars
  const groups = models.map((body, i) => {
    const capacity = Math.max(1, all.filter((c) => c.model === i).length)
    return [true, false].map((detail) => {
      const g = coachwork(body)
      const { distantCount, shadowStart } = g.userData
      const travel = new InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
      g.setAttribute('travel', travel)
      const mesh = new InstancedMesh(g, m, capacity)
      mesh.name = 'Parkende Fahrzeuge · ' + body.kind
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.castShadow = detail
      mesh.setColorAt(0, new Color())
      const show = () =>
        detail
          ? g.setDrawRange(distantCount, shadowStart - distantCount)
          : g.setDrawRange(0, distantCount)
      show()
      mesh.onBeforeShadow = () => g.setDrawRange(shadowStart, g.index!.count - shadowStart)
      mesh.onAfterShadow = show
      root.add(mesh)
      return { mesh, travel }
    })
  })
  const pools = groups.flat()
  let lastX = Infinity,
    lastZ = Infinity
  function fill(x: number, z: number, survey = false) {
    for (const { mesh } of pools) mesh.count = 0
    contact.count = 0
    for (const c of all) c.d = survey ? 0 : (c.x - x) ** 2 + (c.z - z) ** 2
    const visible = all.filter((c) => c.d < far ** 2).sort((a, b) => a.d - b.d)
    visible.forEach(({ model, d, pose, color }, i) => {
      const { mesh, travel } = groups[model][survey || (i < NEAR_LIMIT && d < near ** 2) ? 0 : 1]
      mesh.setMatrixAt(mesh.count, pose.matrix)
      mesh.setColorAt(mesh.count, color)
      pose.travel.toArray(travel.array, mesh.count++ * 4)
      if (d < touch ** 2) contact.setMatrixAt(contact.count++, pose.shadow)
    })
    for (const { mesh, travel } of pools) {
      mesh.visible = mesh.count > 0
      if (mesh.visible)
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = travel.needsUpdate = true
    }
    contact.visible = contact.count > 0
    contact.instanceMatrix.needsUpdate = true
  }
  function update(x: number, z: number) {
    if (Math.hypot(x - lastX, z - lastZ) < 3) return
    lastX = x
    lastZ = z
    fill(x, z)
  }
  update(0, 0)
  return {
    root,
    update,
    // Both finish surveys need all the cars, including the distant rows.
    showAll() {
      lastX = lastZ = Infinity
      fill(0, 0, true)
    },
    setDusk(active) {
      dusk.value = Number(active)
    },
    dispose() {
      disposeGroup(root)
    },
  }
}
