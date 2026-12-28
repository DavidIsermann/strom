import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Int8BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  Uint8BufferAttribute,
} from 'three'
import { clamp, seeded } from '../world/path'
import { length, level, median, outside, point, ramp, type Ground } from './alignment'
import { dx, dz, farCover, nearCover } from './survey'
import { crossings } from './junction'
import { covers } from './stern-survey'

// Four different sprays, baked once. Small lobes sit in front of
// the older shaded leaves. Leave a gutter for the mip chain.
function leaves() {
  const size = 192,
    width = size * 2
  const pixels = new Uint8ClampedArray(4 * width * width)
  const rand = seeded(1098)
  for (let t = 0; t < 4; t++) {
    const ox = (t % 2) * size,
      oy = Math.floor(t / 2) * size
    for (let i = 0; i < 60; i++) {
      const side = rand() * 2 - 1
      const x = 96 + side * 69
      const y = 17 + 144 * rand() * (1 - 0.5 * side * side)
      const r = 12 + 15 * rand()
      const light = 0.52 + 0.5 * rand()
      for (let j = 0; j < 90; j++) {
        const a = rand() * 2 * Math.PI
        const reach = Math.sqrt(rand())
        const u = Math.round(x + r * Math.cos(a) * reach)
        const v = Math.round(y + r * Math.sin(a) * reach)
        const value = (80 + 115 * rand() + 44 * Math.sin(a) * reach) * light
        const dir = rand() > 0.5 ? 1 : -1
        for (let l = -2; l <= 2; l++)
          for (let k = -2; k <= 2; k++) {
            if ((k + l * dir) ** 2 + 1.6 * l * l > 8) continue
            if (u + k < 4 || v + l < 4 || u + k >= size - 4 || v + l >= size - 4) continue
            const p = 4 * ((oy + v + l) * width + ox + u + k)
            pixels[p] = value * (0.8 + 0.1 * l)
            pixels[p + 1] = value * (0.98 + 0.09 * l)
            pixels[p + 2] = value * (0.87 + 0.05 * l)
            pixels[p + 3] = 255
          }
      }
    }
  }
  const map = new DataTexture(new Uint8Array(pixels.buffer), width, width)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// A single indexed draw, in station order. Both banks stay in the
// same range, including around the exit where the median bends away.
function foliage(ground: Ground) {
  const pos: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const offsets: number[] = []
  const rand = seeded(7627)
  const sage = [0x566d35, 0x617b34, 0x405e32, 0x617531, 0x778537, 0x577338].map((c) => new Color(c))
  function stool(u: number, v: number, h: number, side: number) {
    const floor = level(ground, u, v) - 0.11
    // Draw the same random numbers either way, so nothing else moves.
    const [px, , pz] = point(u, v, 0)
    const paved = covers(px, pz)
    const tint = sage[Math.floor(rand() * sage.length)]
    for (let i = 0; i < 4; i++) {
      const tile = Math.floor(rand() * 4)
      const angle = Math.PI * (0.25 * i + 0.23 * rand())
      const along = Math.cos(angle),
        across = Math.sin(angle)
      const r = h * (0.55 + 0.47 * rand())
      const height = h * (0.69 + 0.47 * rand())
      const shift = (rand() - 0.5) * height * 0.7
      const first = pos.length / 3
      for (let j = 0; j < 3; j++) {
        const p = j - 1
        const spread = r * p
        for (const y of [0, 1]) {
          const bow = (1 - p * p) * 0.21 * r
          const x = u + spread * along + shift * y - bow * across
          const crown = spread * across * 0.77 + bow * along
          const z = v + side * Math.max(-Math.abs(v - median(u)) + outside(u) + 1.2, crown * side)
          const q = point(x, z, floor + (y ? height * (1 - 0.21 * p * p) : -0.17 * h))
          pos.push(...q)
          const b = (y ? 1.32 : 0.36) * (1 - 0.19 * p * p)
          colors.push(tint.r * b * 255, tint.g * b * 255, tint.b * b * 255)
          // Upward-biased normals keep backlit sprays readable.
          const nn = p * 0.56,
            sun = y ? 0.94 : 0.45
          const nx = (dx * along - dz * across) * nn - dz * side * 0.44
          const nz = (dz * along + dx * across) * nn + dx * side * 0.44
          const n = 127 / Math.hypot(nx, nz, sun)
          normals.push(Math.round(nx * n), Math.round(sun * n), Math.round(nz * n))
          uv.push(((tile % 2) + j / 2) * 0.5, (Math.floor(tile / 2) + y) * 0.5)
        }
        const k = first + j * 2
        if (j && !paved) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
  }
  for (let u = 0; u < length; u += 3) {
    offsets.push(indices.length)
    const i = Math.floor(u / 18)
    const near = parseInt(nearCover[i], 16) / 15
    const far = parseInt(farCover[i], 16) / 15
    const s = u + rand() * 2
    const m = median(s),
      edge = outside(s)
    if (crossings.some((p) => Math.abs(p.center - s) < p.width * 0.5 + 7)) continue
    if (far > 0.12 && rand() < 0.37 + far)
      stool(s, m - edge - 4.3 - rand() * 3.5, (2.25 + 5.9 * far) * (0.61 + rand() * 0.65), -1)
    if (s > 1950 && s < 2570) {
      if (s > 2040 && s < 2490 && Math.abs(s - 2297) > 17 && rand() < 0.63)
        stool(s, ramp(s) + 5.7 + rand(), 0.45 + rand() * 1.8, 1)
      continue
    }
    const south = s > 2600
    const density = near * (0.73 + 0.27 * Math.sin(s * 0.11)) + 0.13
    if (rand() < density) {
      const h = (south ? 3.58 : 2.06) * (0.33 + 0.84 * rand()) * (0.53 + 0.66 * near)
      stool(s, m + edge + 2.87 + rand() * 1.64, h, 1)
    }
    if (south && rand() < near * 0.66) stool(s, m + edge + 7 + rand() * 5, 0.61 + rand() ** 2 * 2.7, 1)
  }
  offsets.push(indices.length)
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Int8BufferAttribute(normals, 3, true))
  geo.setAttribute('color', new Uint8BufferAttribute(colors, 3, true))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return { geo, offsets }
}

export function scrub(ground: Ground) {
  const { geo, offsets } = foliage(ground)
  const material = new MeshLambertMaterial({
    map: leaves(),
    side: DoubleSide,
    vertexColors: true,
    alphaTest: 0.36,
    alphaToCoverage: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `
        #include <normal_fragment_begin>
        normal *= faceDirection;
      `,
      )
      .replace(
        '#include <alphatest_fragment>',
        `
        diffuseColor.rgb *= 1.18 / max(diffuseColor.a, .46);
        diffuseColor.a *= 1. - smoothstep(232., 353., length(vViewPosition));
        #include <alphatest_fragment>
      `,
      )
  }
  const mesh = new Mesh(geo, material)
  mesh.name = 'AVUS · Gehölzsaum'
  mesh.matrixAutoUpdate = false
  mesh.receiveShadow = true
  function select(u: number) {
    const a = offsets[clamp(Math.floor((u - 366) / 3), 0, offsets.length - 1)]
    const c = offsets[clamp(Math.ceil((u + 366) / 3), 0, offsets.length - 1)]
    geo.setDrawRange(a, c - a)
    mesh.visible = c > a
  }
  return { mesh, select }
}
