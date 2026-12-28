import { Group, Mesh, Vector3, type BufferGeometry } from 'three'
import { amber, beacons, runningLights } from './beacons'
import { marinePaint, type Detail, type Vec } from './geometry'
import { landings, pier } from './landings'
import { fairway, ferryCycle, ferryDwell, isNorthern, type River } from './navigation'
import { hulls, vessel, type Vessel } from './vessels'
import { grain, wakePaint, wakeSurface } from './wake'

const upstream: Vessel[] = ['container', 'bulk', 'salon', 'bulk', 'container', 'salon']
const downstream: Vessel[] = ['salon', 'bulk', 'container', 'salon', 'bulk', 'container']
const freight: Vessel[] = [
  'bulk',
  'container',
  'bulk',
  'salon',
  'container',
  'bulk',
  'container',
  'bulk',
]

/** Absolute simulation time in seconds. No clock, scene, camera or course imports. */
export function createRiverLife(options: River) {
  const long = isNorthern(options)
  // The mapped channel ends about 1.24 km from the track near Uerdingen.
  const horizon = long ? 1150 : 1750
  const root = new Group()
  root.name = 'Rhein · Schifffahrt'
  const dusk = { value: false }
  const paint = marinePaint(dusk)
  const clock = { value: 0 }
  const map = grain()
  const wakes = [68, 110].map((length) => wakePaint(map, length, clock))
  const surfaces = [wakeSurface(hulls.salon), wakeSurface(hulls.bulk)]
  const geometries = new Set<BufferGeometry>(surfaces)
  function levels(build: (detail: Detail) => BufferGeometry) {
    return ([0, 1, 2] as const).map((detail) => {
      const geometry = build(detail)
      geometries.add(geometry)
      return geometry
    })
  }
  const models = {
    salon: levels((d) => vessel('salon', d)),
    bulk: levels((d) => vessel('bulk', d)),
    container: levels((d) => vessel('container', d)),
  }

  const docks = (long ? [] : landings(options)).map((site) => {
    const lenses: Vec[] = []
    const lod = levels((d) => pier(site, d, d === 0 ? lenses : undefined))
    const mesh = new Mesh(lod[0], paint)
    mesh.name = 'Anleger'
    mesh.position.set(site.x, 0, site.z)
    mesh.rotation.y = site.yaw
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
    mesh.updateMatrix()
    const bulbs = lenses.map((p) => new Vector3(...p).applyMatrix4(mesh.matrix))
    return { mesh, lod, bulbs }
  })

  const traffic = [downstream, upstream].flatMap((fleet, direction) => {
    if (options.eastBank.length < 2 || options.eastBank.length !== options.westBank.length) return []
    const lane = fairway(options, direction === 1)
    if (lane.length < 400) return []
    // Equal speeds and fixed headways within each fairway prevent overtaking.
    const nominal = direction ? 3.45 : -5.36
    // Round the fleet size, then solve for the actual speed. This keeps
    // the passages inside the ferry's dwell times across every river wrap.
    const count = long
      ? Math.max(1, Math.round(lane.length / (Math.abs(nominal) * ferryCycle)))
      : Math.min(fleet.length, Math.floor(lane.length / 400))
    const spacing = lane.length / count
    const speed = long ? (Math.sign(nominal) * spacing) / ferryCycle : nominal
    const passage = ferryDwell / 2 + (direction ? 0 : ferryCycle / 2)
    const offset = long ? -speed * passage : direction ? 485 : 113
    return Array.from({ length: count }, (_, i) => {
      const kind = long ? freight[(i + 2 * direction) % freight.length] : fleet[i]
      const lod = models[kind]
      const short = kind === 'salon'
      const length = short ? 68 : 110
      const phase = lane.start + offset + i * spacing
      const boat = new Group()
      boat.name = 'Rhein · ' + kind
      const hull = new Mesh(lod[0], paint)
      hull.castShadow = hull.receiveShadow = true
      const wake = new Mesh(surfaces[short ? 0 : 1], wakes[short ? 0 : 1])
      wake.name = 'Fahrwasser'
      wake.renderOrder = 3
      boat.add(hull, wake)
      root.add(boat)
      return { lane, speed, phase, length, lod, boat, hull, wake, short }
    })
  })

  const lights = beacons(root, dusk, traffic.length * 4 + docks.length * 2, (plot, x, z) => {
    for (const { bulbs } of docks) {
      for (const p of bulbs) plot(p.x, p.y, p.z, amber, 390, 0.46)
    }
    for (const { boat, hull, short } of traffic) {
      if (boat.visible) runningLights(plot, hull, x, z, boat.rotation.y, short ? 'salon' : 'freight')
    }
  })

  function update(x: number, z: number, timeSeconds: number) {
    clock.value = timeSeconds
    for (const { mesh, lod } of docks) {
      const d = Math.hypot(x - mesh.position.x, z - mesh.position.z)
      mesh.visible = d < 970
      mesh.geometry = lod[d < 164 ? 2 : d < 465 ? 1 : 0]
    }
    for (const { lane, speed, phase, length, lod, boat, hull, wake } of traffic) {
      const s = (((phase + timeSeconds * speed) % lane.length) + lane.length) % lane.length
      const p = lane.pose(s, length)
      const d = Math.hypot(x - p.x, z - p.z)
      // The course extends beyond the ride at both ends. Wrap out of view.
      boat.visible = d < horizon && s > length && s < lane.length - length
      if (!boat.visible) continue
      boat.position.set(p.x, 0, p.z)
      boat.rotation.y = p.yaw
      hull.geometry = lod[d < 205 ? 2 : d < 550 ? 1 : 0]
      wake.visible = d < 715
      const a = timeSeconds * 1.09 + phase
      hull.position.y = 0.027 * Math.sin(a)
      hull.rotation.x = 0.00072 * Math.cos(a * 0.68)
      hull.rotation.z = 0.0026 * Math.sin(a * 0.91)
    }
    lights.update(x, z)
  }

  function dispose() {
    if (!geometries.size) return
    lights.dispose()
    root.removeFromParent()
    root.clear()
    for (const geometry of geometries) geometry.dispose()
    geometries.clear()
    paint.dispose()
    for (const material of wakes) material.dispose()
    map.dispose()
  }

  const start = options.route[0]
  update(start?.x ?? 0, start?.z ?? 0, 0)
  return { root, update, dispose, setDusk: lights.setDusk, reflectionLights: lights.reflectionLights }
}
