// Browser entry for verify.mjs. This is separate from the app's bundle.
import { AmbientLight, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { createLongTerrain } from '../fernrelief'
import { loadTwin } from '../twin'
import { circuits } from '../world/course'
import { createTerrain } from './index'

export async function setup(id) {
  const renderer = new WebGLRenderer()
  renderer.setSize(256, 144)
  const gl = renderer.getContext()
  const scene = new Scene()
  const camera = new PerspectiveCamera(60, 16 / 9, 0.12, 3500)
  const course = circuits[id].geography
  const [ground, twin] =
    id === 'long'
      ? [await createLongTerrain(course)]
      : await Promise.all([createTerrain(course), loadTwin(id === 'city' ? '/facades/' : '/twin/')])
  const { x, z } = twin ? { x: 22, z: 395 } : course.route[0]
  ground.update(x, z, 1)
  scene.add(ground.root, new AmbientLight(0xffffff, 2))
  if (twin) {
    twin.update(x, z)
    scene.add(twin.root)
  }
  camera.position.set(x, ground.ground(x, z) + 7, z)
  camera.lookAt(x + 40, 11, z - 3)

  // Include maps in onBeforeCompile uniforms, even on pages behind the camera.
  function maps() {
    const textures = new Set()
    const materials = new Set()
    scene.traverse((object) => {
      if (object.isMesh) materials.add(object.material)
    })
    for (const material of materials) {
      if (material.map) textures.add(material.map)
      const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' }
      material.onBeforeCompile(shader, renderer)
      for (const { value } of Object.values(shader.uniforms)) {
        if (value?.isTexture) textures.add(value)
      }
    }
    return [...textures]
  }

  function stats() {
    const textures = maps()
    const field = ground.root.children[0].geometry
    const buffers = [...Object.values(field.attributes), field.index]
    return {
      height: ground.ground(x, z),
      maps: textures.length,
      gpuMaps: renderer.info.memory.textures,
      fieldBuffers: buffers.reduce((sum, a) => sum + a.array.byteLength, 0),
      data: textures.reduce((sum, t) => sum + (t.image.data?.byteLength ?? 0), 0),
      imagePixels: textures.reduce(
        (sum, t) => sum + (t.isDataTexture ? 0 : t.image.width * t.image.height),
        0,
      ),
    }
  }

  function draw() {
    // Let newly arrived photos reach full opacity before either readback.
    ground.update(x, z, 2)
    ground.update(x, z, 3)
    renderer.render(scene, camera)
    const pixels = new Uint8Array(256 * 144 * 4)
    gl.readPixels(0, 0, 256, 144, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    if (gl.getError()) throw new Error('WebGL error')
    return pixels.reduce((hash, byte) => Math.imul(hash ^ byte, 16777619) >>> 0, 2166136261)
  }

  return {
    stats,
    draw,
    upload() {
      for (const texture of maps()) renderer.initTexture(texture)
      scene.traverse((object) => {
        if (object.isMesh) object.material.needsUpdate = true
      })
    },
    dispose() {
      ground.dispose()
      twin?.dispose()
      const counts = { ...renderer.info.memory }
      renderer.dispose()
      return counts
    },
  }
}
