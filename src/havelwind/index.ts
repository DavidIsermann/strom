import { DoubleSide, Group, Mesh, Vector3 } from 'three'
import { amber, beacons, green, red, white, type Plot } from '../riverlife/beacons'
import { marinePaint, type Vec } from '../riverlife/geometry'
import { grain, wakePaint, wakeSurface } from '../riverlife/wake'
import type { Circuit } from '../world/course'
import { clamp } from '../world/path'
import type { Stage } from '../world/renderer'
import { buildVessel, salonPlan } from './boats'
import { buildHarbours } from './harbours'
import { lanes } from './layout'
import { passage, range, wakeRange, type Ground, type Kind } from './navigation'

const names = {
  salon: 'Havelrundfahrt',
  sail: 'Jollenkreuzer',
  skiff: 'Einer',
  ferry: 'Inselfähre Lindwerder',
}
const lens = new Vector3()

function signals(plot: Plot, hull: Mesh, kind: Kind, x: number, z: number) {
  hull.updateMatrix()
  function lamp(u: number, y: number, v: number, colour: Vec, gain: number) {
    lens.set(u, y, v).applyMatrix4(hull.matrix)
    plot(lens.x, lens.y, lens.z, colour, range[kind], gain)
  }
  if (kind === 'ferry') {
    lamp(0, 3.93, 0.16, green, 0.71)
    lamp(0, 3.46, 0.27, white, 0.6)
    lamp(0, 2.26, -0.4, amber, 0.29)
    return
  }
  if (kind === 'skiff') {
    lamp(0, 0.52, -3.36, white, 0.34)
    return
  }
  const a = x - hull.position.x,
    b = z - hull.position.z,
    yaw = hull.rotation.y
  const inv = 1 / Math.max(0.01, Math.hypot(a, b))
  const forward = (a * Math.sin(yaw) + b * Math.cos(yaw)) * inv
  const port = (a * Math.cos(yaw) - b * Math.sin(yaw)) * inv
  const ahead = clamp(0.5 + 13 * (forward + Math.sin(Math.PI / 8)), 0, 1)
  const salon = kind === 'salon'
  if (salon) {
    lamp(0, 7.53, 9.5, white, ahead)
    lamp(0, 4.62, -15.92, white, 1 - ahead)
    // Two small lights over the gangways are visible broadside.
    for (const s of [-1, 1]) lamp(3.08 * s, 3.52, 12.76, amber, 0.36 * clamp(s * port * 2, 0, 1))
  } else lamp(0, 13.4, 0.46, white, 0.7 * (1 - ahead))
  for (const s of [-1, 1]) {
    const gain = ahead * clamp(0.5 + 13 * s * port, 0, 1)
    if (salon) lamp(s * 2.14, 6.25, 9.5, s > 0 ? red : green, gain)
    else lamp(s * 0.09, 13.35, 0.46, s > 0 ? red : green, 0.73 * gain)
  }
}

/** Local Berlin metres, flat water at y=0. No external assets or scene lights. */
export function createHavelwind(course: Circuit, ground: Ground) {
  const root = new Group()
  root.name = 'Havelwind'
  const dusk = { value: false },
    clock = { value: 0 }
  const enamel = marinePaint(dusk)
  enamel.name = 'Havel · GFK, Lack und Glas'
  enamel.side = DoubleSide
  const groups = buildHarbours(enamel, ground)
  for (const group of groups) root.add(group.mesh)
  const foam = grain()
  const wash = wakePaint(foam, 34, clock)
  const sheet = wakeSurface(salonPlan)
  const traffic = lanes.flatMap((lane, index) => {
    const route = passage(lane)
    if (!route.navigable(ground)) return []
    const { kind } = route
    const model = buildVessel(kind, index)
    const hull = new Mesh(model.geo, enamel)
    hull.name = names[kind]
    hull.rotation.order = 'YXZ'
    hull.receiveShadow = true
    root.add(hull)
    const wake = kind === 'salon' ? new Mesh(sheet, wash) : undefined
    if (wake) {
      // Flusslicht reads the nearest wake transform by this name.
      wake.name = 'Fahrwasser'
      wake.renderOrder = 3
      root.add(wake)
    }
    return [{ route, hull, wake, model, index }]
  })
  const capacity = groups.reduce((sum, g) => sum + g.capacity, 0) + 6 * traffic.length
  const lights = beacons(root, dusk, capacity, (plot, x, z) => {
    for (const g of groups) g.light(plot)
    for (const { hull, route } of traffic) if (hull.visible) signals(plot, hull, route.kind, x, z)
  })
  function update(x: number, z: number, seconds: number) {
    clock.value = seconds * 0.73
    root.visible = false
    for (const group of groups) {
      group.update(x, z)
      if (group.mesh.visible) root.visible = true
    }
    for (const { hull, wake, route, model, index } of traffic) {
      const { kind } = route
      const p = route.at(seconds)
      const d = Math.hypot(p.x - x, p.z - z)
      hull.visible = d < range[kind]
      if (wake) wake.visible = d < wakeRange
      if (!hull.visible) continue
      root.visible = true
      const phase = seconds * 0.94 + index
      const yaw = Math.atan2(p.dx, p.dz)
      hull.position.set(p.x, 0.021 * Math.sin(phase), p.z)
      const heel = kind === 'sail' ? -0.083 + 0.012 * Math.sin(phase) : 0.005 * Math.sin(phase * 0.83)
      hull.rotation.set(0.002 * Math.cos(phase), yaw, heel)
      model.geo.setDrawRange(
        0,
        d < (kind === 'salon' ? 355 : 185) ? model.geo.index!.count : model.coarse,
      )
      model.animate?.(seconds)
      if (wake?.visible) {
        wake.position.set(p.x, 0, p.z)
        wake.rotation.y = yaw
      }
    }
    lights.update(x, z)
  }
  function dispose() {
    root.removeFromParent()
    lights.dispose()
    root.clear()
    for (const { mesh } of groups) mesh.geometry.dispose()
    for (const { hull } of traffic) hull.geometry.dispose()
    groups.length = traffic.length = 0
    enamel.dispose()
    sheet.dispose()
    wash.dispose()
    foam.dispose()
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    dispose,
    setDusk: lights.setDusk,
    reflectionLights: lights.reflectionLights,
  } satisfies Stage
}
