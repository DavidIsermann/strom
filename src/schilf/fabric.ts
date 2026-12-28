import { MeshLambertMaterial } from 'three'

export type Dusk = { value: boolean }

const varying = /* glsl */ `
  varying vec3 vGrain;
`

// Every pattern fades to its mean before it gets finer than two pixels.
const pattern = /* glsl */ `
  uniform bool amtDusk;
  float amtHash(vec2 p) {
    vec3 n = fract(p.xyx * vec3(.1031, .1130, .0973));
    n += dot(n, n.yzx + 33.33);
    return fract((n.x + n.y) * n.z);
  }
  float amtCloud(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(amtHash(i), amtHash(i + vec2(1., 0.)), f.x),
               mix(amtHash(i + vec2(0., 1.)), amtHash(i + vec2(1., 1.)), f.x), f.y);
  }
  float amtFade(float period, float footprint) {
    return 1. - smoothstep(.22, .55, footprint / period);
  }
  void amtSurface(inout vec3 base, inout vec3 emission, vec3 n, vec3 view) {
    vec2 p = vGrain.xy;
    float kind = floor(vGrain.z + .5);
    vec2 width = fwidth(p);
    if (kind == 1.) {
      // Interlocking pantiles, 20 x 34 cm, with a shadow below each course.
      vec2 cell = p / vec2(.2, .34);
      vec2 f = fract(cell);
      float tone = amtHash(floor(cell));
      float roll = .80 + .29 * sin(3.14159 * f.x);
      float lap = 1. - .42 * smoothstep(.20, .0, f.y);
      base *= mix(.985, roll, amtFade(.2, width.x));
      base *= mix(.958, lap, amtFade(.34, width.y));
      base *= 1. + (tone - .5) * .30 * amtFade(.3, max(width.x, width.y));
      float moss = amtCloud(p * vec2(.55, .42)) * .6 + amtCloud(p * 1.9) * .4;
      base = mix(base, base * vec3(.63, .66, .64), .72 * smoothstep(.45, .83, moss));
    } else if (kind == 2.) {
      // Running bond, 25 x 7.7 cm, pale joints.
      vec2 cell = p / vec2(.25, .077);
      cell.x += .5 * mod(floor(cell.y), 2.);
      vec2 f = fract(cell);
      float fade = amtFade(.077, width.y) * amtFade(.25, width.x);
      float joint = max(step(f.y, .15), step(f.x, .05));
      vec3 wall = base * (.83 + .34 * amtHash(floor(cell)));
      base = mix(mix(base, vec3(.41, .37, .32), .17), mix(wall, vec3(.41, .37, .32), joint), fade);
      base *= .87 + .24 * amtCloud(p * .8);
    } else if (kind == 3.) {
      // Vertical board and batten cladding.
      float cell = p.x / .15;
      float f = fract(cell);
      float gap = smoothstep(.0, .09, f) * smoothstep(1., .91, f);
      base *= mix(.91, .45 + .55 * gap, amtFade(.15, width.x));
      base *= 1. + .28 * (amtHash(vec2(floor(cell), 3.)) - .5) * amtFade(.3, width.x);
      base *= .86 + .26 * amtCloud(p * vec2(2.3, .5));
    } else if (kind == 4.) {
      float lit = floor(vGrain.y * .5 + .001);
      float high = vGrain.y - 2. * lit;
      float facing = clamp(dot(view, n), 0., 1.);
      float mirror = .10 + .62 * pow(1. - facing, 3.);
      vec3 sky = amtDusk ? vec3(.055, .064, .098) : mix(vec3(.18, .23, .19), vec3(.60, .70, .80), high);
      base *= .45 + .55 * high;
      emission += sky * mirror;
      if (amtDusk && lit > 0.) emission += vec3(1.15, .66, .29) * (.42 + .5 * high);
    } else if (kind == 5.) {
      if (amtDusk) emission += vec3(1.9, 1.24, .62);
    } else if (kind == 6.) {
      // Grey granite setts, worn paler along the wheel tracks.
      vec2 cell = p / .16;
      cell.x += .5 * mod(floor(cell.y), 2.);
      vec2 f = abs(fract(cell) - .5);
      float fade = amtFade(.16, max(width.x, width.y));
      base *= mix(.90, (1. - .42 * step(.42, max(f.x, f.y))) * (.8 + .4 * amtHash(floor(cell))), fade);
      base *= .76 + .43 * amtCloud(p * .55) + .09 * amtCloud(p * 3.1);
    }
  }
`

/** Clay, brick, timber, glass and setts of the Fischereiamt in one opaque material. */
export function fabric(dusk: Dusk) {
  const material = new MeshLambertMaterial({ vertexColors: true })
  material.name = 'Fischereiamt · Klinker, Ziegel, Schalung'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.amtDusk = dusk
    shader.vertexShader =
      'attribute vec3 grain;' +
      varying +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = grain;')
    shader.fragmentShader =
      varying +
      shader.fragmentShader.replace('void main() {', pattern + '\nvoid main() {').replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
          amtSurface(diffuseColor.rgb, totalEmissiveRadiance, normal, normalize(vViewPosition));`,
      )
  }
  return material
}
