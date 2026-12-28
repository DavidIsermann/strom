import {
  type Mesh,
  type MeshStandardMaterial,
  Raycaster,
  ShaderLib,
  Triangle,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { rideCamera, type CameraView } from '../world/rideCamera'
import { basaltStones, bedAt, between, course as height, jointAt, snap, type Bond } from './bond'
import { createOldTowns } from './index'

const lap = circuits.long
const base = 4.68
const towns = createOldTowns(lap.geography, () => base)
const meshes = towns.root.children as Mesh[]
const palace = meshes.find((m) => m.name.includes('Kaiserpfalz'))!
const quay = meshes.find((m) => m.name.includes('Rheinufermauer'))!
afterAll(() => towns.dispose())

const angle = Math.PI / 2 + 0.2225
/** Palace frame: along the river front, above the grass, out towards the Rhine. */
const world = (u: number, y: number, v: number) =>
  new Vector3(
    -2669.74 + u * Math.cos(angle) - v * Math.sin(angle),
    base + y,
    -7758.81 + u * Math.sin(angle) + v * Math.cos(angle),
  )

const ray = new Raycaster()
function distance(from: Vector3, to: Vector3) {
  const reach = from.distanceTo(to)
  ray.set(from, to.clone().sub(from).normalize())
  ray.far = reach
  palace.geometry.setDrawRange(0, Infinity)
  return ray.intersectObject(palace)[0]?.distance ?? Infinity
}

describe('Kaiserpfalz vom Weg', () => {
  it('opens the river wall exactly where the measured elevation shows light', () => {
    const through = (u: number, y: number) => distance(world(u, y, 2), world(u, y, -2.8))
    for (const [u, y] of [
      [18.1, 8.3],
      [18.1, 11.4],
      [14.05, 9.4],
      [22.15, 11.2],
      [27, 11.5],
      [32.05, 11.6],
      [35.75, 12.4],
    ])
      expect(through(u, y), u + ' / ' + y).toBe(Infinity)
    // Basalt bays, the two walled-up slits and the southern quoins stay shut.
    for (const u of [2, 5.45, 7.5, 9.65, 11.9, 16.1, 20.2, 24.6, 29.5, 34.2, 38.6, 41, 43.2, 45, 48.5])
      expect(through(u, 9), String(u)).toBeLessThan(2.4)
  })

  it('follows the broken crest and the tower platform in DOM1', () => {
    // Highest masonry in DOM1 (tile 342/5685, 2022) above 30.5 m NHN.
    const top = (u: number, v: number) => 25 - distance(world(u, 25, v), world(u, -1, v))
    for (const [u, y] of [
      [4.3, 12.8],
      [8.3, 13.3],
      [16.3, 14.3],
      [20.3, 14.4],
      [28.3, 14.8],
      [36.3, 14.8],
      [43.2, 12.8],
      [46.3, 13.2],
    ])
      expect(Math.abs(top(u, -0.7) - y), String(u)).toBeLessThan(0.5)
    expect(top(-10, -4)).toBeCloseTo(3.6, 1)
    expect(top(-1.9, -2.2)).toBeCloseTo(3.6, 1)
  })

  it('leaves the court below the footbridge open as far as the landward arch', () => {
    expect(distance(world(-2.22, 1.3, 0.6), world(-2.22, 1.3, -9))).toBe(Infinity)
    expect(distance(world(-2.3, 6, -2.2), world(-2.3, 1, -2.2))).toBeLessThan(3)
    // Portal and stair beyond: the first hit lies inside the building.
    expect(distance(world(-0.5, 5.2, -2.2), world(2.8, 5.2, -2.2))).toBe(Infinity)
  })

  it('leaves the riding line and all four riding cameras their room', () => {
    const point = new Vector3(),
      middle = new Vector3()
    const nearest = ({ geometry }: Mesh) => {
      const { position } = geometry.attributes
      const index = geometry.index!.array
      const triangles: { t: Triangle; x: number; z: number; r: number }[] = []
      for (let i = 0; i < index.length; i += 3) {
        const t = new Triangle()
        t.setFromAttributeAndIndices(position, index[i], index[i + 1], index[i + 2])
        if (Math.min(t.a.y, t.b.y, t.c.y) > base + 5) continue
        t.getMidpoint(middle)
        const r = Math.max(...[t.a, t.b, t.c].map((p) => middle.distanceTo(p)))
        triangles.push({ t, x: middle.x, z: middle.z, r })
      }
      let road = Infinity,
        lens = Infinity
      for (let s = 28240; s <= 28440; s += 1.5) {
        const p = lap.at(s)
        const rider = [0.3, 1.1, 1.9].map((y) => new Vector3(p.x, p.y + y, p.z))
        const eyes = (['chase', 'side', 'cockpit', 'wide'] as CameraView[]).map((view) =>
          new Vector3().copy(rideCamera(lap, s, view).eye),
        )
        for (const { t, x, z, r } of triangles) {
          const far = Math.hypot(x - p.x, z - p.z) - r
          if (far < road)
            for (const q of rider) road = Math.min(road, t.closestPointToPoint(q, point).distanceTo(q))
          // No eye is farther than nine metres from the rider.
          if (far < lens + 9)
            for (const q of eyes) lens = Math.min(lens, t.closestPointToPoint(q, point).distanceTo(q))
        }
      }
      return { road, lens }
    }
    const wall = nearest(palace)
    expect(wall.road).toBeGreaterThan(3.2)
    expect(wall.lens).toBeGreaterThan(0.35)
    // The lantern post on the unchanged quay stands 2.98 m from the line.
    const lantern = nearest(quay)
    expect(lantern.road).toBeGreaterThan(2.95)
    expect(lantern.lens).toBeGreaterThan(0.15)
    console.info('Freiraum', wall, lantern)
  }, 20000)

  it('drops the undocumented brick wall on the grass slope before the tower', () => {
    const { position } = quay.geometry.attributes
    let south = -Infinity
    for (let i = 0; i < position.count; i++) {
      // Lantern posts stand free. Only masonry reached 2 m of continuous length.
      const x = position.getX(i),
        z = position.getZ(i)
      if (Math.hypot(x + 2660, z + 7789) > 8) south = Math.max(south, z)
    }
    expect(south).toBeLessThan(-7821)
  })

  it('pays for the raised stones only beside the ruin, with 16-bit indices and one mesh', () => {
    const { index, attributes, boundingSphere } = palace.geometry
    expect(index!.array).toBeInstanceOf(Uint16Array)
    let bytes = index!.array.byteLength
    for (const a of Object.values(attributes)) bytes += a.array.byteLength
    expect(bytes).toBeLessThan(1.4 * 1024 * 1024)
    const { x, z } = boundingSphere!.center
    const cost = (d: number) => {
      towns.update(x + d, z, 0)
      return palace.visible ? palace.geometry.drawRange.count / 3 : 0
    }
    expect(cost(0)).toBeLessThan(35000)
    expect(cost(93)).toBeLessThan(9000)
    expect(cost(413)).toBeLessThan(4200)
    expect(cost(1051)).toBe(0)
  })
})

describe('Mauerverband', () => {
  it('keeps every stone between ordered joints and snaps quoins to them', () => {
    for (const bond of ['drums', 'ashlar'] as Bond[])
      for (let row = -3; row < 40; row++) {
        for (let i = -20; i < 130; i++)
          expect(jointAt(bond, i + 1, row) - jointAt(bond, i, row)).toBeGreaterThan(0.22)
        const at = snap(bond, 7.3, row)
        expect(Math.abs(at - 7.3)).toBeLessThan(0.48)
        const stones = between(bond, 2, 9, row)
        expect(stones[0].left).toBeGreaterThanOrEqual(2)
        expect(stones.at(-1)!.right).toBeLessThanOrEqual(9)
        stones.slice(1).forEach((s, i) => expect(s.left).toBe(stones[i].right))
      }
    expect(height).toBe(0.4)
  })

  it('packs broken basalt tightly without overlaps or a repeating size', () => {
    // Photographs of the north face: narrow joints, open wedges at the corners.
    const area = (p: [number, number][]) =>
      p.reduce((sum, [x, y], i) => {
        const [u, v] = p[(i + 1) % p.length]
        return sum + (x * v - u * y) / 2
      }, 0)
    const sizes: number[] = []
    let wall = 0
    for (let row = 0; row < 16; row++)
      for (let i = 0; i < 108; i++) {
        wall += height * (jointAt('drums', i + 1, row) - jointAt('drums', i, row))
        for (const { outline, quad } of basaltStones(i, row)) {
          expect(outline).toHaveLength(8)
          const size = area(outline)
          expect(size).toBeGreaterThan(0.005)
          sizes.push(size)
          for (const [x, y] of quad) {
            expect(y).toBeGreaterThan(bedAt(row, x))
            expect(y).toBeLessThan(bedAt(row + 1, x))
          }
        }
        // Neighbours share a leaning joint and never cross it.
        const own = basaltStones(i, row),
          next = basaltStones(i + 1, row)
        expect(own[0].quad[1][0]).toBeLessThan(next[0].quad[0][0])
        expect(own.at(-1)!.quad[2][0]).toBeLessThan(next.at(-1)!.quad[3][0])
      }
    const sum = sizes.reduce((a, b) => a + b, 0)
    const mean = sum / sizes.length
    const spread = Math.sqrt(sizes.reduce((a, b) => a + (b - mean) ** 2, 0) / sizes.length) / mean
    console.info('Basalt', { cover: sum / wall, spread, stones: sizes.length })
    expect(sum / wall).toBeGreaterThan(0.74)
    expect(sum / wall).toBeLessThan(0.9)
    expect(spread).toBeGreaterThan(0.35)
    for (const row of [0, 6, 10]) expect(bedAt(row, 7.7)).toBe(row * height)
  })

  it('raises the stones by centimetres, not like knobs', () => {
    const { position, finish } = palace.geometry.attributes
    const front = world(0, 0, 0),
      out = world(0, 0, 1).sub(front),
      along = world(1, 0, 0).sub(front)
    const p = new Vector3()
    let foot = 0,
      wall = 0
    for (let i = 0; i < position.count; i++) {
      if (finish.getX(i) % 8 !== 5) continue
      p.fromBufferAttribute(position, i).sub(front)
      const u = p.dot(along),
        v = p.dot(out)
      if (u < 0.05 || u > 49.95 || v < -0.1 || v > 0.5) continue
      if (p.y < 2.4) foot = Math.max(foot, v - 0.12)
      else if (p.y > 4) wall = Math.max(wall, v)
    }
    for (const depth of [foot, wall]) {
      expect(depth).toBeGreaterThan(0.02)
      expect(depth).toBeLessThan(0.05)
    }
  })

  it('hooks into the town shader once, leaves glass alone and frees its table', () => {
    const stage = createOldTowns({ route: [], eastBank: [] }, () => 0)
    const material = (stage.root.children[0] as Mesh).material as MeshStandardMaterial
    const shader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader, {} as WebGLRenderer)
    for (const part of [
      'uniform sampler2D bonds;',
      'vec2 footprint = abs(stepX)+abs(stepY);',
      'diffuseColor.rgb = palaceStone(',
      'if (stoneRelief.z > .5) {',
      'if (vMasonry.z > 3.5 && vMasonry.z < 4.5) {',
    ])
      expect(shader.fragmentShader.split(part)).toHaveLength(2)
    const free = vi.spyOn(shader.uniforms.bonds.value, 'dispose')
    stage.dispose()
    stage.dispose()
    expect(free).toHaveBeenCalledOnce()
  })
})
