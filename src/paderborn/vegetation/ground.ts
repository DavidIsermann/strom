import * as T from 'three'
import { grain, resolution } from '../../havel-terrain/grain'
import { releaseAfterUpload } from '../../terrain/upload'
import { cells, depth, north, step, west, width } from '../field'
import { drawFields } from './fields'
import picture from './ground.webp'

/** Metres per texel of ground.webp and of the field map. */
const TEXEL = 6
/** Drill rows and litter fade out towards this distance, in metres. */
const NEAR_DETAIL = 155
/** Metres between two passes of the sprayer, and half the gauge of its wheels. */
const TRAMLINES = 21
const GAUGE = 0.9

const spanX = width * step,
  spanZ = depth * step
const columns = spanX / TEXEL,
  rows = spanZ / TEXEL

/** Eight covers of the relief grid, for a page that cannot decode the picture. Alpha as in ground.webp. */
function overview() {
  const tones: [number, number][] = [
    [0x707946, 175],
    [0x6a7746, 175],
    [0x9a8f66, 105],
    [0x7d8a50, 105],
    [0x8b867c, 40],
    [0x747f4a, 175],
    [0x5c563a, 250],
    [0x545c4e, 40],
  ]
  const rgba = new Uint8Array((width + 1) * (depth + 1) * 4)
  let p = 0
  for (const row of cells)
    for (const value of row) {
      const [tone, band] = tones[value % 10]
      rgba.set([tone >> 16, (tone >> 8) & 255, tone & 255, band], p)
      p += 4
    }
  return new T.DataTexture(rgba, width + 1, depth + 1)
}

async function aerial() {
  if (typeof createImageBitmap === 'undefined') return
  try {
    const response = await fetch(picture)
    if (!response.ok) return
    const map = await createImageBitmap(await response.blob(), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    if (map.width === columns && map.height === rows) return map
    map.close()
  } catch {
    // The relief grid colours the ground instead.
  }
}

const vertex = /* glsl */ `
  #include <begin_vertex>
  almePoint = position;
`

const colour = /* glsl */ `
  vec2 p = almePoint.xz;
  float metres = length(vViewPosition);
  vec2 at = (p-almeBounds.xy)/almeBounds.zw;
  vec4 biome = texture2D(almeDetail,mat2(.00165,.0006,-.0006,.00165)*p)*2.-1.;
  vec4 broad = texture2D(almeDetail,mat2(-.008,.009,-.009,-.008)*p+.18*biome.aa)*2.-1.;
  vec4 mid = texture2D(almeDetail,mat2(.056,-.042,.042,.056)*p-.27*biome.aa)*2.-1.;
  vec4 fine = texture2D(almeDetail,p*.272)*2.-1.;
  // Ragged borders: one texel covers six metres of the real edge.
  vec4 land = texture2D(almeLand,at+vec2(mid.a,mid.r+broad.a)*1.5/almeBounds.zw);
  float nearWeight = 1.-smoothstep(20.,${NEAR_DETAIL.toFixed(1)},metres);

  float paved = 1.-smoothstep(.20,.33,land.a);
  float grass = smoothstep(.50,.64,land.a);
  float wood = smoothstep(.80,.96,land.a);
  float field = (1.-paved)*(1.-grass);

  // The picture was exposed for a sunny day. Turn it back into the colour of the surface itself.
  vec3 albedo = mix(vec3(.72,.73,.50),vec3(.66,.76,.46),grass);
  vec3 base = land.rgb*mix(albedo,vec3(.84,.81,.76),paved);
  float moisture = mid.a*.58+broad.a*.46+fine.a*.36+biome.a*.26;

  // Leaf litter of beech and oak, with moss and bare soil in patches.
  float moss = smoothstep(-.1,.55,moisture+.16*mid.r);
  vec3 litterTone = mix(vec3(.128,.083,.041),vec3(.077,.094,.034),moss*.8);
  base = mix(base,mix(land.rgb*vec3(.72,1.06,.74),litterTone,nearWeight*.86),wood);
  // Lush and dry patches in the turf.
  float dry = smoothstep(-.15,.75,mid.a*.6+broad.r*.35+biome.a*.5);
  base = mix(base,base*mix(vec3(.80,.94,.78),vec3(1.24,1.10,.98),dry),grass*(1.-wood)*.8);

  float turf = fine.b*.42+mid.b*.22;
  float micro = mix(fine.r*.17+mid.r*.05,turf,grass*(1.-wood));
  micro = mix(micro,fine.g*.42+mid.g*.18,wood);
  micro = mix(micro,fine.r*.10+mid.r*.07,paved);
  float variation = ((.18*fine.a+.22*mid.a)*nearWeight+.13*broad.a+.10*biome.a)*(1.-.6*paved);

  // Rows and tramlines follow the direction of work measured in the aerial image.
  vec2 parcel = texture2D(almeFields,at).rg;
  float crop = floor(parcel.g*5.+.5);
  if (crop > .5 && field > .02) {
    float turn = parcel.r*3.14159265;
    float across = dot(p,vec2(-sin(turn),cos(turn)))+.05*mid.a;
    float width = max(fwidth(across),1e-4);
    float pitch = crop > 2.5 ? .75 : .5;
    float line = .5+.5*cos(across*6.2831853/pitch);
    float seen = 1.-smoothstep(.22,.5,width/pitch);
    float swath = .5+.5*cos(across*6.2831853/6.);
    float wide = 1.-smoothstep(1.4,3.,width);
    float wheel = abs(abs(mod(across,${TRAMLINES.toFixed(1)})-${(TRAMLINES / 2).toFixed(1)})-${GAUGE.toFixed(2)});
    float track = (1.-smoothstep(.16,.34+width,wheel))*min(1.,.5/width)*(1.-smoothstep(120.,420.,metres));
    vec3 earth = base*vec3(.66,.60,.52);
    vec3 straw = base*vec3(1.16,1.11,.96);
    vec3 leaf = base*vec3(.92,1.16,.84);
    vec3 rowTone = crop < 1.5 ? mix(earth*1.12,straw,line)
      : crop < 2.5 ? mix(base*.88,straw,line)
      : crop < 3.5 ? mix(earth,leaf,smoothstep(.2,.75,line))
      : mix(earth,base*1.12,line);
    vec3 mean = crop < 2.5 ? base : crop < 3.5 ? base : base*.95;
    vec3 worked = mix(mean,rowTone,seen*.85);
    worked *= 1.+.07*(swath-.5)*wide;
    worked = mix(worked,earth*1.18,track*(crop < 1.5 ? .34 : .62));
    base = mix(base,worked,field);
  }
  diffuseColor.rgb *= base*clamp(1.+micro+variation,.3,1.8);
`

const bump = /* glsl */ `
  float height = micro*.009+fine.a*.006;
  vec3 gx = dFdx(-vViewPosition), gy = dFdy(-vViewPosition);
  vec3 tx = cross(gy,normal), ty = cross(normal,gx);
  float det = dot(gx,tx);
  vec3 gradient = dFdx(height)*tx+dFdy(height)*ty;
  normal = normalize(normal-(1.-smoothstep(8.,32.,metres))*sign(det)*gradient/max(abs(det),1e-6));
`

/** One Lambert material for the whole plateau. Dispose of it together with its maps. */
export async function groundMaterial() {
  const bitmap = await aerial()
  const land = bitmap ? new T.Texture(bitmap) : overview()
  land.colorSpace = T.SRGBColorSpace
  const detail = new T.DataTexture(grain(), resolution, resolution)
  detail.wrapS = detail.wrapT = T.RepeatWrapping
  detail.anisotropy = 4
  const fields = new T.DataTexture(
    drawFields(west, north, TEXEL, columns, rows),
    columns,
    rows,
    T.RGFormat,
  )
  for (const texture of [land, detail, fields]) {
    texture.flipY = false
    if (texture !== fields) {
      texture.magFilter = T.LinearFilter
      texture.minFilter = T.LinearMipmapLinearFilter
      texture.generateMipmaps = true
    }
    texture.needsUpdate = true
    releaseAfterUpload(texture)
  }
  const material = new T.MeshLambertMaterial()
  material.name = 'Paderborn · Äcker, Wiesen und Waldboden'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      almeLand: { value: land },
      almeDetail: { value: detail },
      almeFields: { value: fields },
      almeBounds: { value: new T.Vector4(west, north, spanX, spanZ) },
    })
    shader.vertexShader =
      'varying vec3 almePoint;\n' + shader.vertexShader.replace('#include <begin_vertex>', vertex)
    shader.fragmentShader =
      `varying vec3 almePoint;
      uniform sampler2D almeLand, almeDetail, almeFields;
      uniform vec4 almeBounds;
      ` +
      shader.fragmentShader
        .replace('#include <map_fragment>', colour)
        .replace('#include <normal_fragment_maps>', bump)
  }
  return {
    material,
    dispose() {
      for (const texture of [land, detail, fields]) texture.dispose()
      material.dispose()
    },
  }
}
