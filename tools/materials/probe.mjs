import * as THREE from 'three'
import { initialMaps } from '../../src/world/initialMaps'
import { bakedSurface } from '../../src/world/geometry'

// Compare what the GPU actually samples. Decoding the encoder's output on
// the CPU would miss y orientation, sRGB, normal sampling and driver errors.
export async function inspect() {
  const renderer = new THREE.WebGLRenderer()
  const gl = renderer.getContext()
  if (!renderer.extensions.has('WEBGL_compressed_texture_astc')) throw Error('This GPU lacks ASTC')
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  camera.position.z = 1
  const scene = new THREE.Scene()
  const geometry = new THREE.PlaneGeometry(2, 2)
  const material = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, level: { value: 0 }, color: { value: false } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tex;
      uniform float level;
      uniform bool color;
      void main(){
        gl_FragColor=textureLod(tex,vUv,level);
        if(color){
          #include <colorspace_fragment>
        }
      }`,
    toneMapped: false,
  })
  scene.add(new THREE.Mesh(geometry, material))
  const allocations = []
  const storage = gl.texStorage2D
  gl.texStorage2D = function (...args) {
    const [, levels, format, width, height] = args
    if (width === 2048) allocations.push({ levels, format, width, height })
    return storage.apply(gl, args)
  }
  function pixels(texture, lod, normal) {
    const size = 2048 >> lod
    renderer.setSize(size, size, false)
    material.uniforms.tex.value = texture
    material.uniforms.level.value = lod
    material.uniforms.color.value = !normal
    renderer.render(scene, camera)
    const result = new Uint8Array(size * size * 4)
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, result)
    const error = gl.getError()
    if (error !== gl.NO_ERROR) throw Error('WebGL ' + error)
    return result
  }
  const metrics = []
  for (const name of ['basalt', 'masonry', 'setts']) {
    const a = initialMaps(false),
      b = initialMaps(true)
    const raw = bakedSurface(name, 1, a.manager)
    const packed = bakedSurface(name, 1, b.manager)
    await Promise.all([a.ready(undefined, 8000), b.ready(undefined, 8000)])
    for (const slot of ['map', 'normalMap']) {
      const normal = slot === 'normalMap'
      const original = raw[slot],
        native = packed[slot]
      if (!original || original.isCompressedTexture || !native?.isCompressedTexture)
        throw Error('Missing variants ' + name + ' ' + slot)
      for (const level of [0, 1, 3, 7, 11]) {
        const first = pixels(original, level, normal),
          second = pixels(native, level, normal)
        let sq = 0,
          low = 255,
          high = 0
        for (let i = 0; i < first.length; i += 4)
          for (let k = i; k < i + 3; k++) {
            sq += (first[k] - second[k]) ** 2
            low = Math.min(low, second[k])
            high = Math.max(high, second[k])
          }
        const rms = Math.sqrt((sq * 4) / (first.length * 3))
        metrics.push({
          name,
          slot,
          level,
          low,
          high,
          rms,
          psnr: 20 * Math.log10(255 / Math.max(1e-8, rms)),
        })
      }
      if (native.mipmaps.some((m) => m.data.byteLength)) throw Error('Retained CPU mipmaps')
      original.dispose()
      native.dispose()
    }
    raw.dispose()
    packed.dispose()
  }
  geometry.dispose()
  material.dispose()
  renderer.dispose()
  return { allocations, metrics }
}
