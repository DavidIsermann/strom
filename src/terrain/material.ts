import * as THREE from 'three'
import { blendWidth, rhine } from './grid'
import { releaseAfterUpload } from './upload'

async function loadImage(name: string) {
  const url = '/materials/' + name + '.jpg'
  try {
    const img = await new THREE.ImageLoader().loadAsync(url)
    return { img, url }
  } catch (cause) {
    // The field can still fail first. Report JPEG errors only when used.
    return { error: new Error('Cannot load local terrain texture ' + url, { cause }) }
  }
}

export function loadDetailImages() {
  return ['grass', 'paving', 'stone', 'lane'].map(loadImage)
}

/** Resample the local colour maps once. Keep the four mip chains under 5.34 MiB. */
async function detail(source: ReturnType<typeof loadImage>) {
  const result = await source
  if (result.error) throw result.error
  const { img, url } = result
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Missing canvas for terrain texture ' + url)
  context.drawImage(img, 0, 0, 512, 512)
  const texture = new THREE.CanvasTexture(canvas)
  releaseAfterUpload(texture)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  // Scale detail around a known linear albedo across local texture variants.
  const pixels = context.getImageData(0, 0, 512, 512).data
  let sum = 0
  for (let i = 0; i < pixels.length; i += 4 * 13) {
    sum += (.22 * pixels[i] + .69 * pixels[i + 1] + .09 * pixels[i + 2]) ** 2
  }
  return { texture, gain: 1 / Math.max(.02, sum * 13 / (512 * 512 * 255 * 255)) }
}

const surface = /* glsl */ `
  vec3 p = terrainPosition;
  vec2 uv = p.xz;
  vec4 field = texture2D(terrainField, (uv - terrainGrid.xy + .5) / terrainGrid.zw);
  float cobbles = smoothstep(.10, .45, field.g);
  float sand = smoothstep(.55, .74, field.g);
  float rock = smoothstep(.82, .97, field.g);
  vec3 face = normalize(groundNormal);
  float wall = 1.0 - smoothstep(.45, .90, abs(face.y));
  // Triplanar stone keeps the courses horizontal even on steep retaining walls.
  vec3 stoneTop = texture2D(stoneMap, uv * .30).rgb;
  vec3 sideX = texture2D(stoneMap, p.zy * vec2(.30, .35)).rgb;
  vec3 sideZ = texture2D(stoneMap, p.xy * vec2(.30, .35)).rgb;
  vec3 stone = mix(stoneTop, mix(sideX, sideZ, face.z * face.z), wall) * gain.z;
  stone = mix(stone, vec3(dot(stone,vec3(.3,.6,.1))), .50);
  vec3 pavers = texture2D(pavingMap, uv * .37).rgb * gain.y;
  // Slight weathering at a second scale without repeating high-contrast joints.
  float wear = dot(texture2D(laneMap, uv * .036).rgb, vec3(.23,.66,.11)) * gain.w;
  pavers *= .94 + .075 * min(wear, 2.);
  vec3 tarmac = texture2D(laneMap, uv * .26).rgb * gain.w;
  vec3 sod = texture2D(grassMap, uv * .265).rgb;
  vec3 tufts = texture2D(grassMap, mat2(.091, .046, -.046, .091) * uv).rgb;
  vec3 grass = mix(sod, tufts, .34) * gain.x;
  // More moisture on the low floodplain. South-facing crests dry out first.
  // Local grass detail breaks up the surveyed one-metre mask at path edges.
  float moisture = 1. - smoothstep(2., 8., p.y);
  float exposed = clamp(dot(face.xz, vec2(-.8, .6)), 0., 1.);
  // The park should still read as mixed grass after the individual blades
  // are below pixel size. A second field at paddock scale breaks up the
  // one-metre survey. Both samples have a stable northing and easting.
  vec3 meadow = texture2D(grassMap,mat2(.0071,-.0056,.0056,.0071)*uv).rgb * gain.x;
  vec3 bank = texture2D(grassMap,mat2(.017,.009,-.009,.017)*uv).rgb * gain.x;
  float cover = clamp(dot(.56*meadow+.44*bank,vec3(.23,.66,.11))-1.,-.66,.75);
  float growth = field.r + .095 * moisture - .14 * exposed + .26*cover;
  float fibers = clamp(dot(grass, vec3(.23,.66,.11)) - 1., -.7, .7);
  float pasture = smoothstep(.15, .48, field.r + .22 * fibers);
  vec3 lawn = mix(vec3(.161,.174,.071), vec3(.076,.179,.061), smoothstep(.58, 1., growth));
  float thin = (1.-smoothstep(-.47,.05,cover+.16*fibers))*(1.-.56*moisture);
  lawn *= vec3(1.+.16*cover, .96+.26*cover, .91+.28*cover);
  lawn = mix(lawn,vec3(.202,.177,.062),thin*.65);
  vec3 mineral = mix(tarmac * vec3(.106,.104,.099), pavers * vec3(.248,.255,.261), cobbles);
  mineral = mix(mineral, mix(tarmac, stoneTop * gain.z, .34) * vec3(.39,.30,.18), sand);
  mineral = mix(mineral, stone * vec3(.214,.196,.168), rock);
  vec3 groundColor = mix(mineral, mix(grass, vec3(dot(grass,vec3(.3,.6,.1))), .55) * lawn, pasture);
  groundColor = mix(groundColor, stone * vec3(.169,.192,.202), wall);
  // Dark wet stone at the waterline. Keep above-water slopes independent
  // of the app's infinite water plane.
  groundColor *= mix(.48, 1., smoothstep(.02, 1.2, p.y));
  float cameraRange = length(vViewPosition);
  float fine = 1. - smoothstep(13., 42., cameraRange);
  diffuseColor.rgb *= groundColor;
`

const bump = /* glsl */ `
  float heightDetail = dot(groundColor, vec3(.23,.66,.11)) * mix(.009,.027,max(pasture,wall));
  vec3 gx = dFdx(-vViewPosition), gy = dFdy(-vViewPosition);
  vec3 tx = cross(gy, normal), ty = cross(normal, gx);
  float determinantT = dot(gx, tx);
  vec3 gradientT = dFdx(heightDetail)*tx + dFdy(heightDetail)*ty;
  normal = normalize(normal - fine * sign(determinantT) * gradientT / max(1e-6,abs(determinantT)));
`

export async function makeMaterial(
  rgba: Uint8Array<ArrayBuffer>,
  grid = rhine,
  focus = new THREE.Vector2(),
  images = loadDetailImages(),
) {
  const maps = images.map(detail)
  const [grass, paving, stone, lane] = await Promise.all(maps).catch(error => {
    // Let the fallback start immediately, including when another JPEG is still decoding.
    for (const map of maps) void map.then(m => m.texture.dispose(), () => {})
    throw error
  })
  const field = new THREE.DataTexture(rgba, grid.textureWidth, grid.textureHeight)
  releaseAfterUpload(field)
  field.generateMipmaps = true
  field.magFilter = THREE.LinearFilter
  field.minFilter = THREE.LinearMipmapLinearFilter
  field.needsUpdate = true
  const material = new THREE.MeshLambertMaterial()
  material.userData.roadLight = true
  material.name = 'Rhein · Boden und Horizont'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      terrainField: { value: field },
      terrainFocus: { value: focus },
      terrainGrid: { value: new THREE.Vector4(grid.X, grid.Z, grid.W, grid.H) },
      grassMap: { value: grass.texture }, pavingMap: { value: paving.texture },
      stoneMap: { value: stone.texture }, laneMap: { value: lane.texture },
      gain: { value: new THREE.Vector4(grass.gain, paving.gain, stone.gain, lane.gain) },
    })
    shader.vertexShader = `
      varying vec3 terrainPosition, groundNormal;
      attribute vec2 terrainMorph;
      attribute vec3 coarseNormal;
      uniform vec2 terrainFocus;
    ` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        float radius = terrainMorph.x;
        float collapse = step(.5, radius) * smoothstep(radius - ${blendWidth}.0, radius,
          distance(terrainFocus, position.xz));
        objectNormal = mix(objectNormal, coarseNormal, collapse);
        groundNormal = objectNormal;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.y += terrainMorph.y * .005 * collapse;
        terrainPosition = transformed;
      `)
    shader.fragmentShader = `
      varying vec3 terrainPosition, groundNormal;
      uniform sampler2D terrainField, grassMap, pavingMap, stoneMap, laneMap;
      uniform vec4 gain, terrainGrid;
    ` + shader.fragmentShader
      .replace('#include <map_fragment>', surface)
      .replace('#include <normal_fragment_maps>', bump)
      .replace('#include <aomap_fragment>', `
        // Direct and sky visibility stay independent. Nearby dynamic shadow
        // casters take over from the static solar term inside the shadow map.
        float bakedSun = .90;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          bakedSun = mix(.38, bakedSun, smoothstep(28., 45., cameraRange));
        #endif
        reflectedLight.directDiffuse *= mix(1., field.b, bakedSun);
        reflectedLight.indirectDiffuse *= mix(.45, 1., field.a);
      `)
  }
  material.addEventListener('dispose', () => {
    for (const map of [grass, paving, stone, lane]) map.texture.dispose()
    field.dispose()
  })
  return material
}
