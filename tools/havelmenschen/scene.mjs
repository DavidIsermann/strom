import * as T from 'three'
import { circuits } from '../../src/world/course'
import { offset } from '../../src/world/path'
import { createSky } from '../../src/world/sky'
import { createHavelTerrain } from '../../src/havel-terrain'
import { createHavelweg } from '../../src/havelweg'
import { createWaldsaum, exclusions as walksMask } from '../../src/waldsaum'
import { createKarlsberg, exclusions as tower } from '../../src/karlsberg'
import { createMesseWest, exclusions as fair, treeExclusions as venue } from '../../src/messewest'
import { createGrunewald } from '../../src/grunewald'
import { createHavelstadt } from '../../src/havelstadt'
import { createHavelBridges, treeExclusions as tracks, exclusions as rail } from 'havelbruecken'
import { createEichkamp, treeExclusions as streets } from 'eichkamp'
import { createSchmetterling, treeExclusions as station } from 'schmetterling'
import { createGleisbogen, treeExclusions as cutting } from 'gleisbogen'
import { createWaldgrund } from 'waldgrund'
import { createAVUS, treeExclusions as avus } from 'avus'
import {
  createHavelPeople,
  planHavelPeople,
  groundExclusions,
  treeExclusions,
} from '../../src/havelmenschen'
import { walks } from '../../src/havelmenschen/walks'
import { loadPortraits } from '../../src/portraits'

export async function inspect(mode, lamps) {
  const renderer = new T.WebGLRenderer({ antialias: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 16 / 9, 0.12, 4250)
  renderer.setSize(960, 540)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const sky = createSky(scene, renderer, 'day')
  const road = circuits.havel
  const { sections, underpasses } = road.geography
  const terrain = await createHavelTerrain(road, sections)
  const { ground } = terrain
  const faces = await loadPortraits()
  const e = mode === 'dgm'
  if (e !== !!faces || e !== terrain.root.name.includes('DGM')) throw Error('Missing terrain/portraits')
  const masks = [
    ...walksMask,
    ...lamps,
    ...venue,
    ...tracks,
    ...streets,
    ...treeExclusions,
    ...station,
    ...cutting,
    ...avus,
  ]
  const forest = await createGrunewald(road, sections, ground, [...masks, ...tower])
  const grass = createWaldgrund(road, ground, [...masks, ...groundExclusions(road)])
  const city = await createHavelstadt(road, sections, ground, [...tower, ...fair, ...rail])
  const start = performance.now()
  const cast = createHavelPeople(road, ground, faces)
  console.log(
    terrain.root.name,
    'faces',
    faces?.length ?? 0,
    'setup',
    Math.round(performance.now() - start),
  )
  const groups = walks(planHavelPeople(road, ground).people)
  const stages = [
    terrain,
    createHavelweg(road, ground),
    createWaldsaum(road, ground),
    forest,
    grass,
    createAVUS(road, ground),
    createSchmetterling(road, ground),
    createGleisbogen(road, ground),
    city,
    createKarlsberg(road, ground),
    createMesseWest(road, ground),
    createHavelBridges(road, underpasses, ground),
    createEichkamp(road, ground),
  ]
  scene.add(...stages.map((s) => s.root), cast.root)
  return {
    render(key) {
      const [id, time = 0, back = 6, fov = 38, side = 0, light = 'day'] = key.split('_')
      const group = groups.find((g) => g.actors[0].person.group === Number(id))
      if (!group) throw Error('Unknown group ' + id)
      const centre = new T.Vector3()
      for (const a of group.actors) centre.add(a.sample(+time))
      centre.divideScalar(group.actors.length)
      const { distance } = road.project(centre)
      const p = road.at(distance - Number(back))
      camera.position.copy(offset(p, Number(side), 1.57))
      camera.fov = Number(fov)
      camera.updateProjectionMatrix()
      camera.lookAt(centre.x, centre.y + 0.78, centre.z)
      sky.change(light)
      sky.update(p.x, p.y, p.z)
      for (const stage of [...stages, cast]) {
        stage.setDusk?.(light === 'dusk')
        stage.update(p.x, p.z, +time)
      }
      renderer.render(scene, camera)
      const gl = renderer.getContext()
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL')
      return renderer.domElement.toDataURL()
    },
    end() {
      const counts = { ...renderer.info.memory }
      cast.dispose()
      cast.dispose()
      counts.geometries -= renderer.info.memory.geometries
      counts.textures -= renderer.info.memory.textures
      stages.forEach((stage) => stage.dispose())
      sky.dispose()
      renderer.dispose()
      return counts
    },
  }
}
