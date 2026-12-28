import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
} from 'three'
import { seeded } from '../world/path'

/** Periodic value noise at four scales in one small mip chain. */
function weathering() {
  const size = 64
  const rand = seeded(1992)
  const values = Float32Array.from({ length: size * size }, () => rand())
  const noise = (x: number, y: number, scale: number) => {
    const n = size / scale
    const [i, j] = [Math.floor(x / scale), Math.floor(y / scale)]
    const [s, t] = [x / scale - i, y / scale - j]
    const at = (a: number, b: number) => values[(b % n) * size + (a % n)]
    return (
      (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) +
      (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
    )
  }
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      [16, 8, 4, 2].forEach((scale, k) => {
        data[4 * (y * size + x) + k] = 255 * noise(x, y, scale)
      })
  const map = new DataTexture(data, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const colour = /* glsl */ `
  int kind = int(harbourCoat + .5);
  vec2 m = harbourUv;
  // Sample before branching so every lookup keeps valid derivatives.
  vec4 broad = texture2D(harbourNoise, m*.045);
  vec4 fine = texture2D(harbourNoise, m*.31);
  // Streaks along steel and concrete, tufts of a few centimetres in the grass.
  vec4 grain = texture2D(harbourNoise, kind == 7 ? m*1.7 : vec2(m.x*1.9, m.y*.09));
  vec2 pixel = max(fwidth(m), vec2(1e-4));
  float tone = 1.;
  vec3 sod = vec3(1.);
  if (kind == 0) {
    // Mica paint, dulled in patches, with a weld every six metres.
    tone = .86 + .16*broad.r + .12*(fine.g-.5) + .1*(grain.b-.5);
    float weld = abs(mod(m.x+3., 6.)-3.);
    tone *= 1. - .3*(1.-smoothstep(.012, .012+pixel.x, weld))*min(1., .024/pixel.x);
    harbourRough = .5 + .2*broad.g;
  } else if (kind == 1) {
    tone = .93 + .08*broad.r - .06*fine.b;
    harbourRough = .5;
  } else if (kind == 2) {
    // Rough-sawn formwork, twelve centimetres wide, with streaks of rain.
    float board = floor(m.x/.12);
    float id = fract(sin(board*91.17)*4375.85);
    float seam = abs(fract(m.x/.12)-.5)*.12;
    float joint = smoothstep(.055-pixel.x, .058, seam) * (1.-smoothstep(.015, .06, pixel.x));
    tone = .84 + .2*broad.r + .12*(fine.g-.5)
      + .1*(id-.5)*(1.-smoothstep(.04, .12, pixel.x)) - .16*smoothstep(.55, .8, grain.g) - .2*joint;
    harbourRough = .93;
  } else if (kind == 3) {
    float board = floor(m.x/.145);
    float id = fract(sin(board*47.31)*2917.3);
    float gap = abs(fract(m.x/.145)-.5)*.145;
    tone = .9 + .14*(id-.5)*(1.-smoothstep(.05, .14, pixel.x)) + .12*(fine.r-.5)
      - .5*smoothstep(.066-pixel.x, .069, gap)*(1.-smoothstep(.01, .06, pixel.x));
    harbourRough = .86;
  } else if (kind == 4) {
    tone = .88 + .14*broad.r + .1*(fine.b-.5);
    harbourRough = .95;
  } else if (kind == 5) {
    // Louvres of the bridge house, two metres between the storeys' frames.
    float slat = abs(fract(m.y/.4)-.5)*2.;
    float near = 1.-smoothstep(.12, .4, pixel.y);
    float bar = 1.-smoothstep(.05, .05+pixel.x, abs(fract(m.x/2.+.5)-.5)*2.);
    tone = mix(.78, .55+.5*slat, near) * (1.+.45*bar) * (.9+.2*broad.g);
    harbourRough = .24;
    harbourGlow = harbourDusk * vec3(1.,.62,.3) * (.18+.34*smoothstep(.35,.75,broad.r)) * (1.-.6*bar);
  } else if (kind == 7) {
    // Same greens and dry patches as the lawn of the Parlamentsufer. The vertices tint it.
    float wear = .55*broad.b + .45*fine.r;
    sod = mix(vec3(.079,.151,.049), vec3(.151,.161,.066), smoothstep(.34,.68,wear));
    sod *= .6 + .2*broad.a + .34*fine.b + .4*(.5*grain.b + .5*grain.a);
    harbourRough = 1.;
  } else {
    tone = .96;
    harbourRough = .35;
    harbourGlow = harbourDusk * vec3(1.,.86,.66) * 1.1;
  }
  diffuseColor.rgb *= tone * sod;
`

/** One opaque material for paint, concrete, timber, glass and the grass bank. */
export function solidMaterial(dusk: { value: number }) {
  const map = weathering()
  const material = new MeshStandardMaterial({ vertexColors: true })
  material.name = 'Handelshafen · Stahl, Beton und Holz'
  material.userData.roadLight = 'figure'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.harbourNoise = { value: map }
    shader.uniforms.harbourDusk = dusk
    shader.vertexShader =
      'attribute float coat;\nvarying float harbourCoat;\nvarying vec2 harbourUv;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  harbourCoat = coat;\n  harbourUv = uv;',
      )
    shader.fragmentShader =
      /* glsl */ `
      uniform sampler2D harbourNoise;
      uniform float harbourDusk;
      varying float harbourCoat;
      varying vec2 harbourUv;
      float harbourRough = .8;
      vec3 harbourGlow = vec3(0.);
    ` +
      shader.fragmentShader
        .replace('#include <map_fragment>', colour)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = harbourRough;')
        // Grass has no sheen. At a flat angle it would turn grey-blue beside the matt lawn.
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
  if (kind == 7) {
    material.specularColor = material.specularColorBlended = vec3(0.);
    material.specularF90 = 0.;
  }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance += harbourGlow;',
        )
  }
  return { material, map }
}

/** Balusters in metres: pitch, face and depth of a flat bar. */
export const baluster = { pitch: 0.125, face: 0.02, depth: 0.04 }

/**
 * Railings and cables as filtered coverage. Single bars show from the saddle beside the ramp.
 * Farther out they merge into a veil that closes at a shallow angle, without shimmer.
 */
export function laceMaterial() {
  const material = new MeshStandardMaterial({
    color: 0xe4e6e1,
    roughness: 0.5,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  })
  material.name = 'Handelshafen · Geländerstäbe und Seile'
  material.userData.roadLight = 'figure'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      /* glsl */ `
      attribute vec3 lace;
      varying vec3 laceAt;
      varying float laceShare;
      varying vec3 lacePlane;
      varying vec3 laceView;
    ` +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          /* glsl */ `
      vec3 laceEye = cameraPosition - position;
      vec3 laceAcross = normalize(cross(normal, laceEye));
      vec3 objectNormal = lace.z < 0. ? normalize(cross(laceAcross, normal)) : normal;`,
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
      #include <begin_vertex>
      laceAt = lace;
      laceShare = 1.;
      lacePlane = normal;
      laceView = laceEye;
      if (lace.z < 0.) {
        // Never thinner than a pixel of a 1080 line picture. The alpha makes up for it.
        float least = length(laceEye) / (projectionMatrix[1][1] * 1080.);
        float radius = max(-lace.z, 1.15*least);
        laceShare = -lace.z / radius;
        transformed += laceAcross * lace.x * radius;
      }`,
        )
    shader.fragmentShader =
      /* glsl */ `
      varying vec3 laceAt;
      varying float laceShare;
      varying vec3 lacePlane;
      varying vec3 laceView;
      // Mean of a pulse train over one pixel. x and pixel in periods, w is the share of the pulse.
      float laceTrain(float x, float w, float pixel) {
        float a = x - .5*pixel, b = x + .5*pixel;
        return (floor(b)*w + min(fract(b), w) - floor(a)*w - min(fract(a), w)) / pixel;
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
      vec3 laceSide = vec3(0.);
      float pixelU = max(fwidth(laceAt.x), 1e-5), pixelV = max(fwidth(laceAt.y), 1e-5);
      if (laceAt.z < 0.) {
        diffuseColor.rgb = vec3(.13,.135,.135);
        diffuseColor.a = laceShare;
      } else {
        vec3 plane = normalize(lacePlane);
        vec3 run = vec3(plane.z, 0., -plane.x);
        float slant = dot(laceView, run) / max(abs(dot(laceView, plane)), 1e-4);
        float flank = ${baluster.depth.toFixed(3)} * abs(slant);
        float bar = min(${baluster.face.toFixed(3)} + flank, ${baluster.pitch.toFixed(3)});
        float cover = laceTrain((laceAt.x + .5*bar)/${baluster.pitch.toFixed(3)}, bar/${baluster.pitch.toFixed(3)}, pixelU/${baluster.pitch.toFixed(3)});
        // Open below the lower rail at ten centimetres, a post every two metres.
        cover *= clamp((laceAt.y-.1)/pixelV + .5, 0., 1.);
        float rail = clamp((.02-abs(laceAt.y-.115))/pixelV + .5, 0., 1.) * min(1., .04/pixelV);
        float post = laceTrain((laceAt.x + .025)/2., min(.025*(1.+abs(slant)), 1.), pixelU/2.);
        diffuseColor.a = 1. - (1.-cover)*(1.-rail)*(1.-post);
        // Deep bars show their flanks from the side.
        laceSide = run * sign(slant) * flank / ${baluster.face.toFixed(3)};
      }
      if (diffuseColor.a < .004) discard;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
      if (laceAt.z > 0.) normal = normalize(normal + (viewMatrix * vec4(laceSide, 0.)).xyz);`,
        )
  }
  return material
}
