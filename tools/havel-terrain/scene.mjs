import * as THREE from 'three'
import { Path } from '../../src/world/path'
import { createHavelTerrain } from '../../src/havel-terrain/index'

export async function inspect({ route, sections, spans }) {
  const course = new Path(route)
  course.geography = { spans }
  const start = performance.now()
  const terrain = await createHavelTerrain(course, sections)
  const elapsed = Math.round(performance.now() - start)
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.12, 4250)
  renderer.setSize(960, 540)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const sun = new THREE.DirectionalLight(0xffebcc, 4.15)
  sun.position.set(-0.3, 0.74, 0.56)
  scene.add(terrain.root, sun, new THREE.HemisphereLight(0xcce3ff, 0xaba295, 1.26))
  scene.fog = new THREE.FogExp2(0xb1cce3, 0.00042)
  scene.background = new THREE.Color(0xb1cce3)
  const timings = []
  for (let i = 0; i < 320; i++) {
    const { x, z } = course.at(10800 + i * 0.28)
    const begin = performance.now()
    terrain.update(x, z)
    timings.push(performance.now() - begin)
  }
  timings.sort((a, b) => a - b)
  return {
    summary: { name: terrain.root.name, elapsed, p95: timings[304], max: timings.at(-1) },
    view(distance, capture) {
      const p = course.at(distance)
      const aim = course.at(distance + 12)
      camera.position.set(p.x, p.y + 1.55, p.z)
      camera.lookAt(aim.x, aim.y + 0.75, aim.z)
      if (distance === 11290) {
        camera.position.set(-3617, 77, 1314)
        camera.lookAt(-4350, 0, 1800)
      }
      if (distance === 10090) {
        camera.position.set(-3650, 9, 2210)
        camera.lookAt(-3760, 0, 2420)
      }
      terrain.update(p.x, p.z)
      renderer.render(scene, camera)
      const info = renderer.info.render
      return {
        calls: info.calls,
        triangles: info.triangles,
        image: capture ? renderer.domElement.toDataURL('image/png').split(',')[1] : undefined,
      }
    },
    end() {
      terrain.dispose()
      terrain.dispose()
      const counts = { ...renderer.info.memory }
      renderer.dispose()
      return counts
    },
  }
}
