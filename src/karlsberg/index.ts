import {
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
} from 'three'
import { Block, Frame, type Ground } from '../am-strom/mesh'
import type { Circuit } from '../world/course'
import { disposeGroup } from '../world/geometry'
import type { Stage } from '../world/renderer'
import { furniture, pavement, surfaceLevel } from './approach'
import { belvedere } from './crown'
import { kaisergarten } from './garden'
import { memorial, shaft } from './hall'
import { karlsberg, yaw } from './site'
import { masonry, patterns, setts } from './surfaces'
import { forecourt, terrace } from './terrace'

export { karlsberg, exclusions } from './site'
export { vergeExclusions } from './drive'

function contactMaterial() {
  const data = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < 64 * 64; i++) {
    const u = ((i % 64) - 31.5) / 32,
      v = ((i >> 6) - 31.5) / 32
    const a = Math.max(0, 1 - u ** 4 - v ** 4)
    data.set([255, 255, 255, Math.round(a * a * 124)], 4 * i)
  }
  const map = new DataTexture(data, 64, 64)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return new MeshBasicMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    // Always in front of the paving, which carries an offset of its own.
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  })
}

export function createKarlsberg(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Karlsberg · Grunewaldturm und Kaisergarten'
  // Follow the same ground on a simplified terrain, without rescaling any
  // storey or pitching the tower. The DGM reference point stays immutable.
  const { x, z } = karlsberg
  const base = ground(x, z)
  root.position.set(x, base, z)
  root.rotation.y = yaw
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const world = (u: number, v: number) => ({ x: x + c * u + s * v, z: z - s * u + c * v })
  const local: Ground = (u, v) => {
    const p = world(u, v)
    return ground(p.x, p.z) - base
  }
  const frame = () => new Frame(new Block(course, local), [0, 0, 0], 0)
  const yard = {
    brick: frame(),
    stone: frame(),
    trim: frame(),
    glass: frame(),
    bulbs: frame(),
    shade: frame(),
  }
  terrace(yard)
  memorial(yard)
  shaft(yard)
  belvedere(yard)
  kaisergarten(yard)
  furniture(yard)
  const lamps = forecourt(yard).map(([u, h, v]) => ({ ...world(u, v), y: base + h }))

  const parts: { mesh: Mesh; counts: number[] }[] = []
  function add(name: string, frame: Frame, material: (geometry: BufferGeometry) => Material) {
    const { geometry, counts } = frame.block.build()
    const mesh = new Mesh(geometry, material(geometry))
    mesh.name = 'Karlsberg · ' + name
    root.add(mesh)
    parts.push({ mesh, counts })
  }
  const common = { vertexColors: true, side: DoubleSide, roughness: 0.83 }
  // Bias the applied ornament by one depth unit so lettering stays separate
  // from the wall even when viewed from several hundred metres away.
  const trim = new MeshStandardMaterial({
    ...common,
    polygonOffset: true,
    polygonOffsetUnits: -1,
    map: patterns(),
    alphaTest: 0.47,
  })
  const glass = new MeshStandardMaterial({
    ...common,
    roughness: 0.36,
    polygonOffset: true,
    polygonOffsetUnits: -2,
    emissive: 0xff9b54,
    emissiveIntensity: 0,
  })
  const bulbs = new MeshStandardMaterial({ ...common, emissive: 0xffbf72, emissiveIntensity: 0 })
  add('Backstein', yard.brick, (g) => masonry(g, false))
  add('Werkstein', yard.stone, (g) => masonry(g, true))
  add('Zierwerk und Garten', yard.trim, () => trim)
  add('Fenster', yard.glass, () => glass)
  add('Laternen', yard.bulbs, () => bulbs)
  add('Kontaktschatten', yard.shade, contactMaterial)
  // The mouth of the drive lies inside the rider's shadow camera. It takes
  // the shadows of the trees like the asphalt and the turf on either side.
  const { material: granite, slabs } = setts()
  const paving = pavement(surfaceLevel(course, local, world, base), slabs)
  const cobbles = new Mesh(paving.geometry, granite)
  cobbles.name = 'Karlsberg · Pflaster der Zufahrt'
  cobbles.receiveShadow = true
  root.add(cobbles)
  parts.push({ mesh: cobbles, counts: paving.counts })

  // Keep the entire silhouette in the first three index prefixes. No LOD
  // traversal, ground queries, animation or material work while out of range.
  let previous = -1
  function update(east: number, south: number) {
    const d = (east - x) ** 2 + (south - z) ** 2
    const lod = d > 2900 ** 2 ? -1 : d > 490 ** 2 ? 0 : d > 195 ** 2 ? 1 : 2
    if (lod === previous) return
    previous = lod
    root.visible = lod >= 0
    if (!root.visible) return
    trim.polygonOffset = lod > 0
    for (const { mesh, counts } of parts) {
      mesh.visible = counts[lod] > 0
      mesh.geometry.setDrawRange(0, counts[lod])
    }
  }
  root.visible = false
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    lamps,
    update,
    setDusk(enabled) {
      glass.emissiveIntensity = enabled ? 0.32 : 0
      bulbs.emissiveIntensity = enabled ? 2.1 : 0
    },
    dispose() {
      disposeGroup(root)
      parts.length = 0
    },
  }
}
