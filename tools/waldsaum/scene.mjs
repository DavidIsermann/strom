import * as T from 'three'
import { Path, offset } from '../../src/world/path'
import { createSky } from '../../src/world/sky'
import { createWaldsaum, exclusions } from '../../src/waldsaum'
import { createHavelTerrain } from 'terrain'
import { profile } from 'profile'
import { createGrunewald } from 'forest'

// Neutral carriageway to check the shared elevations without the main app.
function road(course, sections) {
  const pos = [],
    tints = [],
    idx = []
  for (const s of course.distances) {
    const p = course.at(s)
    const { left, right } = profile(sections, course.length, s)
    for (const [a, b, y, h, color] of [
      [-left, right, 0, 0, 0x73706a],
      [-left - 0.17, -left, -0.01, 0, 0x989487],
      [right, right + 0.17, 0, -0.01, 0x989487],
      [-left - 0.83, -left - 0.17, -0.045, -0.01, 0x777058],
      [right + 0.17, right + 0.83, -0.01, -0.045, 0x777058],
    ]) {
      const i = pos.length / 3,
        shade = new T.Color(color)
      for (const q of [offset(p, a, y), offset(p, b, h)]) {
        pos.push(q.x, q.y, q.z)
        tints.push(shade.r, shade.g, shade.b)
      }
      if (s > 0) idx.push(i - 10, i - 9, i + 1, i - 10, i + 1, i)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }))
  mesh.receiveShadow = true
  return mesh
}

export async function inspect(data) {
  const renderer = new T.WebGLRenderer({ antialias: true })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 16 / 9, 0.12, 3200)
  renderer.setSize(1024, 576)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const sky = createSky(scene, renderer, 'day')
  const course = Object.assign(new Path(data.route), { geography: data })
  const terrain = await createHavelTerrain(course, data.sections)
  const strip = road(course, data.sections)
  const forest = await createGrunewald?.(course, data.sections, terrain.ground, exclusions)
  const start = performance.now()
  const verge = createWaldsaum(course, terrain.ground)
  console.log(terrain.root.name, 'Waldsaum setup', Math.round(performance.now() - start), 'ms')
  if (forest) scene.add(forest.root)
  scene.add(strip, terrain.root, verge.root)
  return {
    render(key) {
      const [station, angle = '0', pitch = '-4', mode = 'day', fov = '54'] = key.split('_')
      const s = Number(station),
        p = course.at(s)
      const yaw = (Number(angle) * Math.PI) / 180
      sky.change(mode)
      sky.update(p.x, p.y, p.z)
      camera.fov = Number(fov)
      camera.updateProjectionMatrix()
      camera.position.copy(offset(p, 0, 1.57))
      const q = offset(p, Math.sin(yaw), 1.57 + Math.tan((Number(pitch) * Math.PI) / 180), Math.cos(yaw))
      camera.lookAt(q.x, q.y, q.z)
      terrain.update(p.x, p.z)
      forest?.update(p.x, p.z, 1.2)
      verge.update(p.x, p.z, 1.2)
      renderer.render(scene, camera)
      const gl = renderer.getContext()
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL')
      return renderer.domElement.toDataURL()
    },
    end() {
      const counts = { ...renderer.info.memory }
      verge.dispose()
      verge.dispose()
      counts.geometries -= renderer.info.memory.geometries
      counts.textures -= renderer.info.memory.textures
      terrain.dispose()
      forest?.dispose()
      sky.dispose()
      strip.geometry.dispose()
      strip.material.dispose()
      renderer.dispose()
      return counts
    },
  }
}
