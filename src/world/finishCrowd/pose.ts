import { Matrix4, Vector3 } from 'three'
import type { Motion } from '../../promenade-people/motion'
import {
  bone,
  cap,
  createRig,
  fingers,
  hair,
  neck,
  shoulder,
  sideOffset,
  tail,
  watch,
} from '../../promenade-people/rig'
import type { Outfit } from '../../promenade-people/wardrobe'
import { clamp } from '../path'
import { crew } from './crew'

/** Bones of the arm in the bind pose, in units of the body height. */
const upper = 0.3,
  lower = 0.251,
  wrist = -0.081,
  knuckles = -0.164
/** An arm never locks straight. */
const longest = 0.545

/**
 * One arm in the frame of the chest, written for the right side. The wrist position is followed by the
 * direction of the fingers (0 down, π/2 forward, π up), their turn towards the other hand, the tilt to
 * the side, the roll of the palm, the bend of the fingers and the side to which the elbow points.
 */
type Arm = readonly [
  x: number,
  y: number,
  z: number,
  lift: number,
  inward: number,
  tilt: number,
  roll: number,
  curl: number,
  outward: number,
  down: number,
  back: number,
]
const arms = {
  hang: [0.226, -0.052, -0.055, 0.14, 0, 0.02, 0.1, 0.42, 0.3, 0, 1],
  // Loosely in front of the body, about to clap again.
  ready: [0.059, 0.185, -0.262, 1.75, 0.16, 0, -0.1, 0.24, 0.66, 0.68, 0.36],
  hips: [0.243, 0.1, -0.03, 0.95, 0.1, 0.05, 0.1, 0.5, 1, 0, 0.62],
  clap: [0.046, 0.292, -0.292, 2.12, 0.1, 0, 0, 0.12, 0.66, 0.74, 0.3],
  // Applause in front of the face, for a rider who is already close.
  high: [0.048, 0.5, -0.335, 2.6, 0.08, 0, 0, 0.12, 0.72, 0.6, 0.2],
  raise: [0.352, 0.79, -0.13, 2.95, 0, -0.16, 1.3, 0.16, 1, 0.12, 0],
  wave: [0.366, 0.735, -0.19, 2.9, 0, -0.12, 1.4, 0.1, 1, 0.3, 0],
  fist: [0.32, 0.73, -0.2, 2.9, 0, -0.05, 0.9, 1.42, 1, 0.3, 0],
} satisfies Record<string, Arm>

const smooth = (t: number) => {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}
const tau = 2 * Math.PI

/** Metres of the rider before the line at which people get going, and how lively they stay behind it. */
export const applause = { from: 95, full: 38, until: -30, gone: -70 } as const
/** The high gestures belong to the last metres. */
export const cheer = { from: 27, full: 15, until: -16, gone: -28 } as const
function envelope(
  ahead: number,
  { from, full, until, gone }: Record<'from' | 'full' | 'until' | 'gone', number>,
) {
  return smooth((from - ahead) / (from - full)) * smooth((ahead - gone) / (until - gone))
}

/**
 * What the arms of a member do. A pure function of time and of the rider's distance, so that a jump, a
 * pause and a replay need no history. Exported for the tests.
 */
export function mood(member: number, time: number, ahead: number) {
  const phase = (0.29 + member * 0.382) % 1
  const energy = envelope(ahead, applause)
  // Rounds of applause of a few seconds each. Close to the rider there are hardly any breaks.
  const round = Math.sin(time * (0.52 + 0.17 * phase) + tau * phase)
  const clap = smooth((round + 2.6 * energy - 0.95) * 1.4)
  const turn = Math.sin(time * (0.83 + 0.21 * phase) + tau * (phase * 1.7 + 0.21))
  const up = envelope(ahead, cheer) * smooth((turn + 0.32) * 1.5)
  return { energy, clap, up }
}

export function createPose() {
  const rig = createRig()
  const matrix = new Matrix4(),
    back = new Matrix4(),
    twist = new Matrix4()
  const start = new Vector3(),
    elbow = new Vector3(),
    end = new Vector3(),
    ray = new Vector3(),
    x = new Vector3(),
    y = new Vector3(),
    z = new Vector3(),
    hinge = new Vector3(),
    palm = new Vector3(),
    pivot = new Vector3()
  const arm = new Float64Array(11)

  /** Moves a joint so that a point of the bind pose lies at `to`. */
  function anchor(m: Matrix4, to: Vector3, px: number, py: number) {
    pivot.set(px, py, 0).applyMatrix4(m)
    return m.setPosition(pivot.subVectors(to, pivot))
  }
  /** Basis of a limb along `y`, turned about it towards `side`. */
  function basis(m: Matrix4, side: Vector3) {
    x.copy(side).addScaledVector(y, -side.dot(y)).normalize()
    return m.makeBasis(x, y, z.crossVectors(x, y))
  }

  function reach(joints: Matrix4[], sign: -1 | 1, outfit: Outfit) {
    const [px, py, pz, lift, inward, tilt, roll, curl, outward, down, behind] = arm
    const side = sign > 0 ? 1 : 0
    const offset = side * sideOffset
    const sx = shoulder * sign
    const spine = joints[bone.spine]
    start.set(sx, 0.47, 0)
    ray.set(sign * px, py, pz).sub(start)
    const length = Math.min(longest, ray.length())
    ray.normalize()
    end.copy(start).addScaledVector(ray, length)
    const near = (upper * upper - lower * lower + length * length) / (2 * length)
    elbow.set(sign * outward, -down, behind)
    elbow
      .addScaledVector(ray, -elbow.dot(ray))
      .setLength(Math.sqrt(Math.max(0, upper * upper - near * near)))
      .addScaledVector(ray, near)
      .add(start)

    // The elbow bends about one axis. Share the rest of the turn between shoulder, forearm and wrist.
    x.subVectors(elbow, start)
    z.subVectors(end, elbow)
    hinge.crossVectors(x, z).normalize()
    y.subVectors(start, elbow).normalize()
    palm.set(y.y, -y.x, 0).normalize().lerp(hinge, 0.5)
    anchor(basis(joints[bone.arm + offset], palm), start, sx, 0.47).premultiply(spine)

    const hand = joints[bone.hand + offset]
    hand
      .makeRotationY(sign * inward)
      .multiply(twist.makeRotationZ(sign * tilt))
      .multiply(twist.makeRotationX(lift))
      .multiply(twist.makeRotationY(sign * roll))
    palm.setFromMatrixColumn(hand, 0)
    y.subVectors(elbow, end).normalize()
    palm.addScaledVector(y, -palm.dot(y)).normalize().lerp(hinge, 0.45)
    const fore = joints[bone.elbow + offset]
    anchor(basis(fore, palm), elbow, sx, 0.17).premultiply(spine)
    anchor(hand, end, sx, wrist).premultiply(spine)
    const knuckle = joints[fingers + side].makeRotationZ(-sign * curl)
    anchor(knuckle, start.set(sx, knuckles, 0), sx, knuckles).premultiply(hand)
    if (!side && outfit.style === 2) joints[watch].copy(fore)
  }

  const blend = (to: Arm, t: number) => {
    if (t > 0) for (let i = 0; i < arm.length; i++) arm[i] += (to[i] - arm[i]) * t
  }

  const upperBody = [bone.spine, bone.head, bone.glasses, cap, hair, tail]
  const skull = upperBody.slice(1)
  function turn(joints: Matrix4[], parts: number[], pitch: number, yaw: number) {
    // Turn about the joint in the posed frame so that glasses, cap and hair stay attached.
    matrix.makeRotationY(yaw).multiply(twist.makeRotationX(pitch))
    back.makeTranslation(-pivot.x, -pivot.y, -pivot.z)
    matrix.setPosition(pivot).multiply(back)
    for (const part of parts) if (joints[part].elements[15]) joints[part].premultiply(matrix)
  }

  /**
   * `gaze` is the angle to the rider, positive to the left, and `ahead` the rider's distance to the line.
   * The legs come from the shared rig. The arms always use the solver below, so nothing jumps between gestures.
   */
  return function pose(
    member: number,
    outfit: Outfit,
    state: Motion,
    time: number,
    gaze: number,
    ahead: number,
  ) {
    const joints = rig(outfit, state, time)
    const { rest, cheer: high, hand, rate } = crew[member]
    const { energy, clap, up } = mood(member, time, ahead)
    const phase = tau * outfit.phase
    const beat = time * rate * Math.PI + phase
    const sway = Math.sin(time * 1.31 + phase)

    // Follow the rider mostly with the head, a little with the shoulders.
    const look = 1.12 * Math.tanh(gaze / 1.12) * (0.35 + 0.65 * energy)
    pivot.set(0, 0.08, 0).applyMatrix4(joints[bone.spine])
    turn(joints, upperBody, -0.035 - 0.05 * energy * (1 - up) - 0.012 * sway, 0.24 * look)
    pivot.set(0, neck, -0.033).applyMatrix4(joints[bone.head])
    turn(joints, skull, 0.025 * Math.sin(time * 2.1 + 2 * phase) * energy, 0.72 * look)

    for (const sign of [-1, 1] as const) {
      const lead = sign === hand
      arm.set(arms[rest])
      arm[1] += 0.006 * sway
      arm[2] -= 0.008 * sway * sign
      blend(arms.clap, clap)
      // The leading hand strikes, the other one gives way a little.
      const open = clap * (0.052 + 0.03 * energy) * Math.abs(Math.sin(beat))
      if (high === 'high') blend(arms.high, up)
      else if (high === 'raise' || lead) {
        blend(arms[high], up)
        const swing = Math.sin(time * (high === 'wave' ? 6.1 : 4.3) + phase + sign * 0.3)
        if (high === 'wave') {
          arm[0] += 0.05 * swing * up
          arm[5] -= 0.24 * swing * up
        } else arm[1] += 0.028 * swing * up
      } else blend(arms[rest], up)
      const together = high === 'high' ? 1 : 1 - up
      arm[0] += open * together * (lead ? 1.25 : 0.75)
      arm[4] -= open * together * 1.6
      arm[1] += open * together * (lead ? 0.25 : -0.1)
      reach(joints, sign, outfit)
    }
    return joints
  }
}
