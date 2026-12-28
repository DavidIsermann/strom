import { type BufferGeometry, type Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createLoft } from './loft'
import { tailor } from './model'
import { createMotion, type Pedestrian } from './motion'
import { bone, createRig, jointCount, shoulder, sideOffset } from './rig'
import { sportswear } from './sportswear'
import { dress, fabric as f } from './wardrobe'

const cuts = [0, 1, 2, 3]

const keyAt = (position: ReturnType<BufferGeometry['getAttribute']>, i: number) =>
  new Vector3()
    .fromBufferAttribute(position, i)
    .toArray()
    .map((n) => Math.round(n * 1e6))
    .join()

/** Ignore the UV splits and independent cloth/skin normals. A welded edge
 * must occur once in each winding except at the wrist and inside the neck. */
function openings(mesh: BufferGeometry) {
  const p = mesh.getAttribute('position')
  const joints = mesh.getAttribute('figureJoints')
  const index = mesh.index!.array
  const vertices = new Map<string, number>()
  const canonical = Array.from({ length: p.count }, (_, i) => {
    const key = keyAt(p, i)
    if (!vertices.has(key)) vertices.set(key, i)
    return vertices.get(key)!
  })
  const edge = new Map<number, number>()
  for (let i = 0; i < index.length; i += 3) {
    const dye = joints.getW(index[i])
    if (dye === f.frame || dye === f.brass) continue // separate zip and slider
    for (let k = 0; k < 3; k++) {
      const a = canonical[index[i + k]],
        b = canonical[index[i + ((k + 1) % 3)]]
      if (a === b || edge.has(a * p.count + b)) throw Error('Collapsed or overlapping seam')
      if (!edge.delete(b * p.count + a)) edge.set(a * p.count + b, a)
    }
  }
  return [...edge.values()].map((i) => Math.round(p.getY(i) * 1000))
}

// Mirror the two-joint pose and the outside-of-elbow compensation in batches.ts.
function skinned(mesh: BufferGeometry, i: number, joints: Matrix4[]) {
  const skin = mesh.getAttribute('figureJoints')
  const a = skin.getX(i),
    b = skin.getY(i),
    weight = skin.getZ(i)
  const p = new Vector3().fromBufferAttribute(mesh.getAttribute('position'), i)
  const point = p.clone().applyMatrix4(joints[a]).lerp(p.clone().applyMatrix4(joints[b]), weight)
  if (weight > 0 && weight < 1 && (a === bone.elbow || a === bone.elbow + sideOffset)) {
    const axis = new Vector3()
      .setFromMatrixColumn(joints[a], 2)
      .lerp(new Vector3().setFromMatrixColumn(joints[b], 2), weight)
    point.addScaledVector(axis, p.z * (1 / Math.max(0.58, axis.length()) - 1))
  }
  return point
}

describe('RHP1 tailoring', () => {
  it('reserves the extra geometry for the four near portrait cuts', () => {
    for (const style of cuts) {
      const mesh = tailor(2, style, true)
      const joints = mesh.getAttribute('figureJoints')
      expect(mesh.index!.count / 3).toBeLessThanOrEqual(11000)
      expect(Object.values(mesh.attributes).every((a) => a.array.every(Number.isFinite))).toBe(true)
      expect(
        mesh.index!.array.every(
          (i) =>
            i < joints.count &&
            joints.getX(i) >= 0 &&
            joints.getY(i) >= 0 &&
            joints.getX(i) < jointCount &&
            joints.getY(i) < jointCount &&
            joints.getZ(i) >= 0 &&
            joints.getZ(i) <= 1,
        ),
      ).toBe(true)
      expect(tailor(2, style).index!.count / 3).toBe([8120, 8130, 7894, 8050][style])
    }
    expect(tailor(1).index!.count / 3).toBe(1398)
    expect(tailor(0).index!.count / 3).toBe(321)
  })

  it.each(cuts)('sews both armholes and the collar into cut %i without gaps', (style) => {
    const { loft, build } = createLoft(true)
    sportswear(loft, style)
    const mesh = build()
    const rims = openings(mesh)
    const p = mesh.getAttribute('position')
    const joints = mesh.getAttribute('figureJoints')
    // The overlap with the RHP1 neck uses exactly its smoothstep weight.
    const blend = (0.534 - 0.495) / 0.085
    const weight = blend * blend * (3 - 2 * blend)
    let inner = 0
    for (let i = 0; i < p.count; i++) {
      if (joints.getY(i) !== bone.head || Math.abs(p.getY(i) - 0.534) > 1e-6) continue
      expect(joints.getZ(i)).toBeCloseTo(weight, 6)
      inner++
    }
    expect(inner).toBe(40)
    expect(rims.filter((y) => y === 534)).toHaveLength(40)
    expect(rims.filter((y) => y === -81)).toHaveLength(48)
    expect(rims).toHaveLength(88)
  })

  it.each(cuts)(
    'keeps the shoulder and wrist seams closed while bending both elbows in cut %i',
    (style) => {
      const mesh = tailor(2, style, true)
      const skin = mesh.getAttribute('figureJoints'),
        pos = mesh.getAttribute('position')
      const pose = createRig()
      const seams: number[][] = []
      const elbows: number[][] = []
      for (const offset of [0, sideOffset]) {
        const matches = new Map<string, number>()
        const edge: number[] = [],
          elbow: number[] = []
        for (let i = 0; i < pos.count; i++) {
          const a = skin.getX(i),
            b = skin.getY(i)
          const wrist = Math.abs(pos.getY(i) + 0.081) < 1e-6
          if (a === bone.elbow + offset && skin.getZ(i) === 0.5) elbow.push(i)
          if (
            (a === bone.spine && b === bone.arm + offset && skin.getZ(i) === 0) ||
            (wrist && a === bone.elbow + offset)
          )
            edge.push(i)
          if ((a === bone.spine && skin.getW(i) === f.shirt) || (wrist && a === bone.hand + offset))
            matches.set(keyAt(pos, i), i)
        }
        for (const i of edge) {
          const key = keyAt(pos, i)
          const other = matches.get(key)
          if (other === undefined) throw Error('Missing torso or palm stitch ' + key)
          seams.push([i, other])
        }
        expect(edge.length).toBeGreaterThanOrEqual(48)
        expect(elbow.length).toBeGreaterThanOrEqual(24)
        elbows.push(elbow)
      }
      let gap = 0,
        radius = Infinity
      for (const action of ['walk', 'run', 'stand', 'sit'] as const) {
        const actor: Pedestrian = { x: 0, y: 0, z: 0, heading: 0, action, path: [{ x: 0, y: 0, z: -8 }] }
        const outfit = {
          ...dress(actor, style),
          style,
          phone: action === 'stand',
          cup: action === 'sit',
          pack: action === 'walk',
        }
        const motion = createMotion(actor, outfit.speed)
        for (let n = 0; n < 16; n++) {
          const time = n * 0.23
          const joints = pose(outfit, motion(time), time)
          for (const [a, b] of seams)
            gap = Math.max(gap, skinned(mesh, a, joints).distanceTo(skinned(mesh, b, joints)))
          elbows.forEach((rim, side) => {
            const center = new Vector3((2 * side - 1) * shoulder, 0.17, 0).applyMatrix4(
              joints[bone.arm + side * sideOffset],
            )
            for (const i of rim) radius = Math.min(radius, skinned(mesh, i, joints).distanceTo(center))
          })
        }
      }
      expect(gap).toBeLessThan(0.00001)
      expect(radius).toBeGreaterThan(0.022)
    },
  )
})
