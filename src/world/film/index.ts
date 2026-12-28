import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Quality } from '../sky'
import { warmDraw } from './warmup'
import horizon from './horizon.glsl?raw'
import highlights from './glow.glsl?raw'
import composite from './print.glsl?raw'

const vertexShader = /* glsl */ `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy,0.,1.);
  }
`

/** Keep the screen, contact shadows and highlights on the GPU. No readbacks. */
export function createFilm(renderer: THREE.WebGLRenderer) {
  const available = renderer.extensions.has('EXT_color_buffer_float')
  const main = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: Math.min(4, renderer.capabilities.maxSamples),
    generateMipmaps: false,
  })
  const ao = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    format: THREE.RGFormat,
    depthBuffer: false,
  })
  const glow = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  main.texture.name = 'Strom · HDR'
  ao.texture.name = 'Strom · Kontakt'
  glow.texture.name = 'Strom · Lichter'
  const uniforms = {
    radiance: { value: main.texture },
    depth: { value: main.depthTexture },
    ambient: { value: ao.texture },
    glow: { value: glow.texture },
    pixel: { value: new THREE.Vector2() },
    frustum: { value: new THREE.Vector4() },
    zRange: { value: new THREE.Vector2() },
    evening: { value: 0 },
    portrait: { value: 0 },
  }
  function shader(fragmentShader: string, name: string) {
    return new THREE.ShaderMaterial({
      name,
      vertexShader,
      fragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NoBlending,
    })
  }
  const shade = shader(horizon, 'Strom · Umgebungslicht')
  const bright = shader(highlights, 'Strom · Streulicht')
  const output = shader(composite, 'Strom · Film')
  const quad = new FullScreenQuad(output)
  const size = new THREE.Vector2()
  let otherOutput: { hdr: boolean; variants: THREE.Object3D[] } | undefined
  // The linear HDR target and direct display use different shader
  // permutations. Compile against exactly the target used by the first draw.
  async function prepare(
    scene: THREE.Scene,
    camera: THREE.Camera,
    quality: Quality,
    variants: THREE.Object3D[],
  ) {
    const previous = renderer.getRenderTarget()
    try {
      if (available && quality !== 'eco') renderer.setRenderTarget(main)
      await renderer.compileAsync(scene, camera)
      warmDraw(renderer, scene, camera, variants)
      if (available && variants.length) otherOutput = { hdr: quality === 'eco', variants }
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  function drawScene(scene: THREE.Scene, camera: THREE.Camera, hdr: boolean) {
    // When the rider switches to the other colour space, link the remaining
    // materials while the target is active. The depth pass is already warm.
    if (otherOutput?.hdr === hdr) {
      warmDraw(renderer, scene, camera, otherOutput.variants, 'compile')
      otherOutput = undefined
    }
    renderer.render(scene, camera)
  }
  function draw(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    quality: Quality,
    evening: boolean,
    portrait: boolean,
  ) {
    if (!available || quality === 'eco') {
      drawScene(scene, camera, false)
      return
    }
    renderer.getDrawingBufferSize(size)
    const w = size.x,
      h = size.y
    main.setSize(w, h)
    ao.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    glow.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    const projection = camera.projectionMatrix.elements
    uniforms.depth.value = main.depthTexture
    uniforms.pixel.value.set(1 / w, 1 / h)
    uniforms.frustum.value.set(
      2 / projection[0],
      2 / projection[5],
      (projection[8] - 1) / projection[0],
      (projection[9] - 1) / projection[5],
    )
    uniforms.zRange.value.set(1 / camera.near, 1 / camera.far)
    uniforms.evening.value = evening ? 1 : 0
    uniforms.portrait.value = portrait ? 1 : 0
    try {
      renderer.setRenderTarget(main)
      drawScene(scene, camera, true)
      renderer.setRenderTarget(ao)
      quad.material = shade
      quad.render(renderer)
      renderer.setRenderTarget(glow)
      quad.material = bright
      quad.render(renderer)
    } finally {
      renderer.setRenderTarget(null)
    }
    quad.material = output
    quad.render(renderer)
  }
  return {
    draw,
    prepare,
    dispose() {
      otherOutput = undefined
      main.dispose()
      ao.dispose()
      glow.dispose()
      quad.dispose()
      shade.dispose()
      bright.dispose()
      output.dispose()
    },
  }
}
