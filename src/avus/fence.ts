import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
} from 'three'
import type { Circuit } from '../world/course'
import { clamp, offset } from '../world/path'
import type { Ground } from './alignment'
import type { Builder } from '../riverlife/geometry'

// A fine, green chain-link fence near the Königsweg. Integrating wire
// coverage into the mip levels prevents a moving moiré pattern.
function weave() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = i % size,
      y = Math.floor(i / size)
    const p = (x + y) % size,
      q = (x - y + size) % size
    const width = Math.min(p, size - p, q, size - q)
    pixels[4 * i] = pixels[4 * i + 1] = pixels[4 * i + 2] = 255
    pixels[4 * i + 3] = Math.round(211 * clamp(2.2 - width, 0, 1))
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

export function fence(course: Circuit, ground: Ground) {
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const start = 401,
    step = 3,
    panels = 653
  for (let i = 0; i <= panels; i++) {
    const s = start + i * step
    const f = course.at(s, 14)
    const p = offset(f, -9.6)
    p.y = ground(p.x, p.z)
    pos.push(p.x, p.y - 0.075, p.z, p.x, p.y + 1.54, p.z)
    uv.push(i * 25, 0, i * 25, 13)
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeBoundingSphere()
  const mesh = new Mesh(
    geo,
    new MeshBasicMaterial({
      map: weave(),
      color: 0x263e30,
      side: DoubleSide,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      forceSinglePass: true,
    }),
  )
  mesh.name = 'Königsweg · Maschendraht'
  mesh.matrixAutoUpdate = false
  function select(u: number) {
    const from = clamp(Math.floor((u - 160) / step), 0, panels)
    const to = clamp(Math.ceil((u + 160) / step), 0, panels)
    geo.setDrawRange(from * 6, (to - from) * 6)
    mesh.visible = to > from
  }
  // Folded posts and wire at the top use the neighbouring steel batch.
  function posts(b: Builder, from: number, to: number) {
    const first = Math.max(0, Math.ceil((from + 393 - start) / step))
    const last = Math.min(panels + 1, Math.ceil((to + 393 - start) / step))
    for (let i = first; i < last; i++) {
      const n = i * 6
      const x = pos[n],
        y = pos[n + 1],
        z = pos[n + 2]
      b.quad(
        [x - 0.04, y - 0.1, z],
        [x + 0.04, y - 0.1, z],
        [x + 0.04, y + 1.71, z],
        [x - 0.04, y + 1.71, z],
        0x384638,
      )
      b.quad(
        [x, y - 0.1, z - 0.04],
        [x, y - 0.1, z + 0.04],
        [x, y + 1.71, z + 0.04],
        [x, y + 1.71, z - 0.04],
        0x526155,
      )
      if (i === panels) continue
      const a = pos[n + 6],
        c = pos[n + 7],
        d = pos[n + 8]
      b.quad([x, y + 1.59, z], [a, c + 1.59, d], [a, c + 1.614, d], [x, y + 1.614, z], 0x485449)
      if (i % 18 === 0) b.beam([x, y + 1.5, z], [a, c - 0.06, d], 0.037, 0x35473c)
    }
  }
  return { mesh, select, posts }
}
