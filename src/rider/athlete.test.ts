import { Box3, Color, Mesh, SkinnedMesh, Vector3 } from 'three'
import type { BufferGeometry, Group, MeshStandardMaterial } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { crankLength, hood, pedalWidth } from './bicycle'
import { createJerseyPreview, createRider, type RiderStyle } from './index'
import { sleeveSegments } from './sleeve'

const style: RiderStyle = {
  jersey: '#ff4824',
  bike: '#f5efdf',
  helmet: '#faf6ef',
  skin: '#bd7855',
  build: 'regular',
  wheels: 'classic',
  kit: 'rhein',
}

function mesh(root: Group, name: string) {
  return root.getObjectByName(name) as Mesh<BufferGeometry, MeshStandardMaterial>
}
const shirtName = 'Jersey, pockets and binding'

describe('athlete selection', () => {
  it('keeps profiles without an athlete identical to the explicit man', () => {
    const legacy = createRider(style)
    const man = createRider({ ...style, athlete: 'man' })
    expect(legacy.root.getObjectByName('Braided hair')).toBeUndefined()
    expect(man.root.getObjectByName('Braided hair')).toBeUndefined()
    for (const name of [
      shirtName,
      'Right arm',
      'Right leg',
      'Face and ears',
      'Neck',
      'Straps and eyewear',
    ]) {
      const a = mesh(legacy.root, name)
      const b = mesh(man.root, name)
      expect(a.scale.equals(b.scale)).toBe(true)
      for (const [key, attribute] of Object.entries(a.geometry.attributes)) {
        const other = b.geometry.getAttribute(key)
        expect(other.count).toBe(attribute.count)
        expect(attribute.array.every((value, i) => value === other.array[i])).toBe(true)
      }
    }
    legacy.dispose()
    man.dispose()
  })

  it('changes the cut, seat and portrait while preserving mouth contact', () => {
    const man = createRider(style)
    const woman = createRider({ ...style, athlete: 'woman' })
    function rightEdge(root: Group, name: string) {
      const { geometry } = mesh(root, name)
      geometry.computeBoundingBox()
      return geometry.boundingBox!.max.x
    }
    expect(rightEdge(woman.root, shirtName)).toBeLessThan(rightEdge(man.root, shirtName))
    expect(rightEdge(woman.root, 'Right leg')).toBeGreaterThan(rightEdge(man.root, 'Right leg'))
    const face = (root: Group) => mesh(root, 'Face and ears').geometry.getAttribute('position')
    const a = face(man.root),
      b = face(woman.root)
    const mouth = new Vector3(0, -0.068, -0.096)
    const point = new Vector3()
    let jawChange = 0,
      mouthChange = 0,
      samples = 0
    for (let i = 0; i < a.count; i++) {
      point.fromBufferAttribute(a, i)
      if (point.y < -0.08) jawChange = Math.max(jawChange, Math.abs(point.x - b.getX(i)))
      if (point.distanceTo(mouth) < 0.003) {
        mouthChange = Math.max(mouthChange, point.distanceTo(new Vector3().fromBufferAttribute(b, i)))
        samples++
      }
    }
    expect(jawChange).toBeGreaterThan(0.004)
    expect(samples).toBeGreaterThan(0)
    expect(mouthChange).toBeLessThan(0.002)
    man.dispose()
    woman.dispose()
  })

  it.each([
    ['slim', 'solid', '#f4d0b1'],
    ['regular', 'rhein', '#e6ac81'],
    ['strong', 'leader', '#bd7855'],
    ['slim', 'tide', '#946044'],
    ['regular', 'alpine', '#694132'],
    ['strong', 'violet', '#422b24'],
  ] as const)(
    'fits the %s woman in %s, skin %s, to the same bike and printed kit',
    (build, kit, skin) => {
      const look: RiderStyle = { ...style, build, kit, skin, athlete: 'woman' }
      const rider = createRider(look)
      const card = createJerseyPreview(look)
      const { root } = rider
      const shirt = mesh(root, shirtName)
      const preview = mesh(card.root, shirtName)
      expect(preview.material.normalMap).toBe(shirt.material.normalMap)
      expect(new Box3().setFromObject(card.root, true).getCenter(new Vector3()).length()).toBeLessThan(
        1e-6,
      )
      const neck = mesh(root, 'Neck')
      const color = new Color().fromBufferAttribute(neck.geometry.getAttribute('color'), 0)
      expect(color.getHexString()).toBe(skin.slice(1))
      for (const name of [
        'Face and ears',
        'Right arm skin',
        'Left arm skin',
        'Right leg skin',
        'Left leg skin',
      ]) {
        expect(mesh(root, name).material).toBe(neck.material)
      }
      for (const part of [preview, shirt, mesh(root, 'Left arm'), mesh(root, 'Right arm')]) {
        const uv = part.geometry.getAttribute('uv')
        expect(uv.count).toBe(part.geometry.getAttribute('position').count)
        expect(uv.array.every((n) => n >= 0 && n <= 1)).toBe(true)
        expect(part.material.map).toBe(shirt.material.map)
      }
      root.rotation.y = 0.56
      root.position.set(1, 2, -3)
      const crank = root.getObjectByName('Crank')!
      for (const effort of [0.2, 1]) {
        for (let frame = 0; frame < 16; frame++) {
          rider.update(1 / 24, 10, 90, effort)
          root.updateMatrixWorld(true)
          for (const side of [-1, 1]) {
            const prefix = side > 0 ? 'Right' : 'Left'
            const arm = root.getObjectByName(prefix + ' arm') as SkinnedMesh
            const leg = root.getObjectByName(prefix + ' leg') as SkinnedMesh
            const shoe = root.getObjectByName(prefix + ' shoe')!
            const pedal = crank.localToWorld(new Vector3(side * pedalWidth, 0, -side * crankLength))
            const wrist = arm.skeleton.bones[2].localToWorld(new Vector3(0, -0.262, 0))
            const grip = arm.parent!.localToWorld(hood(side).add(new Vector3(0, 0.022, 0.083)))
            const ankle = leg.skeleton.bones[2].localToWorld(new Vector3(0, -0.433, 0))
            expect(wrist.distanceTo(grip)).toBeLessThan(0.0001)
            expect(shoe.getWorldPosition(new Vector3()).distanceTo(pedal)).toBeLessThan(1e-6)
            expect(ankle.distanceTo(shoe.localToWorld(new Vector3(0, 0.099, 0.116)))).toBeLessThan(
              0.0001,
            )
          }
        }
      }
      // The first sleeve ring is weighted to the torso. It must still match
      // the new armhole on both sides after the sprint and root transform.
      const positions = shirt.geometry.getAttribute('position')
      const panel = Array.from({ length: positions.count }, (_, i) =>
        new Vector3().fromBufferAttribute(positions, i),
      )
      for (const side of ['Left arm', 'Right arm']) {
        const arm = mesh(root, side)
        const local = shirt.matrixWorld.clone().invert().multiply(arm.matrixWorld)
        for (let i = 0; i < sleeveSegments; i++) {
          const point = arm.getVertexPosition(i, new Vector3()).applyMatrix4(local)
          expect(panel.some((p) => p.distanceToSquared(point) < 1e-12)).toBe(true)
        }
      }
      card.dispose()
      rider.dispose()
    },
  )

  it('anchors the braid at the helmet, moves the tip consistently and frees it within budget', () => {
    function ride(fps: number) {
      const rider = createRider({ ...style, athlete: 'woman' })
      const hair = mesh(rider.root, 'Braided hair') as SkinnedMesh<BufferGeometry, MeshStandardMaterial>
      expect(hair.parent?.name).toBe('Head')
      let calls = 0,
        triangles = 0
      rider.root.traverse((node) => {
        if (!(node instanceof Mesh)) return
        calls++
        triangles += node.geometry.index.count / 3
      })
      expect(2 * calls).toBeLessThanOrEqual(72)
      expect(2 * triangles).toBeLessThan(200000)
      const position = hair.geometry.getAttribute('position')
      expect(hair.geometry.getAttribute('skinWeight').count).toBe(position.count)
      expect(hair.geometry.getAttribute('uv').count).toBe(position.count)
      for (const attribute of Object.values(hair.geometry.attributes))
        expect(attribute.array.every(Number.isFinite)).toBe(true)
      const tip = position.count - 1
      const start = new Vector3().fromBufferAttribute(position, tip)
      for (let i = 0; i < fps; i++) rider.update(1 / fps, 9, 83, 0.92)
      rider.root.updateMatrixWorld(true)
      const end = hair.getVertexPosition(tip, new Vector3())
      expect(
        hair
          .getVertexPosition(0, new Vector3())
          .distanceTo(new Vector3().fromBufferAttribute(position, 0)),
      ).toBeLessThan(1e-6)
      expect(end.distanceTo(start)).toBeGreaterThan(0.002)
      expect(end.distanceTo(start)).toBeLessThan(0.05)
      const freeMap = vi.spyOn(hair.material.map!, 'dispose')
      const freeBones = vi.spyOn(hair.skeleton, 'dispose')
      rider.dispose()
      expect(freeMap).toHaveBeenCalledOnce()
      expect(freeBones).toHaveBeenCalledOnce()
      return end
    }
    expect(ride(30).distanceTo(ride(120))).toBeLessThan(1e-6)
  })
})
