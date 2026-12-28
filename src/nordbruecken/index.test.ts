import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Box3, Group, InstancedMesh, Matrix4, Mesh, Raycaster, Triangle, Vector3 } from 'three'
import { Path, tangent } from '../world/path'
import { createNorthBridges, type Options, type Point } from './index'

const point = (x: number, z: number, y = 18) => ({ x, z, y })
const airport = 'Flughafenbrücke',
  swing = 'Drehbrücke',
  uerdingen = 'Rheinbrücke Uerdingen'

function fixture(): Options {
  const result: Options = { bridges: [], spans: [], route: [] }
  const { route, bridges, spans } = result
  // Put a second path directly under a nominal pier line on the eastern approach.
  for (let z = 40; z >= -40; z -= 4) route.push(point(1224, z, 10))
  function add(name: string, length: number, z: number, d: number, pylons: Point[]) {
    bridges.push({ name, points: [point(0, z), point(length, z)], pylons })
    const start = route.length
    const n = Math.ceil((length + 100) / 4)
    for (let i = 0; i <= n; i++) {
      const x = -50 + (length + 100) * (d > 0 ? i / n : 1 - i / n)
      route.push(point(x, z + d, x < 0 ? 18 + x * 0.04 : 18))
    }
    const path = new Path(route)
    spans.push({ name, from: path.distances[start] + 0.7, to: path.distances[route.length - 1] - 0.3 })
  }
  add(airport, 1286.5, 0, -17.2, [point(441, 0), point(728.5, 0)])
  add(swing, 100, -6000, -4.25, [])
  add(
    uerdingen,
    858,
    -12000,
    11,
    [213, 463].flatMap((x) => [point(x, -12006.9), point(x, -11993.1)]),
  )
  return result
}

function visibleMeshes(root: Group) {
  const list: Mesh[] = []
  root.traverseVisible((node) => {
    if (node instanceof Mesh) list.push(node)
  })
  return list
}

describe('North crossings', () => {
  const data = fixture()
  let site: ReturnType<typeof createNorthBridges>
  beforeAll(() => {
    site = createNorthBridges(data, () => 4)
  })
  afterAll(() => site.dispose())

  it('follows route height in both directions, including fractional span ends and the graded ramps', () => {
    const route = new Path(data.route)
    for (const { from, to } of data.spans) {
      for (const s of [from + 0.2, (from + to) / 2, to - 0.2]) {
        const f = route.at(s)
        site.update(f.x, f.z, 0)
        const fixed = visibleMeshes(site.root).filter((m) => !(m instanceof InstancedMesh))
        const ray = new Raycaster(new Vector3(f.x, f.y, f.z), new Vector3(0, -1, 0), 0, 0.2)
        expect(ray.intersectObjects(fixed, false)[0]?.distance).toBeCloseTo(0.09, 3)
      }
    }
  })

  it('keeps the lower route open across the full width of the A44', () => {
    site.update(1224, 0, 9)
    const meshes = visibleMeshes(site.root).filter((m) => !(m instanceof InstancedMesh))
    for (const x of [1222.32, 1224, 1225.68]) {
      const ray = new Raycaster(new Vector3(x, 11.4, -24), new Vector3(0, 0, 1), 0, 48)
      expect(ray.intersectObjects(meshes, false)).toHaveLength(0)
    }
    const sky = new Raycaster(new Vector3(1224, 10, 0), new Vector3(0, 1, 0), 0, 9)
    const underside = sky.intersectObjects(meshes, false)[0]?.distance
    expect(underside).toBeGreaterThan(3)
    expect(underside).toBeLessThan(5)
  })

  it('uses the given tower stations and distinct silhouettes', () => {
    for (const [x, z, height] of [
      [441, 0, 35],
      [50, -6000, 9.54],
      [213, -12000, 33],
    ]) {
      site.update(x, z, 0)
      const meshes = visibleMeshes(site.root).filter((m) => !(m instanceof InstancedMesh))
      const bounds = new Box3()
      for (const m of meshes) bounds.expandByObject(m)
      expect(Math.abs(bounds.max.y - 18 - height)).toBeLessThan(0.6)
      const apex = new Vector3()
      let top = -Infinity
      for (const mesh of meshes) {
        const p = mesh.geometry.getAttribute('position')
        for (let i = 0; i < p.count; i++) {
          if (Math.abs(p.getX(i) - x) < 21 && p.getY(i) > top) {
            top = p.getY(i)
            apex.fromBufferAttribute(p, i)
          }
        }
      }
      expect(apex.y).toBeGreaterThan(18 + height - 0.6)
    }
  })

  it('culls distant groups, animates only road traffic and reproduces a given time', () => {
    function cars(x: number, z: number, t: number) {
      site.update(x, z, t)
      return visibleMeshes(site.root)
        .filter((m) => m instanceof InstancedMesh && m.name !== 'Geländerstäbe')
        .flatMap((m) => Array.from((m as InstancedMesh).instanceMatrix.array))
    }
    for (const [x, z] of [
      [530, 0],
      [420, -12000],
    ]) {
      const initial = cars(x, z, 0)
      expect(initial.length).toBeGreaterThan(0)
      expect(cars(x, z, 1)).not.toEqual(initial)
      expect(cars(x, z, 0)).toEqual(initial)
    }
    expect(cars(50, -6000, 3)).toEqual([])
    site.update(60000, 60000, 17)
    expect(visibleMeshes(site.root)).toHaveLength(0)
  })

  it('releases shared GPU buffers, instances, texture and material once', () => {
    const isolated = createNorthBridges({ ...data, bridges: [data.bridges[1]] }, () => 4)
    const once = new Set<{ addEventListener(type: 'dispose', listener: () => void): void }>()
    isolated.root.traverse((m) => {
      if (!(m instanceof Mesh)) return
      once.add(m.geometry)
      once.add(m.material)
      once.add(m.material.map)
      once.add(m.material.roughnessMap)
      if (m instanceof InstancedMesh) once.add(m)
    })
    let disposals = 0
    for (const resource of once) resource.addEventListener('dispose', () => disposals++)
    isolated.dispose()
    isolated.dispose()
    expect(disposals).toBe(once.size)
    expect(isolated.root.children).toHaveLength(0)
  })
})

// Optional integration check when the long-course data is present in the checkout.
const integrated = Object.values(
  import.meta.glob<Options>('../long-course/index.ts', { eager: true }),
)[0]
if (integrated)
  it('keeps the complete riding corridor clear on the integrated course', () => {
    const site = createNorthBridges(integrated, () => 4)
    try {
      assertClear(site.root, integrated.route)
    } finally {
      site.dispose()
    }
  }, 15000)

/** Triangle vs. sloping 3.36 x 3 m corridor, including instanced pickets. Grid cells hold segment centres. */
function assertClear(root: Group, points: Point[]) {
  const cells = new Map<number, number[]>()
  const cell = (x: number) => Math.floor(x / 12)
  const segments = points.map((a, i) => {
    const b = points[(i + 1) % points.length]
    const key = cell((a.x + b.x) / 2) * 20000 + cell((a.z + b.z) / 2)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push(i)
    return { a, b, length: Math.hypot(b.x - a.x, b.z - a.z), ...tangent(a, b) }
  })
  const matrix = new Matrix4()
  const t = new Triangle(),
    local = new Triangle()
  const bounds = new Box3(),
    corridor = new Box3(new Vector3(0, 0, -1.68), new Vector3(0, 3, 1.68))
  root.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return
    const instances = mesh instanceof InstancedMesh
    if (instances && mesh.name !== 'Geländerstäbe') return
    const {
      index,
      attributes: { position },
    } = mesh.geometry
    for (let n = 0; n < (instances ? mesh.count : 1); n++) {
      if (instances) mesh.getMatrixAt(n, matrix)
      for (let j = 0; j < index.count; j += 3) {
        t.a.fromBufferAttribute(position, index.getX(j))
        t.b.fromBufferAttribute(position, index.getX(j + 1))
        t.c.fromBufferAttribute(position, index.getX(j + 2))
        if (instances) {
          t.a.applyMatrix4(matrix)
          t.b.applyMatrix4(matrix)
          t.c.applyMatrix4(matrix)
        }
        bounds.makeEmpty().expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c)
        for (let x = cell(bounds.min.x - 5); x <= cell(bounds.max.x + 5); x++) {
          for (let z = cell(bounds.min.z - 5); z <= cell(bounds.max.z + 5); z++) {
            for (const i of cells.get(x * 20000 + z) ?? []) {
              const f = segments[i],
                { a, b, length } = f
              if (Math.min(a.y, b.y) > bounds.max.y || Math.max(a.y, b.y) + 3 < bounds.min.y) continue
              corridor.max.x = length
              const transform = (p: Vector3, v: Vector3) => {
                const dx = p.x - a.x,
                  dz = p.z - a.z,
                  s = dx * f.dx + dz * f.dz
                v.set(s, p.y - a.y - ((b.y - a.y) * s) / length, dz * f.dx - dx * f.dz)
              }
              transform(t.a, local.a)
              transform(t.b, local.b)
              transform(t.c, local.c)
              if (corridor.intersectsTriangle(local))
                throw new Error(mesh.name + ' conflicts with route at index ' + i)
            }
          }
        }
      }
    }
  })
}
