import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { frameRider, frame, placement, pose, rpm, speed } from '../../entdecken/frame'
import { split } from '../../entdecken/scroll'
import { scenes } from '../../entdecken/scenes'
import { circuits } from '../../src/world/course'
import { lean } from '../../src/ui/lanes'

function project(camera: PerspectiveCamera, box: ReturnType<typeof placement>['scene'], point: Vector3) {
  camera.updateMatrixWorld()
  const p = point.clone().project(camera)
  return [box.left + (box.width * (1 + p.x)) / 2, box.top + (box.height * (1 - p.y)) / 2]
}

test.each([
  [1920, 1080],
  [1366, 768],
  [1024, 768],
  [820, 1180],
  [390, 844],
  [320, 568],
  [844, 390],
  [2560, 1080],
])('camera and crop stay registered at %i × %i', (width, height) => {
  const { scene, rider, format } = placement(width, height)
  const background = new PerspectiveCamera()
  frame(background, format)
  const foreground = new PerspectiveCamera()
  frameRider(foreground)
  for (const p of [
    new Vector3(0, 0, 0.502),
    new Vector3(0, 0, -0.502),
    new Vector3(0, 0.34, 0.842),
    new Vector3(0, 0.34, -0.842),
    new Vector3(0, 1.76, -0.38),
  ]) {
    const ref = project(background, scene, p)
    const actual = project(foreground, rider, p)
    for (const k of [0, 1]) {
      expect(actual[k]).toBeCloseTo(ref[k], 8)
      expect(actual[k]).toBeGreaterThan(0)
      expect(actual[k]).toBeLessThan(k ? height : width)
    }
  }
})

test('fixed cadence, independent of scrolling', () => {
  const lap = pose(60 / rpm)
  expect(lap.phase - pose(0).phase).toBeCloseTo(2 * Math.PI)
  expect(lap.along).toBeCloseTo((speed * 60) / rpm)
})

test('each wipe clears both edges and uses the angle of the mark', () => {
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ]) {
    const at = (d: number) => split(d, w, h, 0.5, false)
    expect(at(0.1).bottom).toBeGreaterThan(w)
    expect(at(0.9).top).toBeLessThan(0)
    expect(at(0.5).top - at(0.5).bottom).toBeCloseTo(h * lean)
    expect(at(0.1).light).toBe(0)
    expect(at(0.9).light).toBe(1)
    for (const d of [0, 0.25, 0.5, 0.75, 1, 1.5, 2.1, 2.9, 3]) {
      const still = split(d, w, h, 0.5, true)
      expect(still.current).toBe(Math.round(d))
      expect(still.t === 1 || still.t === 0).toBe(true)
    }
  }
})

test('route facts use the current course lengths and ascent', () => {
  scenes.forEach((s, i) => {
    const course = i % 2 === 0 ? circuits.city : circuits.havel
    expect(s.city).toBe(course.cityName)
    expect(s.name).toBe(course.title)
    expect(s.distance).toBe((course.length / 1000).toFixed(2).replace('.', ',') + ' km')
    expect(s.ascent).toBe(Math.round(course.ascent) + ' m Aufstieg')
  })
})

test('the tyre cores match the web crop during a wipe', () => {
  const camera = new PerspectiveCamera()
  frameRider(camera)
  for (const [z, x, y] of [
    [-0.502, 34.11, 82.24],
    [0.502, 73.08, 92.42],
  ]) {
    const point = project(camera, { left: 0, top: 0, width: 100, height: 100 }, new Vector3(0, 0, z))
    expect(point[0]).toBeCloseTo(x, 2)
    expect(point[1]).toBeCloseTo(y, 2)
  }
})
