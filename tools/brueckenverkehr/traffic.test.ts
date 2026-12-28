import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Color, InstancedMesh, Matrix4, Mesh, Ray, Triangle, Vector3, type Object3D } from 'three'
import { createBridges } from '../../src/bridges'
import { createNorthBridges } from '../../src/nordbruecken'
import { circuits } from '../../src/world/course'
import { Path } from '../../src/world/path'
import { rideCamera } from '../../src/world/rideCamera'

const bodies = ['Kompaktwagen', 'Kombi', 'Pkw', 'Transporter']
const shadow = 'Verkehr · Kontaktschatten'

function moving(root: Object3D) {
  const meshes: InstancedMesh[] = []
  root.traverse((m) => {
    if (m instanceof InstancedMesh && (bodies.includes(m.name) || m.name === shadow)) meshes.push(m)
  })
  return meshes
}

// Index the actual deck triangles, not a second interpolation of the survey.
// Ignore markings and expansion strips, which sit slightly above the asphalt.
function pavement(group: Object3D, north: boolean) {
  const buckets = new Map<number, Triangle[]>()
  const key = (x: number) => Math.floor(x / 20)
  const paint = new Color(north ? 0x55575a : 0x525354).toArray().map((c) => Math.round(255 * c))
  group.traverse((m) => {
    if (!(m instanceof Mesh) || m instanceof InstancedMesh) return
    const {
      index,
      attributes: { position: p, color, normal },
    } = m.geometry
    if (!index || !color) return
    for (let i = 0; i < index.count; i += 3) {
      const k = index.getX(i)
      if (normal.getY(k) < 0.99 || paint.some((v, j) => color.array[k * 3 + j] !== v)) continue
      const t = new Triangle()
      t.a.fromBufferAttribute(p, k)
      t.b.fromBufferAttribute(p, index.getX(i + 1))
      t.c.fromBufferAttribute(p, index.getX(i + 2))
      for (let b = key(Math.min(t.a.x, t.b.x, t.c.x)); b <= key(Math.max(t.a.x, t.b.x, t.c.x)); b++) {
        if (!buckets.has(b)) buckets.set(b, [])
        buckets.get(b)!.push(t)
      }
    }
  })
  const ray = new Ray(new Vector3(), new Vector3(0, -1, 0)),
    hit = new Vector3()
  return (pose: Matrix4, point: Vector3) => {
    const origin = ray.origin.copy(point).applyMatrix4(pose)
    origin.y += 0.5
    for (const t of buckets.get(key(origin.x)) ?? []) {
      if (ray.intersectTriangle(t.a, t.b, t.c, false, hit)) return origin.y - 0.5 - hit.y
    }
    throw Error('Tyre off deck at ' + origin.toArray())
  }
}

function tyres(mesh: InstancedMesh) {
  const p = mesh.geometry.attributes.position
  const points = new Map<number, Vector3>()
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 0.001) continue
    const v = new Vector3().fromBufferAttribute(p, i)
    const id = Math.sign(v.x) + 2 * Math.sign(v.z)
    if (!points.has(id) || Math.abs(v.z) > Math.abs(points.get(id)!.z)) points.set(id, v)
  }
  expect(points.size).toBe(4)
  return [...points.values()]
}

type Pose = {
  station: number
  offset: number
  x: number
  z: number
  dx: number
  dz: number
  alpha: number
  mesh: InstancedMesh
  colour: number
}
const matrix = new Matrix4()
function poses(meshes: InstancedMesh[]) {
  const result: Pose[] = []
  for (const mesh of meshes) {
    if (!mesh.visible || mesh.name === shadow) continue
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const m = matrix.elements
      result.push({
        station: 0,
        offset: 0,
        x: m[12],
        z: m[14],
        dx: m[0],
        dz: m[2],
        mesh,
        alpha: mesh.geometry.attributes.coverage.getX(i),
        colour: mesh.instanceColor!.getX(i),
      })
    }
  }
  return result
}

for (const id of ['long', 'city'] as const)
  describe(circuits[id].title, () => {
    const course = circuits[id],
      north = id === 'long'
    let stage: ReturnType<typeof createBridges>
    beforeAll(() => {
      stage = north ? createNorthBridges(course.geography, () => 4) : createBridges(course.geography)
    }, 15000)
    afterAll(() => {
      const resources: { addEventListener(type: 'dispose', listener: () => void): void }[] = moving(
        stage.root,
      ).flatMap((m) => [m, m.geometry, ...(m.name === shadow ? [m.material].flat() : [])])
      let count = 0
      for (const r of resources) r.addEventListener('dispose', () => count++)
      stage.dispose()
      stage.dispose()
      expect(count).toBe(resources.length)
    })
    for (const bridge of course.geography.bridges) {
      if (bridge.name === 'Drehbrücke') continue
      const axis = new Path(bridge.points, false)
      const centre = axis.position(axis.length / 2)
      const root = () => stage.root.getObjectByName(bridge.name)!
      const traffic = () => moving(north ? root() : stage.root)
      it(bridge.name + ' · shares one contact draw and a small sun caster', () => {
        stage.update(centre.x, centre.z, 42)
        const meshes = traffic()
        const casters = meshes.filter((m) => m.castShadow)
        expect(casters.map((m) => m.name)).toEqual([shadow])
        const [caster] = casters
        expect(caster.visible && caster.parent?.visible).toBe(true)
        expect(caster.count).toBeGreaterThan(0)
        for (const mesh of meshes) {
          expect(Array.isArray(mesh.material)).toBe(false)
          expect(mesh.geometry.groups).toHaveLength(0)
        }
        // Exercise the same pass switch as WebGLShadowMap. The hooks only
        // change the index range and need no renderer or WebGL context.
        const { geometry } = caster
        const contact = { ...geometry.drawRange }
        Reflect.apply(caster.onBeforeShadow, caster, [])
        expect(geometry.drawRange.start).toBe(contact.count)
        expect(geometry.drawRange.count).toBe(36 * 3)
        Reflect.apply(caster.onAfterShadow, caster, [])
        expect(geometry.drawRange).toEqual(contact)
      })
      it(
        bridge.name + ' · contact on both axles through every span',
        () => {
          const cars = traffic().filter((m) => m.name !== shadow)
          // Clear width between the median (or track bed) and the edge
          // markings, lamp bases and stay anchorages, measured from the axis.
          const limits: Record<string, [number, number]> = {
            Flughafenbrücke: [1.23, 12.6],
            'Rheinbrücke Uerdingen': [0.1, 5.75],
            'Oberkasseler Brücke': [5.01, 12.13],
            'Theodor-Heuss-Brücke': [0.25, 7.36],
            Rheinkniebrücke: [0.25, 9.42],
          }
          const [inner, outer] = limits[bridge.name]
          const contact = pavement(root(), north)
          const wheels = cars.map(tyres)
          const radius = cars.map((m) => {
            m.geometry.computeBoundingBox()
            return m.geometry.boundingBox!.max.z
          })
          let min = Infinity,
            max = -Infinity,
            checked = 0
          const seen = new Set<number>()
          for (const observer of axis.sections(300)) {
            for (let i = 0; i < 180; i++) {
              stage.update(observer.x, observer.z, i / 7)
              for (const [k, m] of cars.entries()) {
                if (!m.visible) continue
                for (let j = 0; j < m.count; j++) {
                  m.getMatrixAt(j, matrix)
                  const e = matrix.elements,
                    x = e[12],
                    z = e[14]
                  if ((x - observer.x) ** 2 + (z - observer.z) ** 2 > 165 ** 2) continue
                  const bin = Math.floor(x / 2) * 50000 + Math.floor(z / 2)
                  if (seen.has(bin)) continue
                  seen.add(bin)
                  const { distance, separation } = axis.project({ x, z })
                  const f = axis.at(distance)
                  const side = (z - f.z) * f.dx - (x - f.x) * f.dz
                  const flow = e[0] * f.dx + e[2] * f.dz
                  if (side * flow <= 0) throw Error('Wrong direction at ' + distance)
                  if (separation - radius[k] <= inner || separation + radius[k] >= outer)
                    throw Error('Lane conflict at ' + distance + ' d=' + side)
                  for (const point of wheels[k]) {
                    const gap = contact(matrix, point)
                    min = Math.min(min, gap)
                    max = Math.max(max, gap)
                    checked++
                  }
                }
              }
            }
          }
          console.info(bridge.name, { checked, min, max })
          expect(checked).toBeGreaterThan(axis.length * 2)
          expect(min).toBeGreaterThan(-0.02)
          expect(max).toBeLessThan(0.012)
        },
        30000,
      )
      it(
        bridge.name + ' · continuous traffic across repeats, culls and cuts',
        () => {
          const meshes = traffic()
          expect(meshes).toHaveLength(3)
          const capture = () =>
            meshes.map((m) => [
              m.count,
              ...m.instanceMatrix.array,
              ...(m.instanceColor?.array ?? []),
              ...(m.geometry.attributes.coverage?.array ?? []),
            ])
          const at = (t: number) => stage.update(centre.x, centre.z, t)
          at(771.25)
          const initial = capture()
          stage.update(1e5, 1e5, 0)
          stage.setDusk(true)
          at(-2)
          at(771.25)
          expect(capture()).toEqual(initial)
          stage.setDusk(false)
          let closest = Infinity,
            min = Infinity,
            max = 0
          // Observe the two ends separately so that changing lane slots
          // and entering the distance window are both exercised.
          for (const observer of [centre, axis.position(0), axis.position(axis.length)]) {
            let previous: Pose[] = []
            const ticks = observer === centre ? 6000 : 600
            for (let i = 0; i <= ticks; i++) {
              stage.update(observer.x, observer.z, i / 10)
              const current = poses(meshes)
              const visible = current.filter((c) => c.alpha > 0.5).length
              if (observer === centre) min = Math.min(min, visible)
              max = Math.max(max, visible)
              for (let j = 0; j < current.length; j++) {
                const c = current[j]
                if (
                  i &&
                  c.alpha > 0.16 &&
                  !previous.some(
                    (p) =>
                      p.mesh === c.mesh &&
                      p.colour === c.colour &&
                      Math.abs(c.alpha - p.alpha) < 0.16 &&
                      (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 3.23 ** 2,
                  )
                )
                  throw Error('Discontinuous entry at ' + i / 10)
                // Compare positions along the curved road rather than
                // extending one tangent through the adjacent lane at the Knie.
                const { distance, separation } = axis.project(c)
                const tangent = axis.at(distance)
                c.station = distance
                c.offset = Math.sign(c.dx * tangent.dx + c.dz * tangent.dz) * separation
                for (let k = 0; k < j; k++) {
                  const other = current[k]
                  if (Math.abs(c.offset - other.offset) < 2.3)
                    closest = Math.min(closest, Math.abs(c.station - other.station))
                }
              }
              for (const p of previous)
                if (
                  p.alpha > 0.16 &&
                  !current.some(
                    (c) => p.mesh === c.mesh && (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < 3.23 ** 2,
                  )
                )
                  throw Error('Discontinuous exit at ' + i / 10)
              previous = current
            }
          }
          console.info(bridge.name, { closest, min, max })
          expect(closest).toBeGreaterThan(50)
          expect(min).toBeGreaterThan(0)
        },
        30000,
      )
    }
    if (north)
      it('keeps the A44 in view from the cockpit at 5.2–5.9 km', () => {
        const cars = moving(stage.root.getObjectByName('Flughafenbrücke')!)
        for (const speed of [5, 7, 12]) {
          let longest = 0,
            empty = 0,
            hits = 0
          for (let i = 0; i < 1000; i++) {
            const s = 5200 + i * 0.7
            const { eye, target, fov } = rideCamera(course, s, 'cockpit')
            const dx = target.x - eye.x,
              dz = target.z - eye.z
            const width = (Math.tan((fov * Math.PI) / 360) * 16) / 9
            const rider = course.position(s)
            stage.update(rider.x, rider.z, 24 + s / speed)
            const count = poses(cars).filter((c) => {
              const x = c.x - eye.x,
                z = c.z - eye.z
              return (
                c.alpha > 0.5 &&
                x * x + z * z < 115 ** 2 &&
                Math.abs(x * dz - z * dx) < width * (x * dx + z * dz)
              )
            }).length
            if (!count) empty++
            else empty = 0
            hits += count
            longest = Math.max(longest, empty)
          }
          console.info('A44', { speed, mean: hits / 1000, maxEmptySeconds: (longest * 0.7) / speed })
          expect(hits / 1000).toBeGreaterThan(2.5)
          expect((longest * 0.7) / speed).toBeLessThan(2.5)
        }
      })
  })
