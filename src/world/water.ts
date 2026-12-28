import * as THREE from 'three'
import { waterVisibility } from '../flusslicht/visibility'
import { reflection } from '../flusslicht/reflection'
import { waveSlopes } from '../flusslicht/spectrum'
import { fragmentShader, vertexShader } from '../flusslicht/surface'

export function createWater(sun: THREE.Vector3) {
  const slopes = waveSlopes()
  const mirror = reflection(sun)
  const seconds = { value: 0 }
  const twilight = { value: false }
  // Include the northern extension and a margin larger than camera.far.
  // Modest cells keep clipping precise. No displaced vertices at ship wakes.
  const geometry = new THREE.PlaneGeometry(28672, 36864, 28, 36)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(-4096, 0, -10240)
  const pos = geometry.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, 0)
  const material = new THREE.ShaderMaterial({
    name: 'Rhein · Flusslicht',
    vertexShader,
    fragmentShader,
    lights: true,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights]),
      ...mirror.uniforms,
      slopes: { value: slopes },
      sunlight: { value: sun },
      twilight,
      seconds,
    },
  })
  const root = new THREE.Mesh(geometry, material)
  root.name = 'Rhein'
  root.renderOrder = 998 // after opaque land, before the sky and transparent wakes
  root.receiveShadow = true
  const visibility = waterVisibility()
  let interval = 3
  root.onBeforeRender = (renderer, scene, camera) => {
    mirror.update(
      renderer,
      scene,
      camera,
      seconds.value,
      interval,
      visibility.visible(renderer.getContext()),
    )
    visibility.begin()
  }
  root.onAfterRender = visibility.end
  return {
    root,
    setLights: mirror.setLights,
    setDusk(enabled: boolean) {
      twilight.value = enabled
      mirror.setDusk(enabled)
    },
    update(timeSeconds: number, rate: number) {
      interval = rate
      seconds.value = timeSeconds
    },
    dispose() {
      root.removeFromParent()
      geometry.dispose()
      material.dispose()
      slopes.dispose()
      visibility.dispose()
      mirror.dispose()
    },
  }
}
