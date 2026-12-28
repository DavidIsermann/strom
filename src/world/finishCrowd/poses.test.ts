import { Matrix4, Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { tailor } from '../../promenade-people/model'
import { bone, fingers, sideOffset } from '../../promenade-people/rig'
import { crew, outfit } from './crew'
import { createPose, mood } from './pose'
import { body } from './sites'

const standing = { x: 0, y: 0, z: 0, heading: 0, distance: 0, speedFraction: 0, slope: 0, turn: 0 }
/** Seconds of an approach at 8 m/s, with the rider seen from both sides. */
const times = Array.from({ length: 700 }, (_, i) => i / 30)
const ahead = (t: number) => 110 - 8 * t
const gaze = (t: number) => Math.atan2(ahead(t) + 3, 5) - 0.7

type Point = { v: Vector3; a: number; b: number; w: number }
const clothes = [0, 1, 2, 3].map((style) => points(tailor(2, style)))
function points(geometry: BufferGeometry) {
  const { position, figureJoints } = geometry.attributes
  const list: Point[] = []
  for (let i = 0; i < position.count; i++)
    list.push({
      v: new Vector3().fromBufferAttribute(position, i),
      a: figureJoints.getX(i),
      b: figureJoints.getY(i),
      w: figureJoints.getZ(i),
    })
  return list
}
function skin({ v, a, b, w }: Point, joints: Matrix4[], target: Vector3) {
  target.copy(v).applyMatrix4(joints[a])
  return w > 0 ? target.lerp(v.clone().applyMatrix4(joints[b]), w) : target
}
const isHand = (side: number) => (p: Point) =>
  (p.a === bone.hand + side * sideOffset || p.a === fingers + side) && p.v.y < -0.1
const isForearm = (side: number) => (p: Point) => p.a === bone.elbow + side * sideOffset && p.v.y < 0.12

describe.each(crew.map((person, member) => ({ member, ...person })))(
  'person $member',
  ({ member, style }) => {
    const look = outfit(member)
    const pose = createPose()
    const at = (t: number) => pose(member, look, standing, t, gaze(t), ahead(t))

    it('moves smoothly and keeps every bone attached', () => {
      const elbow = new Vector3(),
        wrist = new Vector3(),
        p = new Vector3()
      const before = [0, 1].map(() => new Vector3())
      let fastest = 0
      for (const t of times) {
        const joints = at(t)
        expect(joints.every((m) => m.elements.every(Number.isFinite))).toBe(true)
        for (const side of [0, 1]) {
          const o = side * sideOffset,
            x = side ? 0.188 : -0.188
          // Both bones meet at the joint they share.
          elbow.set(x, 0.17, 0).applyMatrix4(joints[bone.arm + o])
          expect(elbow.distanceTo(p.set(x, 0.17, 0).applyMatrix4(joints[bone.elbow + o]))).toBeLessThan(
            1e-6,
          )
          wrist.set(x, -0.081, 0).applyMatrix4(joints[bone.elbow + o])
          expect(wrist.distanceTo(p.set(x, -0.081, 0).applyMatrix4(joints[bone.hand + o]))).toBeLessThan(
            1e-6,
          )
          for (const id of [bone.arm, bone.elbow, bone.hand])
            expect(joints[id + o].determinant()).toBeCloseTo(1, 5)
          if (t > 0) fastest = Math.max(fastest, 30 * wrist.distanceTo(before[side]))
          before[side].copy(wrist)
        }
      }
      expect(fastest).toBeLessThan(3)
    })

    it('stays inside its own space with the hands outside the body', () => {
      const p = new Vector3()
      const list = clothes[style]
      let reach = 0,
        top = 0,
        depth = -9,
        crossed = 0,
        bent = 0
      for (let k = 0; k < times.length; k += 5) {
        const joints = at(times[k])
        const spine = joints[bone.spine].clone().invert(),
          head = joints[bone.head].clone().invert()
        const inner = [-9, 9]
        for (const point of list) {
          // Cups and phones that nobody holds have an empty matrix.
          if (!joints[point.a].elements[15]) continue
          skin(point, joints, p)
          reach = Math.max(reach, Math.hypot(p.x * look.width, p.z * look.height))
          top = Math.max(top, p.y * look.height)
          for (const side of [0, 1])
            if (isHand(side)(point) || isForearm(side)(point)) {
              const chest = p.clone().applyMatrix4(spine)
              if (isHand(side)(point))
                inner[side] = side ? Math.min(inner[1], chest.x) : Math.max(inner[0], chest.x)
              // Ellipsoids inside the shirt and the skull.
              if (chest.y > 0.02 && chest.y < 0.46)
                depth = Math.max(depth, 1 - Math.hypot(chest.x / 0.15, chest.z / 0.1))
              p.applyMatrix4(head)
              depth = Math.max(
                depth,
                1 - Math.hypot(p.x / 0.08, (p.y - 0.675) / 0.12, (p.z + 0.02) / 0.1),
              )
            }
        }
        crossed = Math.max(crossed, inner[0] - inner[1])
        for (const o of [0, sideOffset]) {
          const fore = new Vector3().setFromMatrixColumn(joints[bone.elbow + o], 1),
            hand = new Vector3().setFromMatrixColumn(joints[bone.hand + o], 1)
          bent = Math.max(bent, fore.angleTo(hand))
        }
      }
      expect(reach).toBeLessThan(body.reach)
      expect(top).toBeLessThan(body.height)
      expect(depth).toBeLessThanOrEqual(0)
      expect(crossed).toBeLessThan(0.02)
      expect(bent).toBeLessThan(1.25)
    })
  },
)

it('depends on time and distance only, and never applauds in step', () => {
  const pose = createPose()
  const look = outfit(1)
  const first = pose(1, look, standing, 7.3, 0.4, 20).map((m) => m.toArray())
  pose(1, look, standing, 99, -2, -30)
  expect(pose(1, look, standing, 7.3, 0.4, 20).map((m) => m.toArray())).toEqual(first)
  expect(new Set(crew.map((p) => p.rate)).size).toBe(crew.length)
  for (let i = 0; i < crew.length; i++)
    for (const [distance, least, most] of [
      [150, 0, 0.1],
      [20, 0.9, 1],
      [-90, 0, 0.1],
    ])
      for (let t = 0; t < 60; t += 0.7) {
        const { clap } = mood(i, t, distance)
        expect(clap).toBeGreaterThanOrEqual(least)
        expect(clap).toBeLessThanOrEqual(most)
      }
  // Someone is always between two gestures of the others.
  for (let t = 0; t < 40; t += 0.5) {
    const up = crew.map((_, i) => mood(i, t, 8).up)
    expect(Math.min(...up)).toBeLessThan(0.6)
  }
})
