import { Uint8BufferAttribute, type BufferGeometry } from 'three'
import { white } from '../riverlife/beacons'
import type { Vec } from './geometry'

export type Fixture = {
  x: number
  y: number
  z: number
  tint: Vec
  range: number
  gain: number
  spill: number
}

/** Bake a soft pool onto the existing steel, brick and cargo vertices once.
 * Include lights from adjoining tiles. Upward spill is limited by the shade. */
export function lightTile(
  geometry: BufferGeometry,
  x: number,
  z: number,
  windows: number[],
  fixtures: Fixture[],
) {
  const { min, max } = geometry.boundingBox!
  const nearby = fixtures.filter(
    (p) =>
      p.spill > 0 &&
      p.x >= min.x + x - p.spill &&
      p.x <= max.x + x + p.spill &&
      p.z >= min.z + z - p.spill &&
      p.z <= max.z + z + p.spill,
  )
  const { position: pos, normal } = geometry.attributes
  const light = new Uint8Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + x,
      y = pos.getY(i),
      v = pos.getZ(i) + z
    let amber = 0,
      neutral = 0
    for (const p of nearby) {
      const dx = p.x - u,
        dy = p.y - y,
        dz = p.z - v
      const d2 = dx * dx + dz * dz + dy * dy * (dy < 0 ? 12 : 0.73)
      const w = 1 - d2 / (p.spill * p.spill)
      if (w <= 0) continue
      const facing =
        (dx * normal.getX(i) + dy * normal.getY(i) + dz * normal.getZ(i)) /
        Math.sqrt(1 + dx * dx + dy * dy + dz * dz)
      const power = p.gain * w * w * (0.23 + 0.77 * Math.max(0, facing))
      if (p.tint === white) neutral += power
      else amber += power
    }
    light[i * 3] = windows[i]
    light[i * 3 + 1] = Math.round((255 * amber) / (1.45 + amber))
    light[i * 3 + 2] = Math.round((255 * neutral) / (1.45 + neutral))
  }
  geometry.setAttribute('harbourLight', new Uint8BufferAttribute(light, 3, true))
}
