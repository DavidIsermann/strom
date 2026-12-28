import { Group, Mesh } from 'three'
import type { Circuit } from '../world/course'
import { amber, beacons, white } from '../riverlife/beacons'
import { buildBoat } from './boats'
import { paint, Sector, shade, shadeMaterial } from './geometry'
import { afloat, angle, harbour, origin, site, type Ground } from './layout'
import { buildDocks } from './pontoons'

export function createMarina(course: Circuit, ground: Ground) {
  const root = new Group()
  root.name = 'Marina Düsseldorf'
  root.position.set(origin.x, 0, origin.z)
  root.rotation.y = angle
  root.scale.z = -1
  const wet = course.id === 'long' ? [] : harbour().filter((group) => afloat(group, ground))
  if (!wet.length) {
    root.visible = false
    return {
      root,
      reflectionLights: new Float32Array(0),
      setDusk(_enabled: boolean) {},
      update(_x: number, _z: number, _seconds: number) {},
      dispose() {
        root.removeFromParent()
      },
    }
  }
  const clock = { value: 0 }
  const dusk = { value: false }
  const enamel = paint(clock, dusk),
    soft = shadeMaterial()
  const sectors = wet.map((group) => {
    const sector = new Sector()
    sector.add((b, fine) => buildDocks(group, b, fine))
    for (const boat of group.boats) sector.add((b, fine) => buildBoat(b, fine, boat), boat)
    const { geometry, coarse } = sector.finish()
    const fleet = new Mesh(geometry, enamel)
    fleet.name = group.name
    fleet.receiveShadow = true
    const contact = new Mesh(shade(group), soft)
    contact.name = 'Wasserkontakt · ' + group.name
    root.add(fleet, contact)
    const { center, radius } = geometry.boundingSphere!
    const { x, z } = site(center.x, center.z)
    return { x, z, radius, fleet, contact, coarse, bulbs: sector.lights }
  })
  const cos = Math.cos(angle),
    sin = Math.sin(angle)
  const capacity = sectors.reduce((n, s) => n + s.bulbs.length, 0)
  const lights = beacons(root, dusk, capacity, (plot) => {
    for (const { fleet, bulbs } of sectors) {
      if (!fleet.visible) continue
      for (const { x, z, y, boat } of bulbs) {
        if (!boat && fleet.geometry.drawRange.count < fleet.geometry.index!.count) continue
        // At the mast centreline the roll only shifts the head across the berth.
        let shift = 0,
          rise = 0
        if (boat) {
          const cycle = clock.value * (1.12 + 0.04 * boat.phase) + boat.phase
          const weight = boat.kind === 'tjalk' ? 0.45 : 1
          shift = y * 0.008 * Math.sin(cycle * 0.81 + boat.phase) * weight
          rise = weight * (0.026 * Math.sin(cycle) + 0.008 * Math.sin(cycle * 1.91))
        }
        plot(
          x - sin * shift,
          y + rise,
          z - cos * shift,
          boat ? white : amber,
          boat ? 284 : 144,
          boat ? 0.45 : 0.42,
        )
      }
    }
  })
  // Three additionally culls each sector in the actual camera frustum.
  function update(x: number, z: number, seconds: number) {
    clock.value = seconds
    root.visible = false
    for (const s of sectors) {
      const centre = Math.hypot(s.x - x, s.z - z)
      const distance = centre - s.radius
      // Beyond this range the coarse bank can reach the inner floating walkway.
      s.fleet.visible = centre < 295
      s.contact.visible = s.fleet.visible && distance < 185
      if (!s.fleet.visible) continue
      root.visible = true
      const geo = s.fleet.geometry
      geo.setDrawRange(0, distance < 143 ? geo.index!.count : s.coarse)
    }
    lights.update(x, z)
  }
  function dispose() {
    if (!sectors.length) return
    root.removeFromParent()
    lights.dispose()
    root.clear()
    for (const s of sectors) {
      s.fleet.geometry.dispose()
      s.contact.geometry.dispose()
    }
    sectors.length = 0
    enamel.dispose()
    soft.dispose()
  }
  update(course.points[0].x, course.points[0].z, 0)
  return { root, update, dispose, setDusk: lights.setDusk, reflectionLights: lights.reflectionLights }
}
