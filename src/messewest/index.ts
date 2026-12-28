import { Group, Mesh } from 'three'
import { azimuth, Batch } from '../messe/geometry'
import type { Circuit } from '../world/course'
import type { XYZ } from '../world/path'
import type { Stage } from '../world/renderer'
import { grandstand, stand } from './grandstand'
import { cityCube, hub, south } from './halls'
import { finish } from './material'
import { arena, forecourt, landing, rack } from './plaza'
import { beacons, funkturm } from './tower'
import { station } from './trackside'
import { middle, yard } from './yard'

export { plantJaffe } from './planting'
export { exclusions, treeExclusions } from './sites'

type Site = { mesh: Mesh; counts: number[]; ranges: number[]; x: number; z: number }

export function createMesseWest(course: Circuit, ground: (x: number, z: number) => number): Stage {
  const root = new Group()
  root.name = 'Berlin · Messe Süd und AVUS'
  const { material, dusk, time } = finish()
  const sites: Site[] = []
  const lamps: XYZ[] = []
  function add(
    name: string,
    build: (b: Batch) => void,
    x: number,
    y: number,
    z: number,
    yaw: number,
    distances: [number, number, number],
    castShadow = false,
  ) {
    const b = new Batch()
    build(b)
    const { geometry, counts } = b.build()
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.y = yaw
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    mesh.name = name
    mesh.castShadow = castShadow
    mesh.receiveShadow = true
    root.add(mesh)
    const centre = geometry.boundingSphere!.center.clone().applyMatrix4(mesh.matrix)
    sites.push({ mesh, counts, ranges: distances.map((d) => d * d), x: centre.x, z: centre.z })
    return mesh
  }
  const tower = add(
    'Berliner Funkturm',
    funkturm,
    1910.5,
    ground(1910.5, -1671.6),
    -1671.6,
    -0.248,
    [930, 1490, 3400],
  )
  const lights = beacons()
  tower.add(lights)
  // Sample the approaches rather than the interpolated terrain under the halls.
  add('Halle 27', hub, 1192.3, ground(1115, -1414), -1434.1, arena.yaw, [212, 443, 1510])
  const floor = ground(1304.6, -1236.1)
  const [rimX, , rimZ] = azimuth(arena.yaw, arena.x, arena.z)(-12, 0, 120)
  add(
    'Messe Berlin · Eingang Süd',
    (b) => south(b, ground(rimX, rimZ) - floor),
    arena.x,
    floor,
    arena.z,
    arena.yaw,
    [245, 508, 682],
  )
  add(
    'CityCube Berlin',
    cityCube,
    1411.7,
    ground(1426, -1038) - 0.25,
    -1126.3,
    arena.yaw,
    [224, 560, 1240],
  )
  const datum = ground(1507, -957.8)
  const place = azimuth(stand.yaw, stand.x, stand.z)
  add(
    'AVUS-Tribüne',
    (b) =>
      grandstand(b, (u, v) => {
        const [x, , z] = place(u, 0, v)
        return ground(x, z) - datum
      }),
    stand.x,
    datum,
    stand.z,
    stand.yaw,
    [235, 405, 590],
  )
  const x = 1365.8,
    z = -1004.1
  const map = azimuth(-0.405, x, z)
  const height = (u: number, v: number) => {
    const [px, , pz] = map(u, 0, v)
    return ground(px, pz)
  }
  // The coarse terrain rounds the edge of the rail cutting. Hold the deck
  // level with the approach and taper the apron towards the road.
  const y = Math.max(height(0, 0), height(0, -5))
  const apron = (u: number, v: number) => Math.max(height(u, v) - y, 0.06 * v)
  add(
    'Messe Süd · S-Bahn-Zugang',
    (b) => {
      station(b)
      b.level = 2
      landing(b, apron, -13, -11.08, 22.4, 11.03, 1.28, 2)
      for (let i = 0; i < 8; i++) {
        const u = -8.8 + i * 1.14,
          v = -9.32
        const [px, , pz] = map(u, 0, v)
        if (course.project({ x: px, z: pz }).separation > 5.6) rack(b, u, v, apron(u, v) + 0.1)
      }
    },
    x,
    y,
    z,
    -0.405,
    [148, 268, 521],
    true,
  )
  add(
    'Jafféstraße · Vorplätze',
    (b) => forecourt(b, course, ground, lamps),
    arena.x,
    0,
    arena.z,
    arena.yaw,
    [232, 418, 418],
    true,
  )
  // More than 20 m left of the ride and so outside the 28 m shadow map.
  // Every range ends well beyond the straight, nothing appears along it.
  add('Jafféstraße · Messegleise', (b) => yard(b, ground), middle.x, 0, middle.z, 0, [330, 430, 620])

  function update(x: number, z: number, seconds: number) {
    time.value = seconds
    let visible = false
    for (const site of sites) {
      const d = (x - site.x) ** 2 + (z - site.z) ** 2
      const { mesh, counts, ranges } = site
      mesh.visible = d < ranges[2]
      if (!mesh.visible) continue
      visible = true
      mesh.geometry.setDrawRange(0, counts[d < ranges[0] ? 2 : d < ranges[1] ? 1 : 0])
    }
    root.visible = visible
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    lamps,
    update,
    setDusk(enabled) {
      dusk.value = enabled
      lights.visible = enabled
    },
    dispose() {
      if (!sites.length) return
      for (const { mesh } of sites) mesh.geometry.dispose()
      material.dispose()
      lights.geometry.dispose()
      lights.material.dispose()
      tower.remove(lights)
      root.removeFromParent()
      root.clear()
      root.visible = false
      sites.length = 0
    },
  }
}
