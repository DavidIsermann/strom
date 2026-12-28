import * as T from 'three'
import { seeded } from '../world/path'

// All layers repeat independently. Cut ironwork and the edges of the shrubs
// use the same coverage in the sun shadow and the colour pass.
export const stone = 0,
  brick = 1,
  ashlar = 2,
  paving = 3,
  iron = 4,
  wood = 5,
  lattice = 6,
  privet = 7,
  spray = 8,
  roses = 9,
  hydrangea = 10,
  lantern = 11

// Evenly spread from 1 to 255, neighbours in the sequence far apart.
const order = (i: number) => 1 + Math.floor(255 * ((0.5 + i * 0.618034) % 1))

function atlas() {
  const size = 192
  const pixels = new Uint8ClampedArray(4 * size * size * (lantern + 1))
  const rand = seeded(1931)
  const tones = Array.from({ length: 256 }, () => rand())
  const blocks = Array.from({ length: 36 }, (_, i) => order(i))
  // The blue channel holds the order in which the details dissolve: one value
  // per twig or blossom, and per block of 24 cm on everything built.
  function paint(
    layer: number,
    x: number,
    y: number,
    shade: number,
    alpha = 255,
    flower = 0,
    rank = blocks[(((y + size) % size) >> 5) * 6 + (((x + size) % size) >> 5)],
  ) {
    const i = 4 * ((layer * size + ((y + size) % size)) * size + ((x + size) % size))
    pixels[i] = shade
    pixels[i + 1] = flower
    pixels[i + 2] = rank
    pixels[i + 3] = alpha
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const grain = 31 * rand() + 19 * rand() - 25
      paint(stone, x, y, 220 + grain + (x % 64 === 0 ? -14 : 0))
      paint(lantern, x, y, 248)
      for (const layer of [brick, ashlar, paving]) {
        const w = layer === brick ? 32 : 48
        const h = layer === brick ? 12 : layer === ashlar ? 32 : 48
        const row = Math.floor(y / h),
          col = x + ((row % 2) * w) / 2
        const u = col % w,
          v = y % h
        const joint = u < 2 || v < 2
        const tone = tones[(row * 8 + (Math.floor(col / w) % (size / w))) % 256]
        const face =
          150 + 90 * tone + grain + (u === 2 || v === h - 1 ? 28 : u === w - 1 || v === 2 ? -46 : 0)
        paint(layer, x, y, joint ? (layer === brick ? 114 : 74) + grain * 0.7 : face)
      }
      const bar = x % 24
      const rail = Math.min(Math.abs(y - 21), Math.abs(y - 157)) < 4
      const rod = Math.abs(bar - 12) < 2.2
      const spear = y < 177 ? rod : Math.abs(bar - 12) < (192 - y) * 0.34
      const ring = Math.abs(Math.hypot(bar - 12, (y - 134) * 0.47) - 9) < 1.55
      if (rail || spear) paint(iron, x, y, bar === 11 ? 244 : 165 + grain * 0.48)
      if (rail || spear || ring || Math.abs(y - 111) < 3)
        paint(lattice, x, y, bar === 11 ? 250 : 182 + grain * 0.5)
      if (rail || (bar > 2 && bar < 22 && y < 191 - Math.abs(bar - 12) * 0.86))
        paint(wood, x, y, rail ? 126 : 154 + 56 * tones[x] + grain * 0.55 + (bar < 5 ? 41 : 0))
      paint(privet, x, y, 76 + grain)
    }

  // Twigs are made up of overlapping pointed leaves. The darker lower
  // layers show through at the crown. The green channel masks blossom.
  function leaf(
    layer: number,
    x: number,
    y: number,
    r: number,
    angle: number,
    value: number,
    rank: number,
    petal = false,
  ) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    for (let i = -Math.ceil(r); i <= r; i++)
      for (let j = -Math.ceil(r); j <= r; j++) {
        const u = (i * c + j * s) / r,
          v = (j * c - i * s) / r
        if (Math.abs(v) > (1 - u * u) * 0.53) continue
        paint(layer, x + i, y + j, value * (v < 0 ? 0.81 : 1), 255, petal ? 255 : 0, rank)
      }
  }
  for (const layer of [privet, spray, roses, hydrangea]) {
    const cut = layer !== privet
    for (let i = 0; i < (cut ? 268 : 540); i++) {
      const x = Math.floor(rand() * size),
        y = Math.floor(rand() * size)
      const u = x / size - 0.5,
        v = y / size - 0.42
      if (cut && (u * u * 1.36 + v * v > 0.119 + rand() * 0.063 || y < 13)) continue
      const angle = rand() * 6.28,
        light = 94 + rand() * 123
      for (let j = 0; j < 7; j++) {
        const a = angle + j * 2.39
        leaf(
          layer,
          x + Math.round(Math.cos(a) * 7),
          y + Math.round(Math.sin(a) * 7),
          4 + rand() * 5,
          a,
          light + rand() * 44,
          order(i),
        )
      }
    }
    if (layer !== roses && layer !== hydrangea) continue
    for (let i = 0; i < 13; i++) {
      const x = 34 + Math.floor(rand() * 124),
        y = 65 + Math.floor(rand() * 84)
      if (Math.hypot(x - 96, y - 88) > 64) continue
      for (let k = 0; k < 16; k++) {
        const a = k * 2.4,
          r = Math.sqrt(k) * (layer === roses ? 2 : 2.82)
        leaf(
          layer,
          x + Math.round(Math.cos(a) * r),
          y + Math.round(Math.sin(a) * r),
          2 + rand() * 2.9,
          a,
          127 + rand() * 128,
          order(i),
          true,
        )
      }
    }
  }
  const map = new T.DataArrayTexture(new Uint8Array(pixels.buffer), size, size, lantern + 1)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

/** Camera distance in metres at which the small fittings and blossoms start
 * to thin out and at which the last twig is gone. index.ts adds them to the
 * draw range beyond the second value, for every riding camera. */
export const thinning = [40, 51] as const
/** Distance from the rider at which their beds join the draw range. */
export const detailReach = 54

export function finishes() {
  const map = atlas()
  const dusk = new T.Uniform(false)
  const lambert = () =>
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaTest: 0.32 })
  const material = lambert(),
    detail = lambert()
  const depth = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    side: T.DoubleSide,
    alphaTest: 0.32,
  })
  material.name = 'Westend · Klinker, Staket und Liguster'
  detail.name = 'Westend · Beschläge und Blüten'
  // One program for both. The large forms never thin out.
  const never = new T.Vector2(1e6, 2e6),
    nearby = new T.Vector2(...thinning)
  for (const m of [material, detail, depth]) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.westendMap = { value: map }
      shader.uniforms.westendDusk = dusk
      shader.uniforms.westendThinning = { value: m === detail ? nearby : never }
      shader.vertexShader =
        'attribute float finish; uniform vec2 westendThinning; varying vec3 gardenUV; varying float gone;\n' +
        shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\ngardenUV=vec3(uv,finish);')
          .replace(
            '#include <project_vertex>',
            `#include <project_vertex>
          gone=1.05*smoothstep(westendThinning.x,westendThinning.y,length(mvPosition.xyz));`,
          )
      shader.fragmentShader =
        'uniform highp sampler2DArray westendMap; uniform bool westendDusk; varying vec3 gardenUV; varying float gone;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          vec4 pattern=texture(westendMap,gardenUV);
          // Whole twigs leave one after the other, fixed to their card. Alpha
          // undoes the mip filtering of the order as well.
          if(pattern.b<gone*pattern.a) discard;
          diffuseColor.a*=pattern.a;
          // Restore the colour of the covered sample after mip filtering.
          diffuseColor.rgb*=pattern.r/max(.34,pattern.a);
        `,
          )
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          vec3 petals=gardenUV.z<9.5?vec3(.74,.085,.12):vec3(.83,.74,.62);
          diffuseColor.rgb=mix(diffuseColor.rgb,petals*pattern.r,pattern.g);
        `,
          )
          .replace(
            '#include <normal_fragment_begin>',
            `
          #include <normal_fragment_begin>
          // The cards represent whole sprays. Their upper leaves face the
          // sky even when a card is seen edge on, or from the reverse side.
          if(gardenUV.z>6.5 && gardenUV.z<10.5) {
            normal=normalize(normal+viewMatrix[1].xyz*(.46+.47*pattern.r));
          }
        `,
          )
          .replace(
            '#include <lights_fragment_end>',
            `
          #include <lights_fragment_end>
          if(gardenUV.z>6.5 && gardenUV.z<10.5) {
            reflectedLight.indirectDiffuse+=diffuseColor.rgb*(westendDusk ? .044 : .23);
          }
        `,
          )
          .replace(
            '#include <emissivemap_fragment>',
            `
          if(westendDusk && gardenUV.z>10.5)totalEmissiveRadiance+=vec3(1.61,.76,.27);
        `,
          )
    }
  }
  return {
    material,
    detail,
    depth,
    dusk,
    dispose() {
      map.dispose()
      material.dispose()
      detail.dispose()
      depth.dispose()
    },
  }
}
