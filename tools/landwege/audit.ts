import { Frustum, Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { passages } from '../clearance/passages'
import * as geography from '../../src/long-course'
import { Path, offset } from '../../src/world/path'
import { createCountryDetails } from '../../src/landwege'
import { lanes } from '../../src/landwege/sites'
import { centre, rows } from '../../src/landwege/tracks'
import type { Ground } from '../../src/deichweg/profile'

const path = new Path(geography.route)

export function review(ground: Ground) {
  const start = performance.now()
  const details = createCountryDetails(geography, ground)
  const ms = performance.now() - start
  const scene = details.root
  const meshes = scene.children as Mesh[]
  const solid = (m: Mesh) => m.geometry.hasAttribute('finish')
  const road = passages(path, { left: 3, right: 3, floor: -0.45, height: 3.5 })(scene, solid)
  const asphalt = passages(path, { left: 1.6, right: 1.6, floor: 0.002, height: 3.5 })(scene)
  const branches = []
  const box = new Vector3()
  for (const lane of lanes) {
    const strip = rows(path, ground, lane)
    const branch = new Path(strip.map(centre), false)
    const clear = lane[3] * 0.5 + 0.1
    const focus = branch.position(branch.length / 2)
    const hits = passages(branch, { left: clear, right: clear, floor: -0.32, height: 3.2 })(
      scene,
      (m) => {
        if (!solid(m)) return false
        const { center, radius } = m.geometry.boundingSphere!
        return box.copy(focus).distanceTo(center) < radius + branch.length * 0.5 + 6
      },
    )
    if (hits.length) branches.push({ lane, hits })
  }

  const camera = new PerspectiveCamera(65, 16 / 9, 0.12, 4250)
  const view = new Frustum(),
    matrix = new Matrix4()
  // Mirror the full-size cockpit and the stabilised day shadow camera in
  // world/renderer and world/sky. Each visible bin uses a single material.
  const target = new Vector3()
  const shadow = new OrthographicCamera(-28, 28, 28, -28, 8, 185)
  const sunlight = new Vector3(-0.91, 0.607, 0.43).normalize()
  const lightView = new Frustum()
  const unit = 56 / 2048
  const snap = (x: number) => Math.round(x / unit) * unit
  let triangles = 0,
    bytes = 0
  for (const { geometry } of meshes) {
    for (const a of Object.values(geometry.attributes)) bytes += a.array.byteLength
    bytes += geometry.index!.array.byteLength
    triangles += geometry.index!.count / 3
  }
  let peak = 0,
    calls = 0,
    sum = 0,
    totalCalls = 0,
    shadowPeak = 0,
    shadowCalls = 0,
    shadowTotal = 0,
    visible = 0,
    station = 0
  for (const s of path.distances.slice(0, -1)) {
    const p = path.at(s)
    details.update(p.x, p.z, 0)
    camera.position.copy(offset(path.at(s + 0.28, 5), 0, 1.57))
    camera.lookAt(target.copy(offset(path.at(s + 15, 5), 0, 1.08)))
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const front = path.at(s + 4, 4)
    target.set(snap(front.x), snap(front.y), snap(front.z))
    shadow.position.copy(target).addScaledVector(sunlight, 108)
    shadow.lookAt(target)
    shadow.updateMatrixWorld()
    lightView.setFromProjectionMatrix(
      matrix.multiplyMatrices(shadow.projectionMatrix, shadow.matrixWorldInverse),
    )
    let count = 0,
      n = 0,
      casts = 0,
      shade = 0
    for (const m of meshes) {
      if (!m.visible) continue
      const sphere = m.geometry.boundingSphere!
      const cost = Math.min(m.geometry.index!.count, m.geometry.drawRange.count) / 3
      if (view.intersectsSphere(sphere)) {
        count++
        n += cost
      }
      if (m.castShadow && lightView.intersectsSphere(sphere)) {
        casts++
        shade += cost
      }
    }
    shadowPeak = Math.max(shadowPeak, shade)
    shadowCalls = Math.max(shadowCalls, casts)
    shadowTotal += shade
    if (n > peak) {
      peak = n
      station = Math.round(s)
    }
    if (count) visible++
    calls = Math.max(calls, count)
    totalCalls += count
    sum += n
  }
  const metrics = {
    n: geography.route.length,
    visible,
    tiles: meshes.length,
    triangles,
    bytes,
    peak,
    station,
    calls,
    mean: Math.round(sum / geography.route.length),
    meanCalls: +(totalCalls / geography.route.length).toFixed(2),
    shadowPeak,
    shadowCalls,
    shadowMean: Math.round(shadowTotal / geography.route.length),
    buildMs: Math.round(ms),
    verge: details.vergeExclusions.length,
  }
  return { details, report: { metrics, road, asphalt, branches } }
}
