// Run from the repository root with the Berlin stages present. No browser,
// server or GPU required. Shared meshes are tested before WebGL upload.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Box3, Group, Matrix4, Mesh, Raycaster, Texture, Vector3 } from 'three'
import { runnerImport } from 'vite'

const data = process.env.BERLIN_DATA || join(homedir(), '.cache/strom-review/berlin-data')
const assets = process.env.STROM_ASSETS || join(homedir(), '.cache/strom-assets')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const source = async (file) =>
  (
    await runnerImport(resolve(file + '.ts'), {
      configFile: false,
      // The Schmetterlingsplatz leaf atlas uses a browser canvas. Substitute
      // only its image in this geometry-only run, as in the stage's own tests.
      plugins: [
        {
          name: 'skip-leaf-canvas',
          enforce: 'pre',
          load(id) {
            if (id.endsWith('/grunewald/brushes.ts')) return 'export const brush = () => ({})'
          },
        },
      ],
      logLevel: 'error',
      resolve: { dedupe: ['three'] },
    })
  ).module
const berlin = (name) => process.env[name.toUpperCase() + '_DIR'] || 'src/' + name
const { passages } = await source('tools/clearance/passages')
const {
  circuits: { havel: road },
} = await source('src/world/course')
const { Path, offset } = await source('src/world/path')
const { planHavelPeople, createHavelPeople, treeExclusions } = await source('src/havelmenschen/index')
const { unpack } = await source('src/portraits/library')
const { createHavelTerrain } = await source('src/havel-terrain/index')
const { createHavelweg } = await source('src/havelweg/index')
const { createKarlsberg, exclusions: tower } = await source('src/karlsberg/index')
const { createMesseWest, exclusions: fair, treeExclusions: venue } = await source('src/messewest/index')
const { createWaldsaum, exclusions: trails } = await source('src/waldsaum/index')
const { createHavelstadt } = await source('src/havelstadt/index')
const {
  createHavelBridges,
  exclusions: rail,
  treeExclusions: bridges,
} = await source(berlin('havelbruecken') + '/index')
const { createEichkamp, treeExclusions: streets } = await source(berlin('eichkamp') + '/index')
const { createAVUS, treeExclusions: motorway } = await source(berlin('avus') + '/index')
const { createSchmetterling, treeExclusions: station } = await source(berlin('schmetterling') + '/index')
const { createGleisbogen, treeExclusions: cutting } = await source(berlin('gleisbogen') + '/index')
const { track } = await source(berlin('eichkamp') + '/pavement')
const { plan } = await source('src/grunewald/plan')
const { species, model } = await source('src/grunewald/growth')
const { render } = await source('src/grunewald/render')
const { sections, underpasses } = road.geography
const models = species.map((_, i) => model(i))

// The six streams from Eichkamp/traffic. Test even the parts omitted on
// steep relief. Include overhang in the clearance to the swept centre lines.
const tracks = json(join(berlin('eichkamp'), 'streets.json')).paths.map(track)
const lanes = [
  [0, 3.17],
  [0, -3.17],
  [1, 1.56],
  [1, -1.56],
  [2, 0],
  [3, 0],
].map(([i, r]) => {
  const line = tracks[i]
  return new Path(
    line.sections(1, 5).map((p) => offset(p, r)),
    false,
  )
})

function corridor(p) {
  const end = p.action === 'sit' ? 0.6 : 0.24
  return new Path(
    [
      p,
      ...(p.path ?? [
        { x: p.x - end * Math.sin(p.heading), z: p.z - end * Math.cos(p.heading), y: p.y },
      ]),
    ],
    false,
  )
}

// Inspect low vertices of nearby instances in the foliage shader's bent
// frame. Subtract the maximum wind excursion irrespective of animation time.
function foliage(wood, path, box) {
  const v = new Vector3(),
    mat = new Matrix4(),
    seen = new Set()
  let margin = Infinity
  for (let i = 0; i < path.points.length; i += 7) {
    const focus = path.points[i]
    wood.update(focus.x, focus.z, 0)
    for (const mesh of wood.root.children) {
      if (!mesh.visible || mesh.name.endsWith('far')) continue
      const { position, detail } = mesh.geometry.attributes
      for (let j = 0; j < mesh.count; j++) {
        mesh.getMatrixAt(j, mat)
        const e = mat.elements,
          x = e[12],
          z = e[14],
          y = e[13]
        if (Math.hypot(x - focus.x, z - focus.z) > 17) continue
        const key = mesh.name + x + ':' + z
        if (seen.has(key)) continue
        seen.add(key)
        const mix = x * 0.271 + z * 0.592,
          seed = mix - Math.floor(mix)
        for (let k = 0; k < position.count; k++) {
          const h = position.getY(k)
          if (y + h * e[5] > box.max.y + 0.4 || y + h * e[5] < box.min.y) continue
          v.fromBufferAttribute(position, k)
          v.x +=
            (seed - 0.5) * Math.max(0, h - 0.22) * 0.14 +
            h * Math.sin(h * 6.28 + seed * 6.28) * (detail.getZ(k) > 1 ? 0.087 : 0.032)
          v.applyMatrix4(mat)
          const { separation, distance } = path.project(v)
          if (separation > 4) continue
          const above = v.y - path.position(distance).y
          if (above < -0.05 || above > 2.16) continue
          const gust =
            (Math.max(0, detail.getX(k)) * (0.0037 * 1.42 + 0.001) * (e[0] ** 2 + e[2] ** 2)) / e[5]
          margin = Math.min(margin, separation - gust)
        }
      }
    }
  }
  return margin
}

function budget(ground, pack) {
  const faces = pack
    ? unpack(gunzipSync(readFileSync(join(assets, 'portraits/heads.bin')))).map((p) => ({
        ...p,
        map: new Texture(),
      }))
    : undefined
  const cast = createHavelPeople(road, ground, faces)
  let calls = 0,
    triangles = 0,
    shadows = 0
  for (const s of road.distances) {
    const { x, z } = road.position(s)
    cast.update(x, z, s / 8)
    let draws = 0,
      faces = 0,
      casters = 0
    cast.root.traverseVisible((m) => {
      if (!m.isMesh) return
      draws++
      if (m.castShadow) casters++
      const g = m.geometry
      faces +=
        (Math.min(g.index?.count ?? g.attributes.position.count, g.drawRange.count) / 3) *
        (m.isInstancedMesh ? m.count : 1)
    })
    calls = Math.max(calls, draws)
    triangles = Math.max(triangles, faces)
    shadows = Math.max(shadows, casters)
  }
  cast.dispose()
  console.log({ samples: road.distances.length, calls, triangles, shadows })
}

const flatPaths = planHavelPeople(road, () => 0).people.map((p) =>
  [p, ...(p.path ?? [])].map((q) => [q.x, q.z]),
)
async function audit(pack) {
  globalThis.fetch = async (url) =>
    pack ? new Response(readFileSync(join(assets, url))) : new Response(null, { status: 404 })
  const terrain = await createHavelTerrain(road, sections)
  assert.equal(terrain.root.name.includes('DGM'), pack)
  const { ground } = terrain
  const { people, dogs } = planHavelPeople(road, ground)
  const paths = people.map((p) => [p, ...(p.path ?? [])].map((q) => [q.x, q.z]))
  assert.deepEqual(paths, flatPaths)
  for (const p of people) {
    let prev = p
    for (const q of p.path ?? []) {
      const grade = Math.abs(prev.y - q.y) / Math.hypot(prev.x - q.x, prev.z - q.z)
      assert(grade < 0.16, 'grade ' + p.group + ' ' + grade)
      prev = q
    }
  }
  const city = await createHavelstadt(road, sections, ground, [...tower, ...fair, ...rail])
  assert.equal(city.root.children.length > 100, pack)
  const town = createEichkamp(road, ground)
  const stages = [
    city,
    createKarlsberg(road, ground),
    createMesseWest(road, ground),
    createWaldsaum(road, ground),
    createHavelBridges(road, underpasses, ground),
    town,
    createHavelweg(road, ground),
    createAVUS(road, ground),
    createSchmetterling(road, ground),
    createGleisbogen(road, ground),
  ]
  const staticRoot = new Group()
  const boxes = new Map()
  for (const { root } of stages) {
    staticRoot.add(root)
    root.updateMatrixWorld(true)
    root.traverse((m) => {
      if (!m.isMesh) return
      assert(m instanceof Mesh)
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      boxes.set(m, m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld))
    })
  }
  const lamps = json(join(data, pack ? 'lights.json' : 'lights-fallback.json'))
    .map((l) => ({ ...l, radius: 0.45 }))
    .concat(json(join(data, 'havelbruecken-lamps.json')))
  const plants = await plan(road, sections, ground, [
    ...tower,
    ...trails,
    ...venue,
    ...bridges,
    ...streets,
    ...motorway,
    ...station,
    ...cutting,
    ...treeExclusions,
    ...lamps,
  ])
  const wood = render(plants, models, new Texture())
  console.log(terrain.root.name, {
    people: people.length,
    dogs: dogs.length,
    lamps: lamps.length,
    meshes: boxes.size,
    plants: plants.length,
  })
  const leads = dogs.map((d) => ({
    ...d.guest(0, -0.7, 0),
    group: 'Hund',
    path: [d, d.guest(0.67, 1.38, 0)],
  }))
  // Compare planned foot heights with the actual triangles, including
  // both lips of a sidewalk, paths crossing a slope and elevated decks.
  const surfaces = [...boxes.keys()].filter((m) =>
    /^(Eichkamp · Straßenraum|Waldsaum · Wege|Karlsberg · |Jafféstraße · Vorplätze)/.test(m.name),
  )
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.48)
  let gap = 0
  let nearestTree = Infinity,
    nearestLamp = Infinity,
    nearestLane = Infinity
  for (const p of [...people, ...leads]) {
    const path = corridor(p)
    const box = new Box3()
      .setFromPoints(path.points.map((q) => new Vector3().copy(q)))
      .expandByScalar(2.2)
    const clear = passages(path, { left: 0.55, right: 0.55, floor: 0.116, height: 2.08 })
    town.update(p.x, p.z, 0)
    const nearby = surfaces.filter((m) => boxes.get(m).intersectsBox(box))
    let error = 0
    if (!p.bench)
      for (const q of [p, ...(p.path ?? [])]) {
        down.ray.origin.set(q.x, q.y + 0.2, q.z)
        const floor = down.intersectObjects(nearby, false)[0]
        const delta = q.y - Math.max(ground(q.x, q.z), floor?.point.y ?? -Infinity)
        if (Math.abs(delta) > Math.abs(error)) error = delta
      }
    gap = Math.max(gap, Math.abs(error))
    if (process.env.VERBOSE && Math.abs(error) > 0.029) console.log(p.group, 'height error', error)
    const hits = clear(staticRoot, (m) => {
      if (m.isInstancedMesh) return m.name === 'Eichkamp · Parkbucht'
      if (!boxes.get(m).intersectsBox(box)) return false
      if (m.name.startsWith('Waldsaum · Wege')) return false
      if (m.name.startsWith('Waldsaum · Ausstattung') && p.bench) return false
      return true
    })
    if (Math.abs(error) > 0.06) hits.push({ heightError: error })
    for (const lamp of lamps) {
      const d = path.project(lamp).separation
      nearestLamp = Math.min(nearestLamp, d)
      if (d < lamp.radius + 0.7) hits.push({ lamp, d })
    }
    let lane = Infinity
    for (const line of lanes)
      for (const point of path.points) lane = Math.min(lane, line.project(point).separation)
    nearestLane = Math.min(nearestLane, lane)
    if (lane < 3.6) hits.push({ lane })
    const tree = foliage(wood, path, box)
    nearestTree = Math.min(nearestTree, tree)
    if (tree < 0.8) hits.push({ tree })
    if (hits.length) {
      console.error(p.group, JSON.stringify(hits).slice(0, 480))
      process.exitCode = 1
    }
  }
  console.log({ nearestLamp, nearestLane, nearestTree, gap })
  budget(ground, pack)
  wood.dispose()
  stages.forEach((stage) => stage.dispose())
  terrain.dispose()
}
for (const pack of [false, true]) await audit(pack)
