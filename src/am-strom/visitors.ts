import { seat as hipOffset } from '../promenade-people/rig'
import type { Block, Frame } from './mesh'

// Furniture faces local +Z, the pedestrians face world -Z at zero yaw.
// Attach the hips to the finished chair, including any raised deck below.
export function sit(f: Frame, surface: number) {
  const [x, y, z] = f.origin
  f.block.people.push({ x, y: y + surface - hipOffset, z, action: 'sit', heading: Math.PI - f.angle })
}

export function stand(f: Frame) {
  const [x, y, z] = f.origin
  f.block.people.push({ x, y, z, action: 'stand', heading: Math.PI - f.angle })
}

// Short, unobstructed sections of the paved footways. Follow their camber
// and curvature on the return trip as well as on the outward journey.
export function stroll(b: Block, from: number, to: number, right: number, lift: number) {
  const count = Math.ceil(Math.abs(to - from) / 1.5)
  const [start, ...path] = Array.from({ length: count + 1 }, (_, i) => {
    const [x, y, z] = b.at(from + ((to - from) * i) / count, right).origin
    return { x, y: y + lift, z }
  })
  b.people.push({
    ...start,
    action: 'walk',
    path,
    heading: Math.atan2(start.x - path[0].x, start.z - path[0].z),
  })
}
