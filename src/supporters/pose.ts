import { Euler, Matrix4, Vector3 } from 'three'
import { bone, cap, createRig, fingers, neck, shoulder, sideOffset } from '../promenade-people/rig'
import type { Motion } from '../promenade-people/motion'
import type { Outfit } from '../promenade-people/wardrobe'
import { grip, handSpan, loose } from './kit'
import type { Kit } from './print'

export type Ground = (x: number, z: number) => number

export function createFanPose(ground: Ground) {
  const walk = createRig()
  const euler = new Euler()
  const matrix = new Matrix4()
  const start = new Vector3()
  const elbow = new Vector3()
  const wrist = new Vector3()
  const target = new Vector3()
  const direction = new Vector3()
  const delta = new Vector3()
  const x = new Vector3(),
    y = new Vector3(),
    z = new Vector3()
  const slope = { across: 0, forward: 0 }

  function anchor(m: Matrix4, at: Vector3, px: number, py: number, pz: number) {
    delta.set(px, py, pz).applyMatrix4(m)
    return m.setPosition(delta.subVectors(at, delta))
  }

  // The bind pose points down the Y axis. Preserve the outside of the sleeve
  // as the elbow opens and use a separate wrist twist to turn the palm.
  function point(m: Matrix4, a: Vector3, b: Vector3, twist: number) {
    y.subVectors(a, b).normalize()
    x.set(y.y, -y.x, 0).normalize()
    z.crossVectors(x, y)
    return m.makeBasis(x, y, z).multiply(matrix.makeRotationY(twist))
  }

  function bendArm(to: Vector3, lower: number, sign: number) {
    direction.subVectors(to, start)
    const length = direction.length()
    direction.divideScalar(length)
    const upper = 0.3
    const along = (upper * upper - lower * lower + length * length) / (2 * length)
    const bend = Math.sqrt(Math.max(0, upper * upper - along * along))
    elbow.set(sign, -0.75, 0.44)
    elbow
      .addScaledVector(direction, -elbow.dot(direction))
      .setLength(bend)
      .addScaledVector(direction, along)
      .add(start)
  }

  // Two-link IK in chest space. Aim the hand along the handle first, then
  // solve again to the actual wrist instead of twisting through the pole.
  function reach(joints: Matrix4[], sign: number, action: 'wave' | 'flag' | 'scarf') {
    const side = sign > 0 ? 1 : 0
    const base = side * sideOffset
    const spine = joints[bone.spine]
    const sx = shoulder * sign
    start.set(sx, 0.47, 0)
    bendArm(target, 0.327, sign)
    const wave = action === 'wave'
    const hand = joints[bone.hand + base]
    const fore = joints[bone.elbow + base]
    if (wave) {
      point(fore, elbow, target, sign * 0.79)
      point(hand, elbow, target, sign * 1.5)
    } else {
      if (action === 'flag') z.set(0, -1, 0)
      else z.set(-sign, 0, 0)
      z.transformDirection(joints[grip])
      y.subVectors(elbow, target)
      x.crossVectors(y, z).normalize()
      y.crossVectors(z, x)
      hand.makeBasis(x, y, z)
      wrist.copy(target).addScaledVector(y, 0.076)
      bendArm(wrist, 0.251, sign)
      y.subVectors(elbow, wrist).normalize()
      x.crossVectors(y, z).normalize()
      z.crossVectors(x, y)
      fore.makeBasis(x, y, z)
    }
    const arm = point(joints[bone.arm + base], start, elbow, 0)
    anchor(arm, start, sx, 0.47, 0).premultiply(spine)
    anchor(fore, elbow, sx, 0.17, 0).premultiply(spine)
    anchor(hand, target, sx, -0.157, 0).premultiply(spine)
    const curl = joints[fingers + side].makeRotationZ(-sign * (wave ? 0.08 : 1.34))
    anchor(curl, start.set(sx, -0.164, 0), sx, -0.164, 0).premultiply(hand)
  }

  return function pose(
    kit: Kit,
    outfit: Outfit,
    state: Motion,
    time: number,
    gaze: number,
    wave: boolean,
  ) {
    // Convert world grade into the scaled coordinates used by the leg solver.
    const { x, z, heading } = state
    const dx = (ground(x + 0.24, z) - ground(x - 0.24, z)) / 0.48
    const dz = (ground(x, z + 0.24) - ground(x, z - 0.24)) / 0.48
    const c = Math.cos(heading),
      s = Math.sin(heading)
    slope.across = ((dx * c - dz * s) * outfit.width) / outfit.height
    slope.forward = -dx * s - dz * c
    const joints = walk(outfit, state, time, slope)
    const spine = joints[bone.spine]
    const head = joints[bone.head]
    const phase = 2 * Math.PI * outfit.phase
    const beat = time * 2.67 + phase
    const attention = 0.5 + 0.5 * Math.sin(time * 1.05 + phase)
    const nod = 0.06 * Math.sin(beat * 1.6) * attention
    matrix.makeRotationFromEuler(euler.set(nod, gaze * attention, 0.036 * Math.sin(beat * 0.5)))
    head.multiply(anchor(matrix, start.set(0, neck, -0.033), 0, neck, -0.033))
    if (outfit.glasses) joints[bone.glasses].copy(head)
    if (kit === 'home') joints[cap].copy(head)

    const prop = joints[grip]
    if (kit === 'terrace') {
      prop.makeRotationFromEuler(euler.set(0.08, 0.052 * Math.cos(beat), 0.059 * Math.sin(beat)))
      prop.setPosition(0, 0.956 + 0.016 * Math.sin(2 * beat), -0.086)
      for (let sign = -1; sign <= 1; sign += 2) {
        target.set(sign * handSpan, 0, 0).applyMatrix4(prop)
        reach(joints, sign, 'scarf')
      }
      prop.premultiply(spine)
      joints[loose]
        .makeTranslation(0, 0.015 * Math.sin(beat * 2), 0.036 * Math.sin(beat))
        .premultiply(prop)
    } else if (kit === 'classic') {
      target.set(0.38 + 0.08 * Math.sin(beat), 0.598 + 0.068 * Math.cos(beat * 2), -0.404)
      prop.makeRotationFromEuler(euler.set(-0.15, 0.22, -0.154 - 0.225 * Math.sin(beat - 0.5)))
      reach(joints, 1, 'flag')
      prop.setPosition(target).premultiply(spine)
      joints[loose]
        .makeRotationY(0.22 * Math.sin(time * 5.7))
        .setPosition(0, 0.025 * Math.sin(time * 7.3), 0)
        .premultiply(prop)
    } else {
      prop
        .makeTranslation(
          0.016 * Math.sin(beat),
          0.009 * Math.cos(beat),
          -0.024 - 0.017 * Math.cos(beat * 1.7),
        )
        .premultiply(spine)
      if (wave) {
        target.set(-0.432 + 0.102 * Math.sin(beat * 1.71), 0.816 + 0.034 * Math.sin(beat), -0.206)
        reach(joints, -1, 'wave')
      }
    }
    return joints
  }
}
