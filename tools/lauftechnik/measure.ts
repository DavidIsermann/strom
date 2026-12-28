import { Matrix4, Vector3 } from 'three'
import {
  createMotion,
  travelAt,
  type Footprint,
  type Motion,
  type Pedestrian,
} from '../../src/promenade-people/motion'
import {
  bone,
  createRig,
  hipX,
  leg,
  shoulder,
  sideOffset,
  soleBack,
  soleFront,
} from '../../src/promenade-people/rig'
import type { Outfit } from '../../src/promenade-people/wardrobe'

export type Joints = Matrix4[]
const deg = 180 / Math.PI

/** Pitch of a bone's vertical axis in the sagittal plane, forwards positive. */
const pitch = (m: Matrix4) => Math.atan2(m.elements[6], m.elements[5]) * deg

/** Sagittal angles in degrees for one side, in the usual clinical signs. */
export function angles(joints: Joints, side: 0 | 1) {
  const o = side * sideOffset
  const thigh = pitch(joints[bone.thigh + o])
  const shin = pitch(joints[bone.shin + o])
  const arm = pitch(joints[bone.arm + o])
  return {
    thigh,
    knee: thigh - shin,
    ankle: pitch(joints[bone.foot + o]) - shin,
    arm,
    elbow: pitch(joints[bone.elbow + o]) - arm,
    hip: joints[bone.pelvis].elements[13],
  }
}

/** World position of ankle, knee, hip, both sole pivots and the arm. */
export function skeleton(joints: Joints, side: 0 | 1) {
  const o = side * sideOffset
  const x = (2 * side - 1) * hipX
  const s = (2 * side - 1) * shoulder
  const at = (id: number, px: number, py: number, pz: number) =>
    new Vector3(px, py, pz).applyMatrix4(joints[id])
  return {
    hip: at(bone.pelvis, x, 0, 0),
    knee: at(bone.thigh + o, x, -leg, 0),
    ankle: at(bone.shin + o, x, -2 * leg, 0),
    heel: at(bone.foot + o, x, -0.95, soleBack),
    toe: at(bone.foot + o, x, -0.95, -soleFront),
    shoulder: at(bone.arm + o, s, 0.47, 0),
    elbow: at(bone.arm + o, s, 0.17, 0),
    wrist: at(bone.elbow + o, s, -0.081, 0),
    head: at(bone.head, 0, 0.72, 0),
  }
}

/** Height of the straight route segment ahead of or behind the walker. */
function floor(state: Motion, p: Vector3) {
  const trip = state.trip!
  const ahead = -(p.x - state.x) * Math.sin(trip.heading) - (p.z - state.z) * Math.cos(trip.heading)
  trip.locate(travelAt(trip, trip.elapsed) + ahead, ground)
  return ground.y
}
const ground: Footprint = { x: 0, y: 0, z: 0, heading: 0, slope: 0 }
const tolerance = 1e-6

/** Greatest movement of a sole pivot between frames while it touches the ground. */
export function slip(person: Pedestrian, look: Outfit, speed = look.speed, rate = 120, from = 0) {
  const sample = createMotion(person, speed)
  const pose = createRig()
  const world = new Matrix4()
  const scale = new Vector3(look.width, look.height, look.height)
  const prev = Array.from({ length: 4 }, () => ({ p: new Vector3(), down: false }))
  const p = new Vector3()
  const end = sample(0).trip!.duration + 1.14
  let step = 0,
    drift = 0,
    contacts = 0
  const start = Array.from({ length: 4 }, () => new Vector3())
  for (let i = 0; i <= end * rate; i++) {
    const t = from + i / rate
    const state = sample(t)
    const joints = pose(look, state, t)
    world.makeRotationY(state.heading).scale(scale).setPosition(state.x, state.y, state.z)
    for (let k = 0; k < 4; k++) {
      const side = (k >> 1) as 0 | 1
      p.set(hipX * (2 * side - 1), -0.95, k % 2 ? soleBack : -soleFront)
        .applyMatrix4(joints[bone.foot + side * sideOffset])
        .applyMatrix4(world)
      const down = p.y < floor(state, p) + tolerance
      const old = prev[k]
      if (down && old.down) {
        step = Math.max(step, Math.hypot(p.x - old.p.x, p.z - old.p.z))
        drift = Math.max(drift, Math.hypot(p.x - start[k].x, p.z - start[k].z))
        contacts++
      } else if (down) start[k].copy(p)
      old.p.copy(p)
      old.down = down
    }
  }
  return { step, drift, contacts }
}
