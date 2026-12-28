import {
  CanvasTexture,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'
import { seeded } from '../world/path'

// A single repeatable tile. Grey aggregate, bonded pavers, cloudy wear and
// fine joints have independent channels to keep shallow grazing angles quiet.
export function pavingTile() {
  const size = 128,
    pixels = new Uint8ClampedArray(size * size * 4)
  const rand = seeded(1814)
  const noise = Float32Array.from({ length: size * size }, () => rand() - 0.5)
  function blur(x: number, y: number, n: number) {
    const u = x / n,
      v = y / n,
      r = size / n - 1
    const a = Math.floor(u),
      b = Math.floor(v)
    const row = (j: number) =>
      noise[(a & r) + size * (j & r)] * (1 - u + a) + noise[((a + 1) & r) + size * (j & r)] * (u - a)
    return row(b) * (1 - v + b) + row(b + 1) * (v - b)
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = x + y * size,
        u = (x + (y & 8)) & 127,
        joint = (u & 15) === 0 || (y & 7) === 0
      const grain = noise[i],
        wash = blur(x, y, 16) * 0.66 + blur(x, y, 4) * 0.34
      pixels[i * 4] = 128 + grain * 170 + blur(x, y, 2) * 65
      pixels[i * 4 + 1] =
        132 +
        noise[(u >> 4) + (y >> 3) * 8] * 52 +
        (joint ? -75 : (u & 15) === 1 || (y & 7) === 1 ? 20 : 0)
      pixels[i * 4 + 2] = 128 + wash * 222
      pixels[i * 4 + 3] = 128 + grain * 68 + (y % 64 === 0 ? -104 : 0)
    }
  const map = new DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Screen-door transition only at the far end. Geometry remains opaque and
// depth-tested against the live, progressively simplified DGM surface.
export const reach = 345
const fade = /* glsl */ `
  float metres = length(vViewPosition);
  if (metres > 243.) {
    float threshold=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if (smoothstep(243.,${reach}.0,metres) > threshold) discard;
  }
`
const surface = /* glsl */ `
  vec2 p = vSection.xy;
  float edge = vSection.z-abs(p.x);
  float kind = vSection.w;
  vec4 tile = texture2D(courseMix,p*.42);
  vec4 grit = texture2D(courseMix,p*.96);
  float cloud = texture2D(courseMix,mat2(.12,.05,-.05,.12)*p).b-.5;
  float speckle=(grit.r-.5)*.49+(tile.r-.5)*.58+cloud*.45;
  float dx=clamp(fwidth(p.x),.002,.33),dy=clamp(fwidth(p.y),.002,.8);
  float nearEdge=1.-smoothstep(.0,.32,edge);
  float joint=1.-smoothstep(.09-dx,.09+dx,edge);
  vec3 colour=vec3(.113,.12,.128);
  if(kind<1.5){
    float wear=abs(abs(p.x)-vSection.z*.48);
    colour*=.97+.16*(1.-smoothstep(.07,.56,wear));
    if(kind>.5){
      float dash=1.-smoothstep(1.42-dy,1.42+dy,abs(mod(p.y,9.)-4.5));
      float paint=max(dash*(1.-smoothstep(.065-dx,.065+dx,abs(p.x))),
         1.-smoothstep(.06-dx,.06+dx,abs(edge-.28)));
      colour=mix(colour,vec3(.76,.735,.64),paint*(1.-smoothstep(.06,.32,dx)));
    }
    colour*=1.-.39*nearEdge;
    if(edge<0.)colour=vec3(.34,.32,.28)*(.38+tile.a*1.22);
  }else if(kind<4.5){
    // Bituminous walk, light block crossings and darker permeable parking bays.
    colour=kind<2.5?vec3(.178,.174,.156):kind<3.5?vec3(.40,.35,.295):vec3(.194,.175,.149);
    float band=1.-smoothstep(.22-dx,.22+dx,edge);
    if(kind<2.5)colour=mix(colour,vec3(.316,.227,.157),band);
    else if(kind>3.5){
      float division=abs(mod(p.y+.32,2.64)-1.32);
      float bar=(1.-smoothstep(.072-dy,.072+dy,division))*(1.-smoothstep(.09,.47,dy));
      colour=mix(colour,vec3(.61,.58,.49),bar);
    }
    colour*=mix(1.,.27+1.48*tile.g,kind<2.5?band:1.);
    colour=mix(colour,vec3(.466,.439,.389)*(.31+tile.a*1.36),joint);
    colour*=1.-.22*smoothstep(.04,.12,edge)*(1.-smoothstep(.12,.26,edge));
  }else if(kind<5.5){
    float rut=abs(abs(p.x+cloud*.15)-.83);
    float wheel=1.-smoothstep(.08,.43,rut+.13*speckle);
    colour=mix(vec3(.139,.15,.058),vec3(.44,.327,.194),.32+.68*wheel);
    speckle*=1.6;
    if(edge<.12+.35*speckle)discard;
  }else if(kind<6.5){
    colour=mix(vec3(.372,.074,.042),vec3(.75),1.-smoothstep(.03,.055,abs(mod(p.x,1.22)-.61)));
  }else if(kind<7.5) colour=vec3(.64,.525,.318);
  else if(kind<8.5)colour=mix(vec3(.36,.077,.054),vec3(.73,.71,.67),float(edge<.21));
  else {
    if(edge<.095+.35*speckle)discard;
    colour=mix(vec3(.104,.094,.049),vec3(.143,.126,.069),smoothstep(.0,.32,edge));
  }
  diffuseColor.rgb*=colour*max(.31,1.+speckle);
`

export function pavement(texture: Texture) {
  const material = new MeshLambertMaterial({ side: DoubleSide })
  material.name = 'Am Staad · Asphalt, Klinker und Splitt'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    const vars = 'varying vec4 vSection;\n'
    shader.uniforms.courseMix = { value: texture }
    shader.vertexShader =
      vars +
      'attribute vec4 section;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vSection=section;',
      )
    shader.fragmentShader =
      vars +
      'uniform sampler2D courseMix;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', fade + surface)
  }
  return material
}

export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  if (typeof document === 'undefined') return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  const ctx = sheet.getContext('2d')!
  draw(ctx)
  const map = new CanvasTexture(sheet)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function fittings(sheet: Texture) {
  const dusk = { value: false }
  const material = new MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    roughness: 0.72,
  })
  material.name = 'Am Staad · Emailleschilder und Stahl'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    const vars = 'varying vec3 vMetal;\n'
    Object.assign(shader.uniforms, { enamel: { value: sheet }, nightGame: dusk })
    shader.vertexShader =
      vars +
      'attribute float finish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vMetal=vec3(uv,finish);',
      )
    shader.fragmentShader =
      vars +
      'uniform sampler2D enamel; uniform bool nightGame;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          fade +
            `
        if(vMetal.z>7.5)diffuseColor.rgb*=texture2D(enamel,vMetal.xy).rgb;
`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        if(nightGame) {
          if(abs(vMetal.z-1.)<.1) outgoingLight+=vec3(2.48,1.33,.48);
          if(vMetal.z>7.5 || abs(vMetal.z-3.)<.1) outgoingLight+=.21*diffuseColor.rgb;
        }
        #include <opaque_fragment>`,
        )
  }
  return { material, dusk }
}
