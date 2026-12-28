import {
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  MeshLambertMaterial,
  SRGBColorSpace,
  Uint8BufferAttribute,
  type BufferGeometry,
} from 'three'
import { brush } from '../grunewald/brushes'
import type { P } from '../messe/geometry'
import type { Site } from './site'

function leafMap() {
  const map = new CanvasTexture(brush(2))
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

/** Camera distance in metres at which the shoots of each level are gone.
 * index.ts switches whole tiles, measured from the rider. Every value stays
 * below the nearest shoot that any riding camera sees at such a switch. */
export const reaches = [183, 101, 37]

/** Shoots dissolve leaf by leaf, fixed to the card, before their tile
 * changes its draw range. The index ranges and the draw calls stay the same. */
export function leafMaterial() {
  const material = new MeshLambertMaterial({
    vertexColors: true,
    map: leafMap(),
    alphaTest: 0.3,
    side: DoubleSide,
  })
  material.userData.roadLight = 'figure'
  material.onBeforeCompile = (shader) => {
    const io = 'flat varying float leafReach; varying float leafKeep;\n'
    shader.vertexShader =
      'attribute float reach;\n' +
      io +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        leafReach = reach;
        leafKeep = 1. - smoothstep(.55 * reach, reach, length(mvPosition.xyz));`,
      )
    // Fewer, larger patches on the distant levels, three to four pixels each.
    shader.fragmentShader =
      io +
      shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
        vec2 patchCell = floor(vMapUv * 950. / leafReach);
        if (fract(52.9829 * fract(dot(patchCell, vec2(.06711, .11369)))) >= leafKeep) discard;`,
      )
  }
  return material
}

// Four private vertices per shoot. Shade the root and light the outward
// face of each fan rather than projecting a camera-facing hedge.
export function leafUV(geometry: BufferGeometry, counts: readonly number[]) {
  const color = geometry.getAttribute('color')
  const index = geometry.index!
  const reach = new Uint8Array(color.count)
  for (let i = 0; i < index.count; i++) {
    const limit = reaches[counts.findIndex((n) => i < n)]
    const v = index.getX(i)
    // Neighbouring shoots leave at different distances.
    reach[v] = limit * (1 - 0.14 * ((Math.floor(v / 4) * 0.618034) % 1))
  }
  geometry.setAttribute('reach', new Uint8BufferAttribute(reach, 1))
  const uv = new Float32Array(color.count * 2)
  for (let i = 0; i < color.count; i += 4) {
    uv.set([0, 0, 1, 0, 1, 1, 0, 1], 2 * i)
    for (let j = i; j < i + 2; j++)
      color.setXYZ(j, color.getX(j) * 0.32, color.getY(j) * 0.38, color.getZ(j) * 0.3)
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.deleteAttribute('surface')
}

export function bramble(
  site: Site,
  s: number,
  r: number,
  h: number,
  spread: number,
  sprays: number,
  lift = 0,
  depth = 0.72,
) {
  const { rand, leaves } = site
  const p = site.frame(s, r).p
  const rotation = rand() * 6.28
  const tint = [0xfcfcc8, 0xd5e1bb, 0xccdfa2, 0xf3da9f, 0xc3d4d8][Math.floor(rand() * 5)]
  for (let i = 0; i < sprays; i++) {
    const a = i * 2.4 + rotation
    const c = Math.cos(a),
      d = Math.sin(a)
    const reach = spread * (0.21 + 0.79 * rand())
    const height = h * (1.03 - 0.48 * (reach / spread) ** 2 + rand() * 0.23)
    const width = (0.55 + rand() * 0.32) * spread
    const lean = (rand() - 0.5) * 0.59 * h
    function edge(sign: number, t: number): P {
      const along = reach * (0.11 + 0.89 * t)
      const across = width * sign * (0.75 + 0.25 * t)
      return p(
        along * c - across * d,
        lift - Math.min(0.13, h * 0.25) + t * (height + sign * lean),
        (along * d + across * c) * depth,
      )
    }
    leaves.level = i < 4 ? 0 : i < 8 ? 1 : 2
    leaves.face(edge(-1, 0), edge(1, 0), edge(1, 1), edge(-1, 1), tint)
  }
}
