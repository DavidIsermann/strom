import { DataTexture, Group, Mesh, MeshLambertMaterial, Raycaster, Vector3 } from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import * as geography from '../long-course'
import { circuits, wittlaer759 } from '../world/course'
import { offset, Path, type XYZ } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { createHedges } from './index'

const route = circuits.long
const sign = route.at(wittlaer759)
const stage = createHedges(geography, () => 3.68)
const layers = stage.root.children.filter((node): node is Mesh => node instanceof Mesh)
afterAll(() => stage.dispose())

function move(s: number) {
  const p = route.at(s)
  stage.update(p.x, p.z, s / 8)
}

describe('Feldhecken', () => {
  it('keeps the continuous road, the recess for marker 759 and the other four signs clear', () => {
    // Full triangles, even transparent corners, unselected detail and 4 cm
    // of wind margin. Each test corridor also has 32 cm at either end.
    function clear(path: Path, left: number, right: number) {
      expect(passages(path, { left, right, floor: -15, height: 12 })(stage.root)).toEqual([])
    }
    clear(route, 1.85, 1.85)
    clear(new Path([offset(sign, 0, 0, -3.1), offset(sign, 0, 0, 3.1)], false), 3.14, 0)
    for (const s of [23645, 25553, 26674, 27755])
      clear(new Path([route.at(s - 7), route.at(s + 7)], false), 10, 10)
  })

  it('keeps the continuous side camera envelope clear even before the shader fade', () => {
    const eyes = new Path(
      Array.from({ length: 135 }, (_, i) => rideCamera(route, 24428 + 2 * i, 'side').eye),
      false,
    )
    const check = passages(eyes, { left: 0.22, right: 0.22, floor: -0.2, height: 0.2 })
    expect(check(stage.root)).toEqual([])
  })

  it('leaves sight lines to both ends of a 4.1 × 2.45 m board and to the rider', () => {
    const ray = new Raycaster()
    const origin = new Vector3(),
      direction = new Vector3()
    function clear(eye: XYZ, target: XYZ, near = 0) {
      origin.copy(eye)
      direction.copy(target).sub(origin)
      ray.near = near
      ray.far = direction.length()
      ray.set(origin, direction.normalize())
      expect(ray.intersectObject(stage.root).length).toBe(0)
    }
    for (const s of [24498, 24514, 24519, 24522]) {
      move(s)
      for (const camera of ['cockpit', 'chase'] as const) {
        const { eye } = rideCamera(route, s, camera)
        for (const along of [-2.05, 2.05])
          for (const y of [0.15, 2.6]) clear(eye, offset(sign, -2.6, y, along))
      }
    }
    for (const s of [24453, 24499, 24509, 24527, 24543, 24583, 24651]) {
      move(s)
      const { eye, target } = rideCamera(route, s, 'side')
      clear(eye, target, 1.45)
    }
  })

  it('keeps a variable tall left edge and occasional low willow clusters', () => {
    const first = route.distances.findIndex((s) => s > 24430)
    const stretch = new Path(geography.route.slice(first, first + 65), false)
    const heights = new Float32Array(21),
      fronts = new Float32Array(21).fill(Infinity)
    const willow = new Set<number>()
    let willowMax = 0,
      behind = 0
    const point = new Vector3()
    for (const { geometry } of layers) {
      const { position, uv } = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i)
        if (point.z < -11260 || point.z > -11080) continue
        const local = stretch.project(point)
        const s = route.distances[first] + local.distance
        const j = Math.floor((s - 24450) / 10)
        if (j < 0 || j >= 21) continue
        const at = stretch.at(local.distance)
        const right = (point.z - at.z) * at.dx - (point.x - at.x) * at.dz
        const h = point.y - 3.68
        if (right > 0) {
          willow.add(j)
          willowMax = Math.max(willowMax, h)
          continue
        }
        if (Math.abs(s - wittlaer759) < 3.1) behind = Math.max(behind, h)
        heights[j] = Math.max(heights[j], h)
        if (uv.getY(i) < 0.75 && h > 0.65) fronts[j] = Math.min(fronts[j], -right)
      }
    }
    expect(Math.max(...heights)).toBeLessThanOrEqual(3.8)
    expect(Math.min(...heights)).toBeGreaterThan(1.8)
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.38)
    expect(Math.min(...fronts)).toBeGreaterThan(2.35)
    expect(fronts.filter((d) => d < 2.66).length).toBeGreaterThanOrEqual(18)
    expect(behind).toBeGreaterThan(3.1)
    expect(behind).toBeLessThan(3.6)
    expect(willow.size).toBeGreaterThan(1)
    expect(willow.size).toBeLessThanOrEqual(6)
    expect(willowMax).toBeLessThan(1.25)
  })

  it('stays within budget with a shadow pass and reuses all buffers while riding', () => {
    const versions = layers.map((m) => m.geometry.index!.version)
    let peak = 0,
      main = 0,
      calls = 0
    for (let s = 20900; s < 24900; s += 0.5) {
      move(s)
      let count = 0,
        regular = 0,
        triangles = 0
      for (const m of layers) {
        if (!m.visible) continue
        const passes = m.castShadow ? 2 : 1
        count += passes
        regular += m.geometry.drawRange.count / 3
        triangles += (passes * m.geometry.drawRange.count) / 3
      }
      main = Math.max(main, regular)
      peak = Math.max(peak, triangles)
      calls = Math.max(calls, count)
    }
    expect(main).toBeGreaterThan(30000)
    expect(peak).toBeLessThanOrEqual(70000)
    expect(calls).toBeLessThanOrEqual(8)
    let bytes = 0
    for (const { geometry } of layers) {
      bytes += geometry.index!.array.byteLength
      for (const attribute of Object.values(geometry.attributes)) bytes += attribute.array.byteLength
    }
    console.info('Feldhecken', { bytes, main, withShadow: peak, calls })
    expect(layers.map((m) => m.geometry.index!.version)).toEqual(versions)
    move(24498)
    expect(layers.every((m) => m.visible && m.receiveShadow)).toBe(true)
    move(24260)
    expect(layers.filter((m) => m.visible)).toHaveLength(1)
    move(0)
    expect(stage.root.visible).toBe(false)
  })

  it('uses a single perforated mipmapped atlas without a browser or asset cache', () => {
    const material = layers[0].material
    if (!(material instanceof MeshLambertMaterial)) throw new Error('Expected shared material')
    expect(
      layers.every(
        (m) => m.material === material && m.customDepthMaterial === layers[0].customDepthMaterial,
      ),
    ).toBe(true)
    const map = material.map
    if (!(map instanceof DataTexture)) throw new Error('Expected a generated atlas')
    expect(map.generateMipmaps).toBe(true)
    const { width, data } = map.image
    if (!data) throw new Error('Empty atlas')
    const tile = width / 4
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        let total = 0
        for (let j = 0; j < tile; j++)
          for (let i = 0; i < tile; i++)
            total += data[4 * ((row * tile + j) * width + col * tile + i) + 3]
        const coverage = total / (tile * tile * 255)
        expect(coverage).toBeGreaterThan(0.14)
        expect(coverage).toBeLessThan(0.45)
      }
  })

  it('detaches and releases each shared resource once', () => {
    const other = createHedges(geography, () => 3)
    const mesh = other.root.children[0] as Mesh
    new Group().add(other.root)
    if (
      !(mesh.material instanceof MeshLambertMaterial) ||
      !mesh.material.map ||
      !mesh.customDepthMaterial
    )
      throw new Error('Missing hedge materials')
    const resources = [mesh.geometry, mesh.material, mesh.material.map, mesh.customDepthMaterial]
    const dispose = resources.map((resource) => vi.spyOn(resource, 'dispose'))
    other.dispose()
    other.dispose()
    expect(other.root.parent).toBeNull()
    expect(other.root.children).toHaveLength(0)
    for (const spy of dispose) expect(spy).toHaveBeenCalledOnce()
  })
})
