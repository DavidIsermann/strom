import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
} from 'three'
import { seeded } from '../world/path'

/** Periodic value noise at four scales, packed into one small mip chain. */
function weathering() {
  const size = 128
  const rand = seeded(1894)
  const values = Float32Array.from({ length: size * size * 4 }, () => rand())
  const data = new Uint8Array(size * size * 4)
  const noise = (x: number, y: number, scale: number, salt: number) => {
    const n = size / scale
    const i = Math.floor(x / scale),
      j = Math.floor(y / scale)
    const s = x / scale - i,
      t = y / scale - j
    const at = (a: number, b: number) => values[salt * size * size + (b % n) * n + (a % n)]
    const u = s * s * (3 - 2 * s),
      v = t * t * (3 - 2 * t)
    return (
      (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
      (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    )
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4
      data[k] = 255 * (0.55 * noise(x, y, 32, 0) + 0.3 * noise(x, y, 16, 1) + 0.15 * noise(x, y, 8, 2))
      data[k + 1] =
        255 * (0.5 * noise(x, y, 16, 3) + 0.32 * noise(x, y, 8, 0) + 0.18 * noise(x, y, 4, 1))
      data[k + 2] = 255 * (0.55 * noise(x, y, 4, 2) + 0.45 * noise(x, y, 2, 3))
      data[k + 3] = 255 * values[y * size + x]
    }
  const map = new DataTexture(data, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const declarations = /* glsl */ `
  uniform sampler2D craneNoise;
  varying vec2 craneUv;
  varying vec3 cranePlate;
  varying float craneHeight;
  // Written by the colour block, read by roughness and normal below.
  vec2 craneTilt = vec2(0.);
  float craneRough = .6;
  float craneMetal = 0.;
  // Domed heads in a square grid. xy leans the normal, z is the coverage.
  vec3 craneHeads(vec2 p, vec2 pitch, float radius, float pixel) {
    vec2 q = (fract(p/pitch)-.5)*pitch;
    float r = length(q);
    float head = 1.-smoothstep(radius-.5*pixel, radius+.5*pixel, r);
    return vec3(q/radius*head, head) * (1.-smoothstep(.4*radius, 1.3*radius, pixel));
  }
  float craneLine(float d, float halfWidth, float pixel) {
    return (1.-smoothstep(halfWidth, halfWidth+pixel, abs(d))) * min(1., 2.*halfWidth/max(pixel,.0001));
  }
`

const colour = /* glsl */ `
  int kind = int(cranePlate.x + .5);
  vec2 m = craneUv;
  float span = cranePlate.y;
  vec2 salt = cranePlate.z * vec2(7.13, 3.71);
  // Sample before branching so every lookup keeps valid derivatives.
  vec4 broad = texture2D(craneNoise, m*.13 + salt);
  vec4 fine = texture2D(craneNoise, m*.9 + salt.yx);
  vec4 runs = texture2D(craneNoise, vec2(m.x*1.1, m.y*.07) + salt);
  vec4 grain = texture2D(craneNoise, vec2(m.x*4.3, m.y*.21) + salt.yx);
  float pixel = max(length(dFdx(m)), length(dFdy(m)));
  vec3 tone = vec3(1.);
  const vec3 rust = vec3(.145,.052,.021);
  if (kind <= 3 || kind == 9) {
    // Matt silver paint, dulled by soot, with rust at laps and rivets.
    tone *= .77 + .3*broad.r + .17*(fine.b-.5);
    vec3 heads = vec3(0.);
    float lap = 0.;
    if (kind == 1) {
      // One row of rivets along both edges of a web.
      float edge = min(m.y, span-m.y);
      float row = m.y < .5*span ? m.y-.052 : m.y-span+.052;
      if (abs(row) < .05) heads = craneHeads(vec2(m.x, row+.05), vec2(.125,.1), .019, pixel);
      lap = craneLine(edge-.1, .004, pixel);
    } else if (kind == 2) {
      heads = craneHeads(m, vec2(.155), .023, pixel);
    } else if (kind == 3) {
      // Tank plates with double-riveted seams and a riveted belt on top.
      float seam = mod(m.x+.35, 1.55)-.775;
      if (abs(seam) < .05) heads = craneHeads(vec2(seam+.05, m.y), vec2(.1,.12), .021, pixel);
      float belt = span-m.y-.34;
      if (abs(belt) < .05) heads += craneHeads(vec2(m.x, belt+.05), vec2(.12,.1), .021, pixel);
      float foot = m.y-.07;
      if (abs(foot) < .05) heads += craneHeads(vec2(m.x, foot+.05), vec2(.12,.1), .021, pixel);
      lap = max(craneLine(seam-.06, .005, pixel), craneLine(belt+.06, .005, pixel));
      // Rain has washed dirt down from the rim.
      float below = 1.-smoothstep(.1, 2.6, span-m.y);
      tone *= 1.-.42*smoothstep(.45,.7,runs.g)*(.35+.65*below);
      tone = mix(tone, rust*3.1, .62*below*smoothstep(.6,.76,runs.g));
    } else if (kind == 9) {
      tone = mix(tone, vec3(.31,.37,.2), .6*smoothstep(.5,.72,broad.g));
    }
    float worn = smoothstep(.6,.74, .55*fine.g + .45*broad.g);
    float bleed = lap*.75 + .5*heads.z*smoothstep(.45,.65,broad.g) + .55*worn;
    tone = mix(tone, rust*2.6*(.7+.6*fine.b), clamp(bleed,0.,.85));
    craneTilt = heads.xy*.75;
    craneRough = mix(.47, .86, clamp(bleed+.35*fine.g,0.,1.));
    craneMetal = .34*(1.-clamp(bleed*1.4,0.,1.));
  } else if (kind == 4) {
    // Vertical matchboarding, 11 cm wide. The blue has flaked off down to
    // silvery wood in long splinters, board by board.
    float board = floor(m.x/.11);
    float across = fract(m.x/.11)*.11;
    float id = fract(sin(board*91.17)*4375.85);
    float joint = craneLine(min(across,.11-across), .0035, pixel);
    vec4 flake = texture2D(craneNoise, vec2(m.x*2.6 + id*3., m.y*.19 + id*5.));
    float exposure = flake.g*.62 + grain.b*.2 + broad.r*.3;
    float bare = smoothstep(.63,.68, exposure + .1*(id-.5) - .05*smoothstep(1.4,.5,m.y));
    vec3 blue = vec3(.026,.142,.262) * (.8+.32*id+.3*(fine.g-.5));
    blue = mix(blue, vec3(.09,.2,.27), .35*smoothstep(.45,.75,broad.g));
    vec3 wood = mix(vec3(.142,.088,.052), vec3(.27,.225,.172), grain.r) * (.72+.5*grain.b);
    tone = mix(blue, wood, .92*bare);
    // Patchy greyish repaint where the lower boards have been cleaned.
    float patchy = (1.-smoothstep(1.05,1.3,m.y+.35*broad.g))*smoothstep(.36,.46,broad.r);
    tone = mix(tone, vec3(.105,.15,.165)*(.85+.3*fine.g), .72*patchy);
    tone *= 1.-.75*joint;
    tone *= .74+.26*smoothstep(0.,.5,m.y);
    // Shadow line under the eaves.
    tone *= .62+.38*smoothstep(0.,.22,span-m.y);
    float lean = (across/.11-.5)*smoothstep(.035,.052,abs(across-.055));
    craneTilt = vec2(lean*.55*(1.-smoothstep(.01,.04,pixel)), 0.);
    craneRough = mix(.62,.94,bare);
  } else if (kind == 5) {
    // Small steel-framed panes, some dusty, some replaced by pale glass.
    vec2 pane = m/vec2(.3,.335);
    vec2 cell = floor(pane);
    float id = fract(sin(dot(cell,vec2(12.9898,78.233))+cranePlate.z*17.)*43758.5453);
    vec2 d = min(fract(pane),1.-fract(pane))*vec2(.3,.335);
    float bars = max(craneLine(d.x,.014,pixel), craneLine(d.y,.014,pixel));
    float dust = .35*id + .55*broad.g + .25*smoothstep(.12,.0,d.y);
    tone = mix(vec3(.012,.016,.017), vec3(.13,.135,.112), smoothstep(.45,.95,dust));
    tone = mix(tone, vec3(.115,.108,.098), bars);
    craneRough = mix(.16+.5*dust, .7, bars);
  } else if (kind == 6) {
    tone *= .7+.6*fine.g;
    tone = mix(tone, rust*(.8+.8*fine.b), .6*smoothstep(.48,.68,broad.g));
    craneRough = .72;
    craneMetal = .25;
  } else if (kind == 7) {
    tone *= .72+.34*broad.g+.36*(fine.b-.4);
    tone = mix(tone, vec3(.17,.23,.09), .6*smoothstep(.5,.68,broad.g));
    craneRough = .95;
  } else if (kind == 8) {
    float strand = .5+.5*sin((m.x*52.+m.y*68.)*1.9);
    tone *= mix(.8, .5+.7*strand, 1.-smoothstep(.006,.02,pixel));
    craneRough = .55;
  } else {
    tone *= .9+.15*fine.g;
    tone = mix(tone, rust*2., .6*smoothstep(.62,.72,.6*fine.g+.4*broad.g));
    craneRough = .32;
  }
  // Splash water and dust near the ground.
  tone *= mix(.66, 1., smoothstep(-.1, 1.15, craneHeight));
  diffuseColor.rgb *= tone;
`

const relief = /* glsl */ `#include <normal_fragment_maps>
  if (dot(craneTilt,craneTilt) > 1e-6) {
    // Surface axes along the metric uv, valid without tangents.
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
    vec2 tx = dFdx(craneUv), ty = dFdy(craneUv);
    float turn = sign(tx.x*ty.y - ty.x*tx.y);
    vec3 du = (px*ty.y - py*tx.y)*turn;
    vec3 dv = (py*tx.x - px*ty.x)*turn;
    normal = normalize(normal
      + du*craneTilt.x/max(length(du),1e-9)
      + dv*craneTilt.y/max(length(dv),1e-9));
  }
`

/** Metres from the camera between which the fittings arrive, each part at its
 * own distance. Complete at 170 m from the rider in every riding camera, all
 * gone before index.ts hides the mesh. */
export const arrival = { all: 178, none: 222 }

/** One material for the whole crane: paint, timber, glass, iron and concrete. */
export function craneMaterial() {
  const map = weathering()
  const material = new MeshStandardMaterial({ vertexColors: true })
  material.name = 'Bilker Hafenkran · Stahl und Holz'
  material.userData.roadLight = 'figure'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.craneNoise = { value: map }
    shader.vertexShader =
      'attribute vec3 plate;\nvarying vec2 craneUv;\nvarying vec3 cranePlate;\nvarying float craneHeight;\n' +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        craneUv = uv;
        // The third value is a number per part, plus one on loose parts.
        cranePlate = vec3(plate.xy, fract(plate.z));
        craneHeight = position.y;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        if (plate.z >= 1. && distance(cameraPosition.xz, modelMatrix[3].xz)
          > mix(${arrival.all}., ${arrival.none}., cranePlate.z)) gl_Position = vec4(2., 2., 2., 1.);`,
        )
    shader.fragmentShader =
      declarations +
      shader.fragmentShader
        .replace('#include <map_fragment>', colour)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = craneRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = craneMetal;')
        .replace('#include <normal_fragment_maps>', relief)
  }
  return { material, map }
}
