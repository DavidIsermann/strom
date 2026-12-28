import {
  Box3,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  Vector3,
  type BufferGeometry,
} from 'three'
import { createBridges } from '../../src/bridges'
import type { Ground } from '../../src/cycling-life/traffic'
import { createFerry } from '../../src/ferry'
import { approach } from '../../src/messe/approach'
import { createNorthBridges } from '../../src/nordbruecken'
import { fairway, ferryCycle, ferryStation } from '../../src/riverlife/navigation'
import { vessel } from '../../src/riverlife/vessels'
import type { Circuit } from '../../src/world/course'
import { Path } from '../../src/world/path'
import type { Sweep } from './sweep'

function bounds(geometry: BufferGeometry, x: number, y: number, z: number) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  return geometry.boundingBox!.clone().expandByVector(new Vector3(x, y, z))
}

export function bridges(course: Circuit, ground: Ground, test: Sweep) {
  const stage =
    course.id === 'long' ? createNorthBridges(course.geography, ground) : createBridges(course.geography)
  try {
    const pose = new Matrix4()
    const cars: InstancedMesh[] = []
    stage.root.updateMatrixWorld(true)
    stage.root.traverse((m) => {
      if (m instanceof InstancedMesh && m.instanceMatrix.usage === DynamicDrawUsage) cars.push(m)
    })
    // Local +X is the nose. Cover half of 100 ms at up to 31.7 m/s.
    const bodies = cars.map((m) => bounds(m.geometry, 1.65, 0.12, 0.12))
    for (const bridge of course.geography.bridges) {
      if (bridge.name === 'Drehbrücke') continue
      const axis = new Path(bridge.points, false)
      // Independent coverage check: there must be a vehicle going each
      // way in every 25 m section, including the ends of the bridge.
      const coverage = new Uint8Array(Math.round(axis.length / 25))
      // Overlapping observers cover the entire 185/310 m visibility windows.
      // Include an entire period even for the tram with its hidden return.
      const seconds = (axis.length + 670) / 12.6
      for (const p of axis.sections(280)) {
        for (let i = 0; i <= Math.ceil(seconds * 10); i++) {
          stage.update(p.x, p.z, i / 10)
          for (const [j, m] of cars.entries()) {
            if (!m.visible || !m.parent!.visible) continue
            for (let k = 0; k < m.count; k++) {
              m.getMatrixAt(k, pose)
              pose.premultiply(m.matrixWorld)
              test.place(bridge.name + ' / ' + m.name, pose, bodies[j])
              if (m.name === 'Stadtbahn') continue
              const e = pose.elements
              const { distance } = axis.project({ x: e[12], z: e[14] })
              const section = Math.floor((distance / axis.length) * coverage.length)
              const tangent = axis.at(distance)
              coverage[section] |= e[0] * tangent.dx + e[2] * tangent.dz > 0 ? 1 : 2
            }
          }
        }
      }
      const missing = coverage.findIndex((d) => d !== 3)
      if (missing >= 0) throw new Error('Missing traffic on ' + bridge.name + ' at section ' + missing)
    }
  } finally {
    stage.dispose()
  }
}

export function ferry(course: Circuit, ground: Ground, test: Sweep) {
  const stage = createFerry(course.geography, ground)
  const cache = new Map<BufferGeometry, Box3>()
  try {
    for (let i = 0; i <= 10 * ferryCycle; i++) {
      stage.update(ferryStation.x, ferryStation.z, i / 10)
      stage.root.updateMatrixWorld(true)
      stage.root.traverseVisible((m) => {
        if (
          !(m instanceof Mesh) ||
          m.name === 'Fahrwasser' ||
          m.name === 'Zufahrt' ||
          m.name === 'Freigabe'
        )
          return
        let box = cache.get(m.geometry)
        if (!box) {
          box = bounds(m.geometry, 0.35, 0.15, 0.4)
          cache.set(m.geometry, box)
        }
        test.place('Fähre / ' + m.name, m.matrixWorld, box)
      })
    }
  } finally {
    stage.dispose()
  }
}

export function ships(course: Circuit, test: Sweep) {
  const matrix = new Matrix4()
  for (const upstream of [true, false]) {
    const lane = fairway(course.geography, upstream)
    for (const type of ['bulk', 'container', 'salon'] as const) {
      const length = type === 'salon' ? 68 : 110
      const geometry = vessel(type, 2)
      const box = bounds(geometry, 0.5, 0.15, 2.1)
      geometry.dispose()
      for (let s = length; s <= lane.length - length; s += 4) {
        const p = lane.pose(s, length)
        matrix.makeRotationY(p.yaw).setPosition(p.x, 0, p.z)
        test.place((upstream ? 'Bergfahrt / ' : 'Talfahrt / ') + type, matrix, box)
      }
    }
  }
}

// Two overlapping 3.1 km views span the 05L approach and rollout.
export function flight(ground: Ground, test: Sweep) {
  const { jet, update, dispose } = approach(ground)
  try {
    const box = bounds(jet.geometry, 0.5, 0.5, 4)
    for (const [x, z] of [
      [-5000, -3300],
      [-1249, -6152],
    ]) {
      for (let i = 0; i < 2330; i++) {
        update(x, z, i / 10, false)
        if (!jet.visible) continue
        jet.updateMatrixWorld()
        test.place(jet.name, jet.matrixWorld, box)
      }
    }
  } finally {
    dispose()
  }
}
