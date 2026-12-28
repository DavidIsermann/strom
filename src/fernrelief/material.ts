import * as THREE from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { base, columns, rows, pageSize, tileSize, X, Z } from './field'
import type { Page } from './mesh'

const vertex = /* glsl */ `
  #include <begin_vertex>
  if (collapse.y > 0. && collapse.y < 4096.) {
    // At the instant of a topology change the new midpoint still lies on
    // the old edge. Six metres of slack match the CPU update threshold.
    float endRange = collapse.y - 6.;
    float startRange = endRange - min(70., .29 * collapse.y);
    float t = smoothstep(startRange, endRange, distance(cameraPosition.xz, position.xz));
    transformed.y = mix(transformed.y, collapse.x, t);
  }
  terrainPoint = transformed;
  terrainSlope = normal;
`

const surface = /* glsl */ `
  vec2 p = terrainPoint.xz;
  float metres = length(vViewPosition);
  vec4 land = texture2D(horizonMap, (p - terrainGrid.xy + .5) / terrainGrid.zw);
  vec4 page = texture2D(parcelMap, (p - parcelOrigin + 16.5) / 1056.);
  land = mix(land, page, parcelWeight * (1.-smoothstep(330., 560., metres)));
  vec3 n = normalize(terrainSlope);
  float wall = 1.-smoothstep(.42,.85,n.y);
  float stone = max(wall, smoothstep(.12,.25,land.a)*(1.-smoothstep(.28,.40,land.a)));
  float meadow = smoothstep(.32,.43,land.a);
  float field = smoothstep(.53,.625,land.a);
  // One packed luminance map, sampled at different scales and bearings.
  // Broad variations come from the surveyed parcel, fine ones from the sod.
  vec4 grain = texture2D(detailMap, p * .29) * 2. - 1.;
  vec4 clumps = texture2D(detailMap, mat2(.083,.047,-.047,.083)*p) * 2. - 1.;
  vec2 sideScale = vec2(.32,.36);
  float blocks = mix(texture2D(detailMap,terrainPoint.zy*sideScale).b,
    texture2D(detailMap,terrainPoint.xy*sideScale).b,n.z*n.z) * 2. - 1.;
  float mineral = mix(grain.a*.37 + grain.g*.29, mix(grain.b,blocks,wall)*.96, stone);
  float growth = grain.r*.64 + clumps.r*.39 + clumps.g*.17;
  // Anti-aliased seed drills and paired tractor marks follow each field's
  // long axis. Mask interpolated directions at plot boundaries.
  float angle = (land.a*255.-160.)*(3.14159265/95.);
  vec2 across = vec2(-sin(angle), cos(angle));
  float lateral = dot(across,p) + .043*clumps.r;
  float width = fwidth(lateral);
  float drill = sin(lateral*16.53)*(1.-smoothstep(.06,.21,width));
  float track = abs(abs(fract(lateral/18.)-.5)*18.-.84);
  float rut = (1.-smoothstep(.09,.24+min(2.,width),track))/(1.+width*2.);
  float cultivated = field*(1.-smoothstep(.3,2.,width))*(1.-smoothstep(70.,180.,metres));
  float relief = mix(mineral,growth,meadow*(1.-wall)) + cultivated*(.23*drill-.43*rut);
  vec3 albedo = sRGBTransferEOTF(vec4(land.rgb,1.)).rgb;
  // Green turf saturates the survey's palette and reads as one flat carpet.
  // Break up only that part with dry islands a few metres across. Tracks,
  // edges and straw already in the survey keep their colour. Explicit mips
  // drop the blades from the broad samples and still filter far ground.
  float mip = max(3.6, log2(max(1.,1.2*length(fwidth(p)))));
  float cover = textureLod(detailMap, mat2(.0071,-.0056,.0056,.0071)*p, mip).r*1.12
    + textureLod(detailMap, mat2(.017,.009,-.009,.017)*p, mip).r*.88 - 1.;
  float cured = smoothstep(.74,1.04,land.r/max(.01,land.g));
  float turf = meadow*(1.-field)*(1.-stone)*(1.-cured)*(1.-smoothstep(300.,1100.,metres));
  float damp = 1.-smoothstep(2.,8.,terrainPoint.y);
  float dry = clamp(.42 + .6*cured - 2.8*cover - .12*growth - .2*damp, 0., 1.);
  vec3 straw = dot(albedo,vec3(.2126,.7152,.0722)) * vec3(1.08,1.03,.42);
  albedo = mix(albedo, straw, turf*(.16+.46*dry)) * (1.+turf*(.21*dry-.11));
  albedo = mix(albedo, vec3(.16,.15,.13), wall*.78);
  albedo *= mix(.48,1.,smoothstep(.04,1.26,terrainPoint.y));
  diffuseColor.rgb *= albedo * clamp(1.+relief,.30,1.85);
`

const bump = /* glsl */ `
  float height = relief * mix(.006,.012,max(meadow,stone));
  vec3 gx = dFdx(-vViewPosition), gy = dFdy(-vViewPosition);
  vec3 tx = cross(gy,normal), ty = cross(normal,gx);
  float det = dot(gx,tx);
  vec3 gradient = dFdx(height)*tx + dFdy(height)*ty;
  normal = normalize(normal - (1.-smoothstep(12.,37.,metres))*sign(det)*gradient/max(abs(det),1e-6));
`

async function response(name: string, signal: AbortSignal) {
  const result = await fetch(base + name, { signal })
  if (!result.ok) throw new Error('Missing local terrain ' + base + name)
  return result
}

async function image(name: string, signal: AbortSignal) {
  const blob = await (await response(name, signal)).blob()
  const bitmap = await createImageBitmap(blob, {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  if (signal.aborted) {
    bitmap.close()
    signal.throwIfAborted()
  }
  const texture = new THREE.Texture(bitmap)
  texture.flipY = false
  texture.needsUpdate = true
  releaseAfterUpload(texture)
  return texture
}

export async function makeSurface(signal: AbortSignal) {
  const bytes = await (await response('detail.bin', signal)).arrayBuffer()
  if (bytes.byteLength !== 512 * 512 * 4) throw new Error('Invalid terrain detail map')
  const horizon = await image('horizon.webp', signal)
  const detail = new THREE.DataTexture(new Uint8Array(bytes), 512, 512)
  releaseAfterUpload(detail)
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping
  detail.magFilter = THREE.LinearFilter
  detail.minFilter = THREE.LinearMipmapLinearFilter
  detail.generateMipmaps = true
  detail.anisotropy = 4
  detail.needsUpdate = true

  function create(map = horizon, x = 0, z = 0) {
    const weight = { value: 0 }
    const material = new THREE.MeshLambertMaterial()
    material.name = 'Rhein · Deiche und Ackerfluren'
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        horizonMap: { value: horizon },
        detailMap: { value: detail },
        parcelMap: { value: map },
        terrainGrid: { value: new THREE.Vector4(X, Z, columns * tileSize, rows * tileSize) },
        parcelOrigin: { value: new THREE.Vector2(x, z) },
        parcelWeight: weight,
      })
      const varyings = 'varying vec3 terrainPoint, terrainSlope;\n'
      shader.vertexShader =
        varyings +
        'attribute vec2 collapse;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', vertex)
      shader.fragmentShader =
        varyings +
        `
        uniform sampler2D horizonMap, parcelMap, detailMap;
        uniform vec4 terrainGrid;
        uniform vec2 parcelOrigin;
        uniform float parcelWeight;
      ` +
        shader.fragmentShader
          .replace('#include <map_fragment>', surface)
          .replace('#include <normal_fragment_maps>', bump)
    }
    return { material, weight }
  }

  const { material } = create()
  type Entry = { controller: AbortController; fade?: (seconds: number) => void; release?: () => void }
  const cache = new Map<Page, Entry>()
  let lastX = Infinity,
    lastZ = Infinity

  function request(page: Page) {
    const controller = new AbortController()
    const entry: Entry = { controller }
    cache.set(page, entry)
    const name = (page.x - X) / pageSize + '-' + (page.z - Z) / pageSize + '.webp'
    void image(name, controller.signal)
      .then((map) => {
        if (controller.signal.aborted) {
          map.dispose()
          return
        }
        const local = create(map, page.x, page.z)
        page.mesh.material = local.material
        let start: number | undefined
        entry.fade = (seconds) => {
          start ??= seconds
          local.weight.value = THREE.MathUtils.smoothstep(seconds - start, 0, 0.32)
          if (local.weight.value === 1) entry.fade = undefined
        }
        entry.release = () => {
          page.mesh.material = material
          local.material.dispose()
          map.dispose()
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) console.warn('Using terrain overview for ' + name, error)
      })
  }
  function release(page: Page, entry: Entry) {
    entry.controller.abort()
    entry.release?.()
    cache.delete(page)
  }
  function update(pages: Page[], x: number, z: number, seconds: number) {
    for (const entry of cache.values()) entry.fade?.(seconds)
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < 16 ** 2) return
    lastX = x
    lastZ = z
    for (const page of pages) {
      if (!page.photo) continue
      const dx = Math.max(0, page.x - x, x - page.x - pageSize)
      const dz = Math.max(0, page.z - z, z - page.z - pageSize)
      const distance2 = dx * dx + dz * dz
      const entry = cache.get(page)
      if (entry && distance2 > 800 ** 2) release(page, entry)
      else if (!entry && distance2 < 660 ** 2) request(page)
    }
  }
  function dispose() {
    cache.forEach((entry, page) => release(page, entry))
    material.dispose()
    detail.dispose()
    horizon.dispose()
  }
  return { material, update, dispose }
}
