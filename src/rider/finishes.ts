import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
} from 'three'
import { tau } from './geometry'

// Small linear, tileable swatches. Mipmaps filter the weave before it can
// shimmer. Each map belongs to exactly one material shared by the moving parts.
function swatch(material: MeshStandardMaterial, value: (x: number, y: number) => number) {
  const size = 128
  const pixels = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x)
      const tone = value(x, y)
      pixels[i] = pixels[i + 1] = pixels[i + 2] = tone
      pixels[i + 3] = 255
    }
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = 2
  map.needsUpdate = true
  material.map = material.roughnessMap = map
  material.addEventListener('dispose', () => map.dispose())
  return material
}

function skin() {
  const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.565 })
  mat.color.setScalar(1.09)
  // Widen the red part of the diffuse terminator. Use Three's shadowed
  // irradiance for every light and keep its specular lobe separate.
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_pars_fragment>',
      /* glsl */ `#include <lights_physical_pars_fragment>
      void skinLight(const in IncidentLight light, const in vec3 p, const in vec3 n,
                     const in vec3 eye, const in vec3 coat, const in PhysicalMaterial m,
                     inout ReflectedLight result) {
        RE_Direct_Physical(light, p, n, eye, coat, m, result);
        float cosine = dot(n, light.direction);
        vec3 width = vec3(.34, .15, .09);
        vec3 wrap = max((cosine + width) / (1.0 + width), 0.0);
        result.directDiffuse += .62 * (wrap - max(cosine, 0.0))
                              * light.color * m.diffuseColor * RECIPROCAL_PI;
      }
      #undef RE_Direct
      #define RE_Direct skinLight`,
    )
  }
  let seed = 41
  return swatch(mat, (x, y) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return 222 + (22 * seed) / 4294967296 + 4 * Math.sin(((x + y) * tau) / 32) * Math.cos((y * tau) / 16)
  })
}

function knit() {
  const mat = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.81,
    sheen: 0.19,
    sheenColor: 0xb9c4d2,
    sheenRoughness: 0.72,
  })
  mat.color.setScalar(1.13)
  return swatch(mat, (x, y) => {
    const row = (y * tau) / 8
    return 225 + 19 * Math.cos((x * tau) / 4 + Math.sin(row)) - 10 * Math.cos(row)
  })
}

function carbon() {
  const mat = new MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.22,
    roughness: 0.48,
    clearcoat: 0.54,
    clearcoatRoughness: 0.29,
  })
  mat.color.setScalar(1.34)
  // Two-over, two-under twill. Alternate the raised bundle and filament direction.
  return swatch(mat, (x, y) => {
    const u = (x + y) / 16,
      v = (128 + x - y) / 16
    const warp = (Math.floor(u) + Math.floor(v)) % 4 < 2
    const bundle = warp ? u : v
    return (
      (warp ? 192 : 141) + 32 * Math.abs(Math.sin(bundle * Math.PI)) + 15 * Math.cos(bundle * 5 * tau)
    )
  })
}

export function lacquer(roughness: number, metalness: number) {
  const finish = new MeshPhysicalMaterial({
    vertexColors: true,
    roughness,
    metalness,
    clearcoat: 0.82,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.65,
  })
  // When the optional HDR isn't loaded, approximate the broad sky reflection
  // with the reflected elevation. Keep the actual direct highlight from GGX.
  finish.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      #ifndef USE_ENVMAP
        vec3 ray = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
        float sky = smoothstep(-.06,.12,ray.y);
        float haze = 1.0-smoothstep(.04,.31,abs(ray.y-.16));
        float fresnel = 1.0 - saturate(dot(geometryViewDir, normal));
        vec3 ambient = reflectedLight.indirectDiffuse / max(material.diffuseColor, vec3(.005));
        outgoingLight += ambient * (.045+.14*fresnel*fresnel)
                       * (sky*vec3(.39,.65,1.) + .88*haze);
      #endif
      #include <opaque_fragment>`,
    )
  }
  return finish
}

export function finishes() {
  return { skin: skin(), knit: knit(), carbon: carbon() }
}
export type Finishes = ReturnType<typeof finishes>

export function shield() {
  const mirror = lacquer(0.15, 0.43)
  mirror.envMapIntensity = 2.2
  mirror.side = DoubleSide
  // Keep the horizon visible in the procedural sky fallback without an HDR
  // environment. Reflected elevation varies with both head and camera motion.
  mirror.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      vec3 ray = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
      float horizon = smoothstep(-.075,.026,ray.y);
      float band = 1.0-smoothstep(.0,.08,abs(ray.y-.042));
      outgoingLight *= .54 + .46*horizon;
      vec3 ambient = reflectedLight.indirectDiffuse / max(material.diffuseColor, vec3(.01));
      outgoingLight += min(ambient*2.5, vec3(1.0)) * vec3(.12,.48,.65) * (.16*horizon+.42*band);
      if (!gl_FrontFacing) outgoingLight *= .18;
      #include <opaque_fragment>`,
    )
  }
  return mirror
}
