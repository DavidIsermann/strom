import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh, SkinnedMesh, Vector3 } from 'three'
import { expect, it, vi } from 'vitest'
import buildings from '../../src/city/rhine.json'
import { createTraffic } from '../../src/cycling-life/traffic'
import { readRoofs } from '../../src/city/site'
import { createMotion, groupSpeeds } from '../../src/promenade-people/motion'
import { bone, createRig, hipX, sideOffset, soleBack, soleFront } from '../../src/promenade-people/rig'
import { dress } from '../../src/promenade-people/wardrobe'
import { createParkLife } from '../../src/rheinpark'
import { seatPad, type Ground } from '../../src/rheinpark/sites'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north, rhine } from '../../src/terrain/grid'
import type { Plant } from '../../src/trees'
import { radius, scatter, stride, strips } from '../../src/verge/meadow'
import { circuits, type Circuit } from '../../src/world/course'
import { relief } from '../../src/world/fallback/relief'
import { horizontal, offset, Path, type XYZ } from '../../src/world/path'
import { plantBanks } from '../../src/world/planting'
import { rideCamera } from '../../src/world/rideCamera'

const plants: Plant[] = []
vi.mock('../../src/trees', () => ({
  createTrees(input: Plant[]) {
    plants.length = 0
    plants.push(...input)
  },
}))

const lots = buildings.flatMap((row) =>
  readRoofs(row).map(({ outside }) => {
    const x = outside.map((p) => p.x),
      z = outside.map((p) => p.z)
    return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)]
  }),
)

function terrain(course: Circuit, assets?: string) {
  if (!assets) return { ground: relief(course).ground }
  const grid = course.id === 'city' ? rhine : north
  const data = decodeField(gunzipSync(readFileSync(join(assets, 'terrain', grid.file))), grid)
  const grass = (p: XYZ) => {
    const u = (p.x - grid.X + 0.5) / grid.texel - 0.5,
      v = (p.z - grid.Z + 0.5) / grid.texel - 0.5
    const ix = Math.floor(u),
      iz = Math.floor(v)
    const read = (x: number, z: number) => data.rgba[4 * (x + z * grid.textureWidth)] / 255
    const row = (z: number) => read(ix, z) * (ix + 1 - u) + read(ix + 1, z) * (u - ix)
    return row(iz) * (iz + 1 - v) + row(iz + 1) * (v - iz)
  }
  return { ground: groundSampler(data.heights, grid), grass }
}

type Park = ReturnType<typeof createParkLife>
function clearance(course: Circuit, park: Park, ground: Ground) {
  // Retain every linear segment, including both turnarounds. The envelope at
  // ground level is narrower than at the arms, even with swinging feet.
  const spaces = park.people.map((p) => ({ points: [p, ...(p.path ?? [])], reach: 1.05, feet: 0.56 }))
  for (const m of park.root.children) {
    const reach = m instanceof SkinnedMesh ? 1.45 : 1.65
    spaces.push({ points: [m.position], reach, feet: reach })
  }
  plantBanks(course, ground)
  expect(plants.length).toBeGreaterThan(500)
  const bridges = course.geography.bridges.map((b) => new Path(b.points, false))
  // Match createRoad's two placement periods, with a circle around the
  // entire bench (not only the centre of its feet).
  const furniture = course.distances.flatMap((s, i) => {
    const here = course.at(s, 4.4)
    if (s < course.length - 2300) return []
    const result = []
    if (i % 8 === 2) result.push({ ...offset(here, -3.3), r: 0.25 })
    if (i % 21 === 5) result.push({ ...offset(here, -3.66), r: 1.1 })
    return result
  })
  const bands = strips(course.geography)
  const traffic = createTraffic(course, ground)
  const bikes: XYZ[] = []
  for (let s = 3600; s < course.length - 1350; s += 2) {
    const p = course.at(s)
    bikes.push(...traffic(p.x, p.z, s / 8))
  }
  expect(bikes.length).toBeGreaterThan(100)
  const gap = {
    bikes: Infinity,
    lane: Infinity,
    camera: Infinity,
    wood: Infinity,
    grass: Infinity,
    street: Infinity,
    bridge: Infinity,
    building: Infinity,
  }
  for (const { points, reach, feet } of spaces) {
    const first = points[0]
    const path = points.length > 1 ? new Path(points, false) : undefined
    const dist = (q: XYZ) => (path ? path.project(q).separation : horizontal(q, first))
    const range = (path?.length ?? 0) + 25
    const near = (q: XYZ) => Math.abs(q.x - first.x) < range && Math.abs(q.z - first.z) < range
    for (const bike of bikes) gap.bikes = Math.min(gap.bikes, dist(bike) - reach - 1.25)
    for (const tree of plants) {
      if (!near(tree)) continue
      const r = tree.kind === 'plane' ? 1.1 : tree.height * (tree.kind === 'bush' ? 1.5 : 0.22)
      gap.wood = Math.min(gap.wood, dist(tree) - reach - r)
    }
    for (const f of furniture) if (near(f)) gap.street = Math.min(gap.street, dist(f) - reach - f.r)
    for (const band of bands) {
      if (!near(course.points[band.index])) continue
      const data = scatter(course.points, band, ground, [])
      for (let i = 0; i < data.length; i += stride) {
        const p = { x: data[i], y: data[i + 1], z: data[i + 2] }
        if (near(p)) gap.grass = Math.min(gap.grass, dist(p) - feet - radius)
      }
    }
    for (const p of points) {
      // At <=80 cm spacing the distance to a fixed obstacle can decrease
      // by at most 40 cm between sampled vertices.
      const pad = reach + (path ? 0.4 : 0)
      const { distance: s, separation } = course.project(p)
      if (s < 3600 + pad || s > course.length - 1350 - pad || course.viaduct(s) || course.quayside(s))
        throw Error('Station ' + s)
      gap.lane = Math.min(gap.lane, separation - pad)
      for (const bridge of bridges) gap.bridge = Math.min(gap.bridge, bridge.project(p).separation - pad)
      for (const [x, z, r, b] of lots) {
        const dx = Math.max(x - p.x, 0, p.x - r),
          dz = Math.max(z - p.z, 0, p.z - b)
        if (dx < gap.building + pad && dz < gap.building + pad)
          gap.building = Math.min(gap.building, Math.hypot(dx, dz) - pad)
      }
    }
    const start = course.project(first).distance
    for (let s = start - range; s < start + range; s += 0.5) {
      for (const mode of ['chase', 'side', 'cockpit', 'wide'] as const) {
        const { eye } = rideCamera(course, s, mode)
        gap.camera = Math.min(gap.camera, dist(eye) - reach - 0.26)
      }
    }
  }
  return gap
}

function heights(park: Park, ground: Ground) {
  const pose = createRig(),
    v = new Vector3()
  // Existing integration order: 286 visitors in createQuay, then this park.
  const outfits = park.people.map((p, i) => dress(p, 286 + i))
  const speeds = groupSpeeds(
    park.people,
    outfits.map((o) => o.speed),
  )
  let interpolation = 0,
    penetration = 0,
    propDepth = 0,
    blanketGap = 0,
    camber = 0
  for (const [i, p] of park.people.entries()) {
    const look = outfits[i]
    const sample = createMotion(p, speeds[i])
    const duration = sample(0).trip?.duration ?? 0
    for (let k = 0; k <= (duration + 1.14) * 40; k++) {
      const t = k / 20,
        state = sample(t),
        joints = pose(look, state, t)
      const h = ground(state.x, state.z) + (look.sitting ? seatPad : 0)
      interpolation = Math.max(interpolation, Math.abs(state.y - h))
      const c = Math.cos(state.heading),
        s = Math.sin(state.heading)
      const l = ground(state.x - 0.16 * c, state.z + 0.16 * s)
      const r = ground(state.x + 0.16 * c, state.z - 0.16 * s)
      camber = Math.max(camber, Math.abs(r - l) / 0.32)
      for (const side of [0, 1])
        for (const z of [-soleFront, soleBack]) {
          v.set((2 * side - 1) * hipX, -0.95, z).applyMatrix4(joints[bone.foot + sideOffset * side])
          const x = state.x + c * v.x * look.width + s * v.z * look.height
          const worldZ = state.z - s * v.x * look.width + c * v.z * look.height
          penetration = Math.max(penetration, ground(x, worldZ) - state.y - v.y * look.height)
        }
    }
  }
  for (const mesh of park.root.children as Mesh[]) {
    const dog = mesh instanceof SkinnedMesh
    const { x, z } = mesh.position
    for (let frame = 0; frame < (dog ? 38 : 1); frame++) {
      park.update(x, z, frame * 0.31)
      mesh.updateMatrixWorld(true)
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
        const height = v.y - ground(v.x, v.z)
        propDepth = Math.max(propDepth, -height)
        if (!dog && i < 24 * 20 * 4) blanketGap = Math.max(blanketGap, Math.abs(height))
      }
    }
  }
  return { interpolation, penetration, propDepth, blanketGap, camber }
}

for (const course of [circuits.city, circuits.north]) {
  for (const release of [false, true])
    it.skipIf(release && !process.env.STROM_ASSETS)(
      course.id +
        ' · ' +
        (release ? 'DGM1' : 'fallback') +
        ' · complete paths, camera, props and contacts',
      () => {
        const { ground, grass } = terrain(course, release ? process.env.STROM_ASSETS : undefined)
        const park = createParkLife(course, ground)
        try {
          const gap = clearance(course, park, ground)
          const contact = heights(park, ground)
          if (grass) {
            for (const m of park.root.children) expect(grass(m.position)).toBeGreaterThan(0.5)
            for (let i = 0; i < park.people.length; i += 2) {
              const a = park.people[i],
                b = park.people[i + 1]
              if (!a.path || !b.path) continue
              const other = b.path
              const paved = a.path.filter(
                (p, j) =>
                  grass({ x: 0.5 * (p.x + other[j].x), y: 0, z: 0.5 * (p.z + other[j].z) }) < 0.45,
              )
              expect(
                paved.length / a.path.length,
                'footpath at ' + course.project(a).distance,
              ).toBeGreaterThan(0.8)
            }
          }
          const report = JSON.stringify({ gap, contact })
          if (process.env.STROM_REPORT) console.log(report)
          // The entire 4.7 m road including the 1.36 m oncoming line, rider
          // width, stagger and steering reserve fits inside the 3 m corridor.
          expect(gap.lane, report).toBeGreaterThan(3)
          expect(gap.bikes, report).toBeGreaterThan(0.5)
          expect(gap.camera, report).toBeGreaterThan(0.5)
          expect(gap.wood, report).toBeGreaterThan(0)
          expect(gap.grass, report).toBeGreaterThan(0)
          expect(gap.street, report).toBeGreaterThan(0.3)
          expect(gap.bridge, report).toBeGreaterThan(35)
          expect(gap.building, report).toBeGreaterThan(3)
          expect(contact.camber, report).toBeLessThan(0.1)
          expect(contact.interpolation, report).toBeLessThan(0.015)
          expect(contact.penetration, report).toBeLessThan(0.03)
          expect(contact.propDepth, report).toBeLessThan(0.015)
          expect(contact.blanketGap, report).toBeLessThan(0.025)
        } finally {
          park.dispose()
        }
      },
      60000,
    )
}
