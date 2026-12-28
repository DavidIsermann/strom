import type { Matrix4 } from 'three'
import type { Motion } from '../promenade-people/motion'
import { bone, createRig, sideOffset } from '../promenade-people/rig'
import type { Outfit } from '../promenade-people/wardrobe'
import type { Ground } from '../rheinpark/sites'
import { clamp, mix } from '../world/path'

/** One shared contact plane for the two planted feet and their shadows.
 * Derive camber only near the rider, never from soil under a raised deck. */
export function footing(ground: Ground) {
  const solve = createRig()
  const slope = { across: 0, forward: 0 }
  let dx = 0,
    dz = 0,
    origin = 0

  function place(state: Motion, look: Outfit, joints: Matrix4[], time: number) {
    const { x, y, z, heading } = state
    const c = Math.cos(heading),
      s = Math.sin(heading)
    const soil = ground(x, z)
    const natural = clamp((0.17 - Math.abs(y - soil)) / 0.06, 0, 1)
    // The route keeps its direction while the body turns on it.
    const turned = Math.PI * state.turn
    let across = state.slope * Math.sin(turned),
      forward = state.slope * Math.cos(turned)
    if (natural) {
      // The seat stays on its slats while the shoes reach down to the
      // compacted patch, which Waldsaum raises 25 mm above the terrain.
      const reach = look.sitting ? 0.53 : 0
      const u = x - reach * s,
        v = z - reach * c
      const camber = ground(u + 0.22 * c, v - 0.22 * s) - ground(u - 0.22 * c, v + 0.22 * s)
      across = mix(across, camber / 0.44, natural)
      if (reach) forward = (ground(u, v) + 0.025 - y) / reach
      else if (state.speedFraction < 1) {
        const rise = ground(x - 0.24 * s, z - 0.24 * c) - ground(x + 0.24 * s, z + 0.24 * c)
        forward = mix(forward, rise / 0.48, natural * (1 - state.speedFraction))
      }
    }
    dx = c * across - s * forward
    dz = -s * across - c * forward
    origin = y - x * dx - z * dz
    if (Math.abs(across) + Math.abs(forward) < 0.005) return

    // The shared terrain rig is also used for supporters. Take its leg
    // solution only, preserving the walking rig's hands, gestures and kit.
    slope.across = (across * look.width) / look.height
    slope.forward = forward
    const legs = solve(look, state, time, slope)
    const lift = legs[bone.pelvis].elements[13] - joints[bone.pelvis].elements[13]
    for (const joint of joints) if (joint.elements[15]) joint.elements[13] += lift
    for (let i = bone.thigh; i <= bone.foot; i++) {
      joints[i].copy(legs[i])
      joints[i + sideOffset].copy(legs[i + sideOffset])
    }
  }
  return { place, floor: (x: number, z: number) => origin + x * dx + z * dz }
}
