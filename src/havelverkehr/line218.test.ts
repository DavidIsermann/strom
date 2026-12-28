import { Group, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { bus as dimensions } from '../traditionsbus/dimensions'
import { createTraffic } from '../cycling-life/traffic'
import { rideCamera } from '../world/rideCamera'
import { circuits } from '../world/course'
import { offset } from '../world/path'
import { roadWidth } from '../havelweg/profile'
import { sections, spans } from '../havel-course'
import { createLine218, service, stop } from './line218'

const course = circuits.havel
const width = roadWidth(sections, spans)
function testRun() {
  const model = { root: new Group(), update: vi.fn(), dispose: vi.fn() }
  const line = createLine218(course, model)
  const frame = (s: number, seconds: number) => {
    const point = course.at(s)
    line.update(point.x, point.z, seconds, s)
    return model.root
  }
  return { model, line, frame }
}

describe('Line 218 at Havelchaussee', () => {
  it('lines up the front door with the actual southbound platform, on the far side of the road', () => {
    const ends = [
      [13.1902701, 52.458814],
      [13.1903229, 52.4589043],
    ].map(
      ([lon, lat]) => course.project({ x: (lon - 13.25) * 67900, z: (52.49 - lat) * 111270 }).distance,
    )
    const door = stop + dimensions.frontDoor.z
    expect(door - dimensions.frontDoor.width / 2).toBeGreaterThan(ends[0])
    expect(door + dimensions.frontDoor.width / 2).toBeLessThan(ends[1])
    expect(service(3).station).toBe(stop)
    expect(service(3).open).toBe(1)
  })
  it('brakes progressively and waits until the doors are closed before moving', () => {
    let speed = 0,
      maxAccel = 0
    for (let i = -500; i <= 800; i++) {
      const a = service(i / 50),
        b = service((i + 1) / 50)
      const v = (a.station - b.station) * 50
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(30 / 3.6)
      if (i > -500) maxAccel = Math.max(maxAccel, Math.abs(v - speed) * 50)
      if (a.open !== 0 || b.open !== 0) expect(v).toBe(0)
      speed = v
    }
    expect(maxAccel).toBeGreaterThan(1)
    expect(maxAccel).toBeLessThan(1.9)
    expect(speed).toBeGreaterThan(7.5)
  })
  it('keeps the entire body over the opposing lane, and both axles on the asphalt through turns', () => {
    const { model, frame } = testRun()
    let roadMargin = Infinity,
      dividerMargin = Infinity,
      contactError = 0
    const local = new Vector3()
    for (let i = 0; i < 700; i++) {
      const here = 8500 + 0.1 * i * 5
      const bus = frame(here, i / 10)
      if (!bus.visible) continue
      const s = course.project(bus.position).distance
      const road = width(s)
      const nose = local.set(0, 0, -1).applyQuaternion(bus.quaternion)
      const direction = course.at(s)
      expect(nose.x * direction.dx + nose.z * direction.dz).toBeLessThan(-0.997)
      for (const z of [-6.1, -dimensions.wheelbase / 2, dimensions.wheelbase / 2, 6.1]) {
        for (const x of [-1.28, 1.28]) {
          local.set(x, 0, z).applyQuaternion(bus.quaternion).add(bus.position)
          // The front of the southbound bus points towards smaller stations.
          const p = course.at(s + z)
          const side = (local.z - p.z) * p.dx - (local.x - p.x) * p.dz
          dividerMargin = Math.min(dividerMargin, road.centre - side)
          roadMargin = Math.min(roadMargin, side - road.left)
          if (Math.abs(z) === dimensions.wheelbase / 2)
            contactError = Math.max(contactError, Math.abs(local.y - p.y))
        }
      }
    }
    expect(model.update.mock.calls.length).toBeGreaterThan(350)
    expect(roadMargin).toBeGreaterThan(0.06)
    expect(dividerMargin).toBeGreaterThan(0.38)
    expect(contactError).toBeLessThan(0.012)
  })
  it('keeps the mirror and coach clear of the active side cameras and oncoming cyclists', () => {
    const { frame, line } = testRun()
    const traffic = createTraffic(course, () => -100)
    for (const speed of [2.4, 6, 9.25, 16, 23]) {
      let nearest = Infinity,
        staticEye = Infinity,
        pass = 0,
        visible = 0
      for (let k = 0; k < 800 / (speed * 0.1); k++) {
        const s = 8300 + speed * k * 0.1
        const bike = course.at(s)
        const coach = frame(s, k * 0.1)
        const others = traffic(bike.x, bike.z, k * 0.1, s)
        if (!coach.visible) continue
        // These encounter schedules share the same southbound lane.
        expect(others).toHaveLength(0)
        visible++
        pass = Math.max(pass, line.sidePass ?? 0)
        for (const reduced of [false, true]) {
          const { eye } = rideCamera(course, s, 'side', reduced, bike, line.sidePass)
          const local = coach.worldToLocal(new Vector3(eye.x, eye.y, eye.z))
          if (Math.abs(local.z) > 6.1) continue
          // Even if mirrors extended the whole length of the vehicle.
          const clearance = Math.abs(local.x) - dimensions.mirrorReach
          if (reduced) staticEye = Math.min(staticEye, clearance)
          else nearest = Math.min(nearest, clearance)
        }
      }
      expect(visible).toBeGreaterThan(100)
      expect(pass).toBe(1)
      expect(Number.isFinite(nearest)).toBe(true)
      expect(Number.isFinite(staticEye)).toBe(true)
      expect(nearest).toBeGreaterThan(1.75)
      expect(staticEye).toBeGreaterThan(0.06)
      expect(line.sidePass).toBe(0)
    }
  })
  it('uses the ride clock through pauses, custom starts, seeks and subsequent laps', () => {
    const { model, line, frame } = testRun()
    expect(frame(200, 40).visible).toBe(false)
    expect(model.update).not.toHaveBeenCalled()
    const bus = frame(8765, 92)
    expect(bus.visible).toBe(true)
    const pos = bus.position.clone()
    const forward = offset(course.at(stop), -4.3)
    expect(pos.distanceTo(new Vector3(forward.x, forward.y, forward.z))).toBeLessThan(1)
    line.setDusk?.(true)
    expect(frame(8765, 92).position.equals(pos)).toBe(true)
    expect(model.update.mock.lastCall?.[1]).toBe(true)
    expect(frame(8765, 125).visible).toBe(false)
    expect(frame(8765, 92).position.distanceTo(pos)).toBeLessThan(0.001)
    expect(frame(9100, 150).visible).toBe(false)
    expect(frame(course.length + 8765, 4000).visible).toBe(true)
    expect(bus.position.distanceTo(pos)).toBeLessThan(0.001)
    line.dispose()
    line.dispose()
    expect(model.dispose).toHaveBeenCalledTimes(1)
    expect(frame(8765, 4003).visible).toBe(false)
  })
})
