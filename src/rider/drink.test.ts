import { Line3, Matrix4, Mesh, Quaternion, type SkinnedMesh, type Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { crankLength, hood, pedalWidth } from './bicycle'
import { Y, v } from './geometry'
import { createRider, DRINK_DURATION_S, type RiderStyle } from './index'

describe.each(['man', 'woman'] as const)('drinking while riding · %s', (athlete) => {
  function setup(build: RiderStyle['build'] = 'regular') {
    const rider = createRider({
      athlete,
      jersey: '#ee5739',
      bike: '#f5efdf',
      skin: '#bd7855',
      helmet: '#1c2028',
      kit: 'rhein',
      build,
      wheels: 'aero',
      bottle: '#ffc629',
    })
    const { root } = rider
    const get = (name: string) => root.getObjectByName(name)!
    const elbow = (side: string) => (get(side + ' arm') as SkinnedMesh).skeleton.bones[2]
    const bottle = get('Down tube bottle') as Mesh
    // Measure both ends of the contact on the meshes, independently of the IK.
    bottle.geometry.computeBoundingBox()
    const nozzle = v(0, bottle.geometry.boundingBox!.max.y)
    const face = get('Face and ears') as Mesh
    const lips = v(),
      point = v()
    let samples = 0
    for (let i = 0; i < face.geometry.attributes.position.count; i++) {
      face.getVertexPosition(i, point)
      if (Math.abs(point.x) < 0.001 && Math.abs(point.y + 0.068) < 0.001 && point.z < -0.09) {
        lips.add(point)
        samples++
      }
    }
    expect(samples).toBeGreaterThan(0)
    lips.divideScalar(samples)
    return {
      ...rider,
      get,
      elbow,
      bottle,
      nozzle,
      face,
      lips,
      wrist: get('Right wrist'),
      head: get('Head'),
    }
  }

  it('can seek directly and restores the entire normal pose, including the fingers and shirt', () => {
    const { root, update, dispose } = setup()
    function snapshot(phase?: number) {
      update(0, 9.5, 96, 0.94, phase)
      root.updateMatrixWorld()
      const pose: number[] = []
      root.traverse((node) => {
        pose.push(...node.matrixWorld.elements)
        if (node instanceof Mesh && node.morphTargetInfluences) pose.push(...node.morphTargetInfluences)
      })
      return pose
    }
    update(0.127, 9.5, 96, 0.94)
    const rest = snapshot()
    const raised = snapshot(0.5)
    expect(raised).not.toEqual(rest)
    expect(snapshot(1)).toEqual(rest)
    snapshot(0.115)
    expect(snapshot(0.5)).toEqual(raised)
    expect(snapshot(0)).toEqual(rest)
    snapshot(0.77)
    expect(snapshot()).toEqual(rest)
    dispose()
  })

  it('opens the fingers and closes all four around the neck, with the opposed thumb on the cap', () => {
    const { update, root, bottle, wrist, dispose } = setup()
    const tips = wrist.getObjectByName('Fingertips') as Mesh
    function gaps(phase: number) {
      update(0, 8, 90, 0.42, phase)
      root.updateMatrixWorld()
      const local = new Matrix4().copy(bottle.matrixWorld).invert().multiply(tips.matrixWorld)
      // Height and radius in metres, from little finger to index, then thumb.
      return [
        [0.11, 0.032],
        [0.129, 0.027],
        [0.147, 0.033],
        [0.166, 0.033],
        [0.154, 0.033],
      ].map(([h, r]) => {
        let gap = Infinity
        const p = v()
        for (let i = 0; i < tips.geometry.attributes.position.count; i++) {
          tips.getVertexPosition(i, p).applyMatrix4(local)
          if (Math.abs(p.y - h) < 0.0022) gap = Math.min(gap, Math.hypot(p.x, p.z) - r)
        }
        return gap
      })
    }
    expect(Math.min(...gaps(0.105))).toBeGreaterThan(0.015)
    for (const phase of [0.157, 0.28, 0.5, 0.75, 0.836]) {
      for (const gap of gaps(phase)) expect(Math.abs(gap)).toBeLessThan(0.002)
    }
    dispose()
  })

  it.each(['slim', 'regular', 'strong'] as const)(
    'maintains contacts through a full %s ride and three sips',
    (build) => {
      const { update, root, get, elbow, wrist, face, lips, bottle, nozzle, dispose } = setup(build)
      root.position.set(1, 2, -3)
      root.rotation.set(-0.06, 0.87, 0.19)
      const start = bottle.position.clone()
      const axis = Y.clone().applyQuaternion(bottle.quaternion)
      const tips = wrist.getObjectByName('Fingertips') as Mesh
      const contacts: Vector3[] = []
      const hoodWrist = hood(-1).add(v(0, 0.022, 0.083))
      const lastWrist = v(),
        lastElbow = v(),
        lastBottle = v(),
        lastRotation = new Quaternion()
      const right = elbow('Right'),
        left = elbow('Left')
      const frames = Math.round(60 * DRINK_DURATION_S)
      let peaks = 0,
        rising = false,
        lastHeight = -Infinity
      for (let i = 0; i <= frames; i++) {
        const t = i / frames
        update(i === 0 ? 0 : 1 / 60, 11, 109, 1, t)
        root.updateMatrixWorld()
        if (i > 0) {
          expect(lastWrist.distanceTo(wrist.position)).toBeLessThan(0.027)
          expect(lastBottle.distanceTo(bottle.position)).toBeLessThan(0.035)
          expect(lastElbow.distanceTo(right.position)).toBeLessThan(0.027)
          expect(lastRotation.angleTo(right.quaternion)).toBeLessThan(0.18)
        }
        lastWrist.copy(wrist.position)
        lastBottle.copy(bottle.position)
        lastElbow.copy(right.position)
        lastRotation.copy(right.quaternion)
        const end = (bone: typeof right) =>
          v(0, -0.262).applyQuaternion(bone.quaternion).add(bone.position)
        expect(end(left).distanceTo(hoodWrist)).toBeLessThan(1e-6)
        expect(end(right).distanceTo(wrist.position)).toBeLessThan(1e-6)
        const pedal = get('Crank').localToWorld(v(pedalWidth, 0, -crankLength))
        expect(pedal.distanceTo(get('Right shoe').getWorldPosition(v()))).toBeLessThan(1e-6)
        if (t < 0.157 || t > 0.837) expect(bottle.position.distanceTo(start)).toBeLessThan(1e-8)
        if (t <= 0.214 || t >= 0.778) {
          const offset = bottle.position.clone().sub(start)
          expect(offset.cross(axis).length()).toBeLessThan(1e-7)
        }
        if (t > 0.16 && t < 0.835) {
          // The wrist flexes but the gripping fingers do not slide on the bottle.
          const local = new Matrix4().copy(bottle.matrixWorld).invert().multiply(tips.matrixWorld)
          for (let k = 0; k < tips.geometry.attributes.position.count; k += 71) {
            const point = tips.getVertexPosition(k, v()).applyMatrix4(local)
            contacts[k] ??= point
            expect(contacts[k].distanceTo(point)).toBeLessThan(1e-6)
          }
        }
        if (t >= 0.383 && t <= 0.6) {
          const spout = bottle.localToWorld(nozzle.clone())
          expect(spout.distanceTo(face.localToWorld(lips.clone()))).toBeLessThan(0.001)
          const height = -nozzle.clone().applyQuaternion(bottle.quaternion).y
          if (height < lastHeight && rising && lastHeight > 0.015) peaks++
          rising = height > lastHeight
          lastHeight = height
        }
      }
      expect(peaks).toBe(3)
      expect(root.getObjectsByProperty('name', 'Down tube bottle')).toEqual([bottle])
      dispose()
    },
  )

  it('twists the shoulders while keeping the jersey hem registered to the hips', () => {
    const { update, root, get, head, dispose } = setup('strong')
    const shirt = get('Jersey, pockets and binding') as Mesh
    update(0, 0, 0, 0.4)
    root.updateMatrixWorld()
    const rest = head.position.clone()
    const points = shirt.geometry.attributes.position
    const hem = new Map<number, Vector3>()
    for (let i = 0; i < points.count; i++) {
      if (points.getY(i) < 0.115) hem.set(i, shirt.localToWorld(shirt.getVertexPosition(i, v())))
    }
    expect(hem.size).toBeGreaterThan(100)
    for (const phase of [0.05, 0.15, 0.25, 0.49, 0.8]) {
      update(0, 0, 0, 0.4, phase)
      root.updateMatrixWorld()
      if (phase === 0.15) expect(head.position.y).toBeLessThan(rest.y - 0.11)
      if (phase === 0.49) expect(head.position.y).toBeGreaterThan(rest.y + 0.07)
      for (const [i, p] of hem) {
        const moved = shirt.getVertexPosition(i, v()).applyMatrix4(shirt.matrixWorld)
        expect(moved.distanceTo(p)).toBeLessThan(0.008)
      }
    }
    dispose()
  })

  it('clears the knees at different crank angles and passes beside the bars, frame and jersey', () => {
    const { update, root, get, nozzle, bottle, wrist, elbow, dispose } = setup('strong')
    const knee = (get('Right leg') as SkinnedMesh).skeleton.bones[2]
    const axis = new Line3(),
      forearm = new Line3(wrist.position, elbow('Right').position)
    const closest = v(),
      point = v()
    const gap = (line: Line3, p: Vector3) => line.closestPointToPoint(p, true, closest).distanceTo(p)
    const obstacles = [
      'Aero frame and fork',
      'Contact points and cages',
      'Jersey, pockets and binding',
    ].map((name) => get(name) as Mesh)
    const local = new Matrix4()
    let minimum = Infinity
    for (let i = 0; i < 24; i++) {
      update(1 / 24, 9, 60, 0.5)
      for (let j = 12; j <= 38; j++) {
        update(0, 9, 60, 0.5, j / 100)
        axis.start.copy(bottle.position)
        axis.end.copy(nozzle).applyQuaternion(bottle.quaternion).add(axis.start)
        expect(gap(forearm, knee.position)).toBeGreaterThan(0.107)
        expect(gap(axis, knee.position)).toBeGreaterThan(0.102)
        if (i > 0) continue
        root.updateMatrixWorld()
        for (const mesh of obstacles) {
          local.copy(bottle.parent!.matrixWorld).invert().multiply(mesh.matrixWorld)
          for (let k = 0; k < mesh.geometry.attributes.position.count; k++) {
            mesh.getVertexPosition(k, point).applyMatrix4(local)
            // Exclude the intended cage contact, keep the full cockpit.
            if (mesh === obstacles[1] && point.z > -0.395) continue
            minimum = Math.min(minimum, gap(axis, point))
          }
        }
      }
    }
    expect(minimum).toBeGreaterThan(0.036)
    dispose()
  })
})
