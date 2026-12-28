import { readFileSync } from 'node:fs'
import {
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Points,
  Raycaster,
  Scene,
  Vector3,
} from 'three'
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { reflectedLamps } from '../../src/flusslicht/lamps'
import { silhouettes } from '../../src/flusslicht/silhouettes'
import { createHavelBridges } from '../../src/havelbruecken'
import type { Span } from '../../src/havelbruecken/model'
import type { Circuit } from '../../src/world/course'
import { Path, offset, type XYZ } from '../../src/world/path'
import survey from '../../src/havelbruecken/survey.json'
import { passages } from '../clearance/passages'

type Data = { route: XYZ[]; spans: Span[]; underpasses: Span[] }
// A few synthetic tangents in the same frame exercise the builder in a bare checkout.
// Supply the entire riding line for the graded clearance test, including the AVUS turn.
function fixture(): Data {
  const data: Data = { route: [], spans: [], underpasses: [] }
  const add = (name: string, x: number, z: number, y: number, angle: number, half: number) => {
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    const p = (s: number) => ({ x: x + s * dx, y, z: z + s * dz })
    data.route.push(p(-95), p(-half))
    const from = new Path(data.route, false).length
    for (let i = 1; i <= 16; i++) data.route.push(p(half * (i / 8 - 1)))
    data.route.push(p(95))
    const spans = name === 'Stößenseebrücke' ? data.underpasses : data.spans
    spans.push({ name, from, to: from + 2 * half })
  }
  add('Stößenseebrücke', -2350.88, -2148.61, 3.36, -0.725, 14.4)
  add('Heerstraßenbrücke', 592.64, -2046.19, 31.74, -0.106, 41.4)
  add('Jafféstraße', 1282.27, -1063.1, 27.78, 0.564, 19.8)
  add('Messedamm', 1465.17, -929.76, 24.17, 2.195, 32.4)
  return data
}

const input = process.env.HAVEL_COURSE
const [integrated] = Object.values(
  import.meta.glob<Data>('../../src/havel-course/index.ts', { eager: true }),
)
const data: Data = input ? JSON.parse(readFileSync(input, 'utf-8')) : (integrated ?? fixture())
const course = Object.assign(new Path(data.route), { geography: data }) as unknown as Circuit
const centers = [...data.underpasses, ...data.spans].map(({ from, to }) => course.at((from + to) / 2))
let stage: ReturnType<typeof createHavelBridges>
function view(p: XYZ, t = 0) {
  stage.update(p.x, p.z, t)
  const list: (Mesh | Points)[] = []
  stage.root.traverseVisible((node) => {
    if (node instanceof Mesh || node instanceof Points) list.push(node)
  })
  return list
}

describe('Havelbrücken', () => {
  beforeAll(() => {
    stage = createHavelBridges(course, data.underpasses, () => 2)
  })
  afterAll(() => stage.dispose())

  it('keeps the continuous -3.15..1.62 m × 4 m corridor open, even outside the deck ends', () => {
    view(centers[3])
    const check = passages(course, { left: 3.15, right: 1.62, floor: 0.001, height: 4 })
    if (input || integrated) expect(check(stage.root)).toEqual([])
    else
      for (const { from, to } of [...data.underpasses, ...data.spans]) {
        // Ignore the artificial straight connections between fixture sites.
        const path = new Path(
          Array.from({ length: 41 }, (_, i) => course.position(from - 4 + ((to - from + 8) * i) / 40)),
          false,
        )
        expect(passages(path, { left: 3.15, right: 1.62, floor: 0.001, height: 4 })(stage.root)).toEqual(
          [],
        )
      }
  }, 15000)
  it('keeps the rail envelope clear of the decks, platforms, stairs and abutments', () => {
    for (const key of [
      'heer1',
      'heer2',
      'heerSouth',
      'heerNorth',
      'messe1',
      'messe2',
      'messeSouth',
      'messeNorth',
      'siding',
    ] as const) {
      const p = new Path(
        survey[key].map(([x, z, y]) => ({ x, y, z })),
        false,
      )
      const check = passages(p, {
        left: 1.55,
        right: 1.55,
        floor: 0.55,
        height: key.endsWith('North') || key.endsWith('South') ? 4.93 : 4.09,
      })
      const hits = check(stage.root, (m) => !(m instanceof InstancedMesh))
      expect.soft(hits, key).toEqual([])
    }
  }, 20000)
  it('leaves room to walk through the Jafféstraße tunnel to the western footbridge', () => {
    const tunnel = new Path(
      survey.passage.slice(3, 6).map(([x, z], i) => ({ x, z, y: [23.41, 23.86, 24.12][i] })),
      false,
    )
    const check = passages(tunnel, { left: 2.4, right: 2.4, floor: 0.12, height: 2.5 })
    expect(check(stage.root)).toEqual([])
  })
  it('backs the asphalt with a structural slab and actually spans the Havelchaussee', () => {
    for (const { from, to } of data.spans) {
      for (const s of [from + 0.4, (from + to) / 2, to - 0.4]) {
        const f = course.at(s)
        const meshes = view(f).filter((m) => m instanceof Mesh)
        const ray = new Raycaster(new Vector3().copy(f), new Vector3(0, -1, 0), 0, 0.22)
        expect(ray.intersectObjects(meshes, false)[0]?.distance).toBeCloseTo(0.09, 2)
      }
    }
    const p = centers[0]
    const meshes = view(p).filter((m) => m.name === 'Überbau, Pfeiler und Seiltragwerk')
    for (const d of [-5.8, 0, 1.7]) {
      const ray = new Raycaster(new Vector3().copy(offset(p, d)), new Vector3(0, 1, 0), 0, 19)
      const hit = ray.intersectObjects(meshes, false)[0]
      expect(hit.distance).toBeGreaterThan(7)
      expect(hit.distance).toBeLessThan(18)
    }
  })
  it('joins the adjacent streets across both skew approaches of each deck', () => {
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 2.2)
    for (const { from, to, name } of data.spans) {
      const outer = name === 'Heerstraßenbrücke' ? 26 : name === 'Jafféstraße' ? 14 : 8
      const deck = view(course.position(from)).filter(
        (m) => m.name === 'Tragwerk und Brüstung' && m.parent?.name === name,
      )
      for (const s of [from - 15.3, from - 6, to + 6, to + 15.3]) {
        const f = course.at(s)
        for (const d of [4.1, (4.1 + outer) / 2, outer]) {
          ray.ray.origin.copy(offset(f, -d, 1.15))
          expect(ray.intersectObjects(deck, false).length, [name, s, d].join(' ')).toBeGreaterThan(0)
        }
      }
    }
  })
  it('reflects only the Stößensee structure and registers each luminaire once', () => {
    const world = new Scene()
    const mirror = silhouettes(new Vector3(0, 1, 0))
    const lights = reflectedLamps([stage])
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
    camera.position.set(-2397, -4.2, -2096)
    camera.lookAt(-2381, 7, -2158)
    camera.updateMatrixWorld()
    world.add(stage.root)
    try {
      const source = view(centers[0])
      world.updateMatrixWorld()
      mirror.update(world, camera)
      const reflected = source.filter((m) =>
        mirror.scene.children.some((copy) => copy instanceof Mesh && copy.geometry === m.geometry),
      )
      expect(reflected.map((m) => m.name)).toEqual(['Überbau, Pfeiler und Seiltragwerk'])
      expect(lights?.mesh.geometry.attributes.position.count).toBe(stage.lampPositions!.length)
    } finally {
      lights?.dispose()
      mirror.dispose()
      world.remove(stage.root)
    }
  })
  it('replays the train from world time and separates night lenses from the daytime meshes', () => {
    const position = (t: number) => {
      const train = view(centers[3], t).find((m) => m.name.includes('S-Bahn')) as InstancedMesh
      expect(train.count).toBe(4)
      return Array.from(train.instanceMatrix.array)
    }
    const initial = position(0)
    expect(position(1)).not.toEqual(initial)
    expect(position(0)).toEqual(initial)
    expect(view(centers[3], 45).some((m) => m.name.includes('S-Bahn'))).toBe(false)
    expect(stage.lampPositions!.length).toBeGreaterThan(10)
    stage.setDusk!(true)
    expect(view(centers[0]).some((m) => m instanceof Points)).toBe(true)
    expect(
      view(centers[0]).some(
        (m) =>
          m instanceof Mesh &&
          m.material instanceof MeshStandardMaterial &&
          m.material.emissiveMap &&
          m.geometry.attributes.uv2,
      ),
    ).toBe(true)
    stage.setDusk!(false)
    expect(view(centers[0]).some((m) => m instanceof Points)).toBe(false)
  })
  it('bounds submissions across the full approach, with secondary LOD and complete culling', () => {
    stage.setDusk!(true)
    let peak = 0
    for (let i = 0; i < course.length; i += 8) peak = Math.max(peak, view(course.position(i)).length)
    expect(peak).toBeLessThanOrEqual(12)
    expect(view(offset(centers[0], 0, 0, -290)).length).toBeLessThan(view(centers[0]).length)
    expect(view({ x: 9000, y: 0, z: 1000 })).toHaveLength(0)
    if (process.env.HAVEL_STATS) {
      let bytes = 0
      stage.root.traverse((m) => {
        if (m instanceof Mesh) {
          const n = m.geometry.index!.count / 3
          const memory =
            m.geometry.index!.array.byteLength +
            Object.values(m.geometry.attributes).reduce<number>(
              (sum, a) => sum + (a as { array: ArrayBufferView }).array.byteLength,
              0,
            )
          bytes += memory
          console.log(m.parent!.name, m.name, n, m instanceof InstancedMesh ? m.count : 1, memory)
        }
      })
      console.log('Draw peak', peak, 'bytes', bytes)
    }
    stage.setDusk!(false)
  })
  it('creates only finite vertices and uses a bounded number of shadow casters', () => {
    for (const p of centers) expect(view(p).filter((m) => m.castShadow).length).toBeLessThanOrEqual(3)
    stage.root.traverse((m) => {
      if (m instanceof Mesh) {
        expect(m.geometry.attributes.position.array.every(Number.isFinite), m.name).toBe(true)
        expect(m.geometry.attributes.normal.array.every(Number.isFinite), m.name).toBe(true)
      }
    })
  })
  it('releases all geometries once, even after switching lighting and calling dispose twice', () => {
    const empty = createHavelBridges(
      Object.assign(new Path(data.route), { geography: { spans: [] } }) as unknown as Circuit,
      [],
      () => 0,
    )
    expect(empty.root.children).toHaveLength(0)
    empty.dispose()
    const host = new Group()
    host.add(stage.root)
    stage.setDusk!(true)
    let count = 0,
      freed = 0
    stage.root.traverse((m) => {
      if (m instanceof Mesh || m instanceof Points) {
        count++
        m.geometry.addEventListener('dispose', () => freed++)
      }
    })
    stage.dispose()
    stage.dispose()
    expect(freed).toBe(count)
    expect(host.children).toHaveLength(0)
    expect(stage.root.children).toHaveLength(0)
  })
})
