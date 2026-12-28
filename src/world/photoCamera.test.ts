import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { circuits } from './course'
import { offset } from './path'
import { photoRoom, photoCamera, initialOrbit } from './photoCamera'

describe('free camera in training playback', () => {
  it.each(Object.values(circuits))(
    'keeps the orbit on the road across $title including the lap transition',
    (course) => {
      let maxOverreach = -Infinity,
        minHeight = Infinity,
        maxHeight = -Infinity
      let shift = 0
      for (let s = 0; s < course.length; s += 3) {
        const p = course.at(s, 3.8)
        for (const right of [false, true]) {
          shift = Math.max(
            shift,
            Math.abs(photoRoom(course, s, right) - photoRoom(course, s + 1, right)),
          )
        }
        for (let i = 0; i < 16; i++) {
          const yaw = (i * Math.PI) / 8
          const { eye } = photoCamera(course, s, p, { yaw, lift: i % 2 ? 1.22 : -0.25, zoom: 1 }, 1.6)
          const along = p.dx * (eye.x - p.x) + p.dz * (eye.z - p.z)
          const road = course.at(s + along, 3.8)
          const lateral = (eye.z - road.z) * road.dx - (eye.x - road.x) * road.dz
          minHeight = Math.min(minHeight, eye.y - road.y)
          maxHeight = Math.max(maxHeight, eye.y - road.y)
          maxOverreach = Math.max(
            maxOverreach,
            Math.abs(lateral) - photoRoom(course, s + along, lateral > 0),
          )
        }
      }
      expect(shift).toBeLessThan(0.04)
      expect(maxOverreach).toBeLessThan(0.19)
      expect(minHeight).toBeGreaterThan(0.44)
      expect(maxHeight).toBeLessThan(2.37)
      expect(photoRoom(course, -1, false)).toBeCloseTo(photoRoom(course, course.length - 1, false), 8)
    },
  )
  it('frames the wheels and helmet around a quay, both bridge types and the narrow post by 759', () => {
    const cam = new PerspectiveCamera(50, 1.6, 0.12, 4250)
    const point = new Vector3()
    let worst = 0
    for (const [course, s] of [
      [circuits.city, 35],
      [circuits.city, 2750],
      [circuits.long, 6820],
      [circuits.long, 24525],
      [circuits.havel, 19113],
      [circuits.havel, 20558],
    ] as const) {
      const p = course.at(s, 3.8)
      for (const aspect of [1.71, 1, 0.46]) {
        cam.aspect = aspect
        for (let i = 0; i < 48; i++) {
          const { eye, target, fov } = photoCamera(
            course,
            s,
            p,
            { ...initialOrbit, yaw: (Math.PI * i) / 24 },
            aspect,
          )
          cam.fov = fov
          cam.position.copy(eye)
          cam.lookAt(target.x, target.y, target.z)
          cam.updateProjectionMatrix()
          cam.updateMatrixWorld()
          for (const [ahead, y] of [
            [-0.85, 0.33],
            [0.85, 0.33],
            [-0.53, 0],
            [0.52, 0],
            [0.24, 1.55],
          ]) {
            point.copy(offset(p, 0, y, ahead)).project(cam)
            worst = Math.max(worst, Math.abs(point.x), Math.abs(point.y))
          }
        }
      }
    }
    expect(worst).toBeLessThan(1)
  })
})
