import {
  BufferAttribute,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  type BufferGeometry,
  type Mesh,
  type MeshLambertMaterial,
  type Uniform,
} from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { reliefDistance } from './material'
import type { Edge } from './relief'
import type { Opening } from './rooms'

export type Front = { edge: Edge; openings: Opening[]; relief: boolean }
const width = 1024
const pad = 5
const bin = (x: number) => Math.floor(x / 16)
const key = (i: number, j: number) => i * 65536 + j

// The two supported atlases crop, shear and rotate the same walls differently.
// Rectify only the lit faces into a small single-channel map in wall metres.
// Each TWN1 triangle has its own vertices, so the joins need no new geometry.
function charts(fronts: Front[], meshes: Mesh[]) {
  const walls = fronts.map((front) => {
    const [x, z, bx, bz] = front.edge
    const length = Math.hypot(bx - x, bz - z)
    return {
      ...front,
      x,
      z,
      length,
      density: front.relief ? 3 : 5,
      dx: (bx - x) / length,
      dz: (bz - z) / length,
      vertices: [] as number[],
      geometry: undefined as BufferGeometry | undefined,
      low: Infinity,
      high: -Infinity,
      left: Infinity,
      right: -Infinity,
    }
  })
  const bins = new Map<number, typeof walls>()
  for (const wall of walls) {
    const [x, z, bx, bz] = wall.edge
    for (let i = bin(Math.min(x, bx) - 0.08); i <= bin(Math.max(x, bx) + 0.08); i++) {
      for (let j = bin(Math.min(z, bz) - 0.08); j <= bin(Math.max(z, bz) + 0.08); j++) {
        const id = key(i, j)
        const list = bins.get(id)
        if (list) list.push(wall)
        else bins.set(id, [wall])
      }
    }
  }
  for (const { geometry } of meshes) {
    const { position: p, normal: n } = geometry.attributes
    for (let i = 0; i < p.count; i += 3) {
      if (Math.abs(n.getY(i)) > 0.01 || Math.min(p.getY(i), p.getY(i + 1), p.getY(i + 2)) < 4) continue
      const candidates = bins.get(key(bin(p.getX(i)), bin(p.getZ(i))))
      if (!candidates) continue
      next: for (const wall of candidates) {
        const { x, z, dx, dz, length } = wall
        if (n.getZ(i) * dx - n.getX(i) * dz < 0.9995 || (wall.geometry && wall.geometry !== geometry))
          continue
        let min = Infinity,
          max = -Infinity
        for (let j = i; j < i + 3; j++) {
          const a = p.getX(j) - x,
            b = p.getZ(j) - z
          const s = a * dx + b * dz
          if (s < -0.08 || s > length + 0.08 || Math.abs(b * dx - a * dz) > 0.08) continue next
          min = Math.min(min, s)
          max = Math.max(max, s)
        }
        wall.left = Math.min(wall.left, min)
        wall.right = Math.max(wall.right, max)
        wall.low = Math.min(wall.low, p.getY(i), p.getY(i + 1), p.getY(i + 2))
        wall.high = Math.max(wall.high, p.getY(i), p.getY(i + 1), p.getY(i + 2))
        wall.vertices.push(i, i + 1, i + 2)
        wall.geometry = geometry
        break
      }
    }
  }
  return walls.filter((w) => w.left < 0.08 && w.right > w.length - 0.08)
}

// Integrate fractional coverage into the texel. Keep a little falloff down
// the pane so the light sits behind the photographed lintel and window frame.
function paint(pixels: Uint8Array, x: number, y: number, w: number, h: number, level: number) {
  for (let j = Math.floor(y); j < y + h; j++) {
    const v = Math.min(1, j + 1 - y, y + h - j)
    const light = level * v * (0.59 + (0.42 * (j + 0.5 - y)) / h)
    for (let i = Math.floor(x); i < x + w; i++) {
      const u = Math.min(1, i + 1 - x, x + w - i)
      const index = j * width + i
      pixels[index] = Math.max(pixels[index], Math.round(245 * light * u))
    }
  }
}

export function lightmap(meshes: Mesh[], fronts: Front[], budget: number) {
  const patches = charts(fronts, meshes)
    .map((wall) => ({
      wall,
      w: Math.ceil(wall.length * wall.density) + 2 * pad,
      h: Math.ceil((wall.high - wall.low) * wall.density) + 2 * pad,
      x: 0,
      y: 0,
    }))
    .sort((a, b) => b.h - a.h)
  if (!patches.length) return
  let x = 0,
    y = 0,
    height = 0
  for (const patch of patches) {
    if (patch.w > width) return
    if (x + patch.w > width) {
      x = 0
      y = height
    }
    patch.x = x + pad
    patch.y = y + pad
    height = Math.max(height, y + patch.h)
    x += patch.w
  }
  if (height > 2048) return
  let bytes = meshes.reduce((sum, m) => sum + m.geometry.attributes.position.count * 4, 0)
  // Count every R8 mip level, including the tail of a non-square map.
  for (let w = width, h = height; ; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
    bytes += w * h
    if (w === 1 && h === 1) break
  }
  if (bytes > budget) return
  const pixels = new Uint8Array(width * height)
  for (const { geometry } of meshes) {
    const count = geometry.attributes.position.count
    geometry.setAttribute('lightUV', new BufferAttribute(new Uint16Array(count * 2), 2, true))
  }
  for (const { wall, x, y } of patches) {
    const {
      attributes: { position: p, lightUV },
    } = wall.geometry!
    const scale = wall.density
    for (const i of wall.vertices) {
      const s = (p.getX(i) - wall.x) * wall.dx + (p.getZ(i) - wall.z) * wall.dz
      // The high bit of U marks faces with separate near-field glazing.
      const u = (x + s * scale) / width
      lightUV.setXY(i, (u + Number(wall.relief)) * 0.5, (y + (p.getY(i) - wall.low) * scale) / height)
    }
    for (const pane of wall.openings) {
      const l = pane.x - pane.width * 0.46,
        b = pane.y + 0.04 * pane.height
      const w = pane.width * 0.92,
        h = pane.height * 0.92
      if (l < 0 || l + w > wall.length || b < wall.low || b + h > wall.high) continue
      paint(pixels, x + l * scale, y + (b - wall.low) * scale, w * scale, h * scale, pane.level)
    }
  }
  const map = new DataTexture(pixels, width, height, RedFormat)
  map.name = 'Rheinufer · Fenster'
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  releaseAfterUpload(map)
  return map
}

export function lightPhotographs(
  material: MeshLambertMaterial,
  map: DataTexture,
  dusk: Uniform<boolean>,
) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDusk = dusk
    shader.uniforms.uWindows = { value: map }
    shader.vertexShader =
      'attribute vec2 lightUV; varying vec4 vLightUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         // Cooler offices on the Mannesmannufer, especially the high-rise.
         float office = step(908.,position.z) * (.44 + .56*smoothstep(12.,60.,position.y));
         vLightUV = vec4(fract(2. * lightUV.x), lightUV.y, step(.5,lightUV.x), office);`,
      )
    shader.fragmentShader =
      'uniform bool uDusk; uniform sampler2D uWindows; varying vec4 vLightUV;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        /* glsl */ `
        #include <map_fragment>
        if (uDusk) {
          float pane = texture2D(uWindows,vLightUV.xy).r;
          // Hand over as the relief coverage begins to fall. Otherwise the
          // base wall shines through the gaps between close awnings.
          float handover = smoothstep(${reliefDistance - 95}.,${reliefDistance - 45}.,length(vViewPosition));
          pane *= mix(1.,.62*handover,vLightUV.z);
          // Brighter photographed mullions and blinds should still read as such.
          float glass = 1. - .76 * smoothstep(.08,.51,diffuseColor.g);
          vec3 bulb = mix(vec3(.87,.456,.215), vec3(.6,.432,.294), vLightUV.w);
          totalEmissiveRadiance += bulb * pane * glass;
        }
      `,
      )
  }
}
