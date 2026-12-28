import { reserve } from './schildhorn'
import { arms, places, stairs } from './sites'
import type { Point } from './types'

export const exclusions: { x: number; z: number; radius: number }[] = []

// Grunewald adds its own clearance for roots and low branches. Keep these
// circles close to the paths so trunks still frame the entrance to a ride.
function corridor(axis: Point[], width: number) {
  const radius = Math.max(0.45, width * 0.5)
  for (let i = 1; i < axis.length; i++) {
    const [x, z] = axis[i - 1]
    const dx = axis[i][0] - x,
      dz = axis[i][1] - z
    const n = Math.ceil(Math.hypot(dx, dz) / (3 + radius * 0.8))
    for (let j = 0; j < n; j++) exclusions.push({ x: x + (dx * j) / n, z: z + (dz * j) / n, radius })
  }
}
for (const [, , , width, , ...axis] of arms) corridor(axis, width)
for (const flight of stairs) corridor(flight, 1.9)
const sizes: Record<string, number> = {
  timber: 2.7,
  trunk: 2.1,
  bench: 1.3,
  seat: 1.3,
  map: 1.2,
  havelMap: 1.2,
}
for (const [, kind, , x, z, , span] of places) {
  const radius = sizes[kind] ?? Math.max(0.53, span * 0.5)
  exclusions.push({ x, z, radius })
}
reserve((x, z, radius) => exclusions.push({ x, z, radius }))
