import {
  AdditiveBlending,
  BufferGeometry,
  DynamicDrawUsage,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Group,
  type Object3D,
} from 'three'
import type { Vec } from './geometry'

export const white: Vec = [1.72, 1.52, 1.13]
export const amber: Vec = [1.57, 0.68, 0.21]
export const red: Vec = [2.4, 0.024, 0.006]
export const green: Vec = [0.012, 1.44, 0.44]
export type Plot = (x: number, y: number, z: number, rgb: Vec, range: number, gain?: number) => void

/** One depth-tested batch per stage. The water reads the same linear RGB
 * and metre positions as the GPU. Unused slots have zero radiance. */
export function beacons(
  root: Group,
  dusk: { value: boolean },
  capacity: number,
  populate: (plot: Plot, x: number, z: number) => void,
) {
  const reflectionLights = new Float32Array(6 * capacity)
  const data = new InterleavedBuffer(reflectionLights, 6).setUsage(DynamicDrawUsage)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new InterleavedBufferAttribute(data, 3, 0))
  geometry.setAttribute('radiance', new InterleavedBufferAttribute(data, 3, 3))
  const size = new Vector2()
  const material = new ShaderMaterial({
    uniforms: { viewport: { value: size } },
    vertexShader: /*glsl*/ `
      uniform vec2 viewport;
      attribute vec3 radiance;
      varying vec3 energy;
      varying float core;
      void main() {
        vec4 v = viewMatrix * vec4(position,1.);
        float d = max(.1,-v.z);
        float px = .5 * viewport.y * projectionMatrix[1][1] / d;
        gl_PointSize = clamp(1.65 * px, 5., 62.);
        core = max(.115, 1.55 / gl_PointSize);
        energy = radiance * mix(.38, 1., smoothstep(.3, 4., px));
        // Just clear the lens housing. Keep all other silhouettes in front.
        v.xyz *= max(.1, 1. - .265/d);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /*glsl*/ `
      varying vec3 energy;
      varying float core;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float light = exp(-1.22*r*r/(core*core)) + .145*exp(-5.3*r*r);
        gl_FragColor = vec4(energy * light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const points = new Points(geometry, material)
  points.name = root.name + ' · Lichtpunkte'
  points.frustumCulled = false
  points.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(size)
  let eyeX = 0,
    eyeZ = 0,
    count = 0
  const plot: Plot = (x, y, z, rgb, range, gain = 1) => {
    const d2 = ((x - eyeX) ** 2 + (z - eyeZ) ** 2) / (range * range)
    if (d2 >= 1 || gain <= 0) return
    const scale = gain * (1 - d2) ** 2
    const i = count++ * 6
    reflectionLights[i] = x
    reflectionLights[i + 1] = y
    reflectionLights[i + 2] = z
    reflectionLights[i + 3] = rgb[0] * scale
    reflectionLights[i + 4] = rgb[1] * scale
    reflectionLights[i + 5] = rgb[2] * scale
  }
  function update(x: number, z: number) {
    eyeX = x
    eyeZ = z
    if (!dusk.value) return
    const previous = count
    count = 0
    if (root.visible) populate(plot, x, z)
    if (count < previous) reflectionLights.fill(0, 6 * count, 6 * previous)
    points.visible = count > 0
    geometry.setDrawRange(0, count)
    if (count) {
      data.clearUpdateRanges()
      data.addUpdateRange(0, 6 * count)
      data.needsUpdate = true
    }
  }
  function setDusk(enabled: boolean) {
    dusk.value = enabled
    if (enabled) {
      if (!points.parent) root.add(points)
      update(eyeX, eyeZ)
    } else {
      points.removeFromParent()
      reflectionLights.fill(0)
      count = 0
    }
  }
  function dispose() {
    setDusk(false)
    geometry.dispose()
    material.dispose()
  }
  return { update, setDusk, reflectionLights, dispose }
}

const point = new Vector3()
/** Local +Z points forward and +X is port. Use the rider bearing for both
 * the visible sector and its reflection, feathering the sector boundaries. */
export function runningLights(
  plot: Plot,
  hull: Object3D,
  x: number,
  z: number,
  yaw: number,
  type: 'salon' | 'freight' | 'ferry',
  direction = 1,
) {
  hull.updateWorldMatrix(true, false)
  const { elements: m } = hull.matrixWorld
  const dx = x - m[12],
    dz = z - m[14]
  const inv = direction / Math.max(0.01, Math.hypot(dx, dz))
  const forward = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * inv
  const port = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * inv
  const fade = (v: number) => Math.min(1, Math.max(0, 0.5 + 13 * v))
  const ahead = fade(forward + Math.sin(Math.PI / 8))
  function lamp(u: number, h: number, v: number, rgb: Vec, gain: number, range = 970) {
    point.set(u, h, v).applyMatrix4(hull.matrixWorld)
    plot(point.x, point.y, point.z, rgb, range, gain)
  }
  const salon = type === 'salon',
    ferry = type === 'ferry'
  if (ferry) {
    // All-round green over white on the offset wheelhouse mast.
    lamp(3.64, 9.79, 5.84, green, 1)
    lamp(3.64, 8.77, 5.84, white, 0.84)
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) lamp(s * 4.06, 3.19, t * 14.77, amber, 0.48, 510)
    }
  } else if (salon) lamp(0, 9.23, 17.57, white, 1.1 * ahead)
  else lamp(0, 8.29, 46.46, white, 1.1 * ahead)
  for (const s of [-1, 1]) {
    const gain = ahead * fade(s * port)
    const rgb = s === 1 ? red : green
    // Centres of the coloured lenses on the three wheelhouse roofs.
    if (ferry) lamp(3.64 + s * direction * 1.89, 7.1, 5.56, rgb, gain)
    else if (salon) lamp(s * 4.01, 8.65, 17.78, rgb, gain)
    else lamp(s * 3.86, 7.78, -40.02, rgb, gain)
  }
  if (ferry) lamp(-4.6, 2.12, -16.38 * direction, white, 1 - ahead)
  else if (salon) lamp(0, 3.77, -32.86, white, 1 - ahead)
  else lamp(0, 3.93, -54.24, white, 1 - ahead)
}
