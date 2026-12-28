import { Euler, Matrix4, Vector3 } from 'three'
import { createStride, footstep, smooth } from './gait'
import type { Motion } from './motion'
import type { Outfit } from './wardrobe'

export const bone = {
  pelvis: 0,
  spine: 1,
  head: 2,
  glasses: 3,
  cup: 4,
  thigh: 5,
  shin: 6,
  foot: 7,
  arm: 8,
  elbow: 9,
  hand: 10,
} as const
export const sideOffset = 6
export const watch = bone.hand + 1 + sideOffset
export const fingers = watch + 1
export const cap = fingers + 2
export const phone = cap + 1
export const pack = phone + 1
export const hair = pack + 1
export const tail = hair + 1
export const jointCount = tail + 1
export const ankle = 0.078
export const leg = 0.436
export const hipX = 0.091
export const shoulder = 0.188
export const neck = 0.577
export const seat = 0.46
export const soleFront = 0.171
export const soleBack = 0.063

const tau = 2 * Math.PI
const clamp = (x: number) => Math.max(0, Math.min(1, x))
// Limit the hips to the reach of an almost straight leg.
const reachable = 2 * leg * 0.997
// Shares of a turning step. The shoe is clear of the ground before it swings
// sideways and stands over its next footprint before it comes down.
const clear = 0.1
const swung = 0.62
/** All bind coordinates are relative to the hip, with forward along -Z. */
export function createRig() {
  const stride = createStride(ankle, soleBack, soleFront)
  const joints = Array.from({ length: jointCount }, () => new Matrix4())
  const steps = [0, 1].map(() => ({ ...footstep(), turn: 0, across: 0 }))
  const pivot = new Vector3()
  const euler = new Euler(0, 0, 0, 'YXZ')
  const delta = new Vector3()
  const scale = new Vector3()

  // Rotate around the pivot in bind space, then link it to the animated parent.
  function orient(
    id: number,
    pitch: number,
    yaw: number,
    roll: number,
    x: number,
    y: number,
    z: number,
  ) {
    const limb = id >= bone.thigh ? (id - bone.thigh) % sideOffset : -1
    const order = limb === 0 || limb === 1 ? 'ZXY' : 'YXZ'
    const m = joints[id].makeRotationFromEuler(euler.set(pitch, yaw, roll, order))
    delta.set(x, y, z).applyMatrix4(m)
    m.setPosition(delta.subVectors(pivot, delta))
    return m
  }

  return function pose(
    outfit: Outfit,
    state: Motion,
    time: number,
    groundPlane?: { across: number; forward: number },
  ) {
    const { phase, sitting, running, lean, height } = outfit
    const weight = smooth(state.speedFraction)
    const cycle = stride.clock(outfit, state)
    const beat = cycle * tau
    const idle = Math.sin(time * 1.47 + tau * phase)
    const breath = Math.sin(time * (2.09 + 0.33 * phase) + 2 * tau * phase)
    const sway = Math.sin(beat - 0.41) * weight
    const rest = 1 - weight
    const personality = outfit.manner
    const pause = Math.sin(time * (0.62 + phase * 0.17) + phase * tau)
    const reading = !groundPlane && outfit.phone
    const attention = reading ? 0.76 + 0.24 * pause : 0
    const talk = smooth((pause + 0.39) * 1.25)
    const gesture = !running && !groundPlane && personality > 0.39 ? talk * (0.95 - 0.53 * weight) : 0
    const { tempo, support } = stride.style
    let hips = sitting
      ? seat / height + 0.102
      : rest * (0.943 - 0.041 * lean ** 2 + idle * 0.001) +
        weight *
          (running
            ? 0.916 + (0.024 + 0.006 * personality) * Math.cos(2 * beat - tau * (0.42 + support))
            : 0.934 + 0.017 * Math.cos(2 * beat - 3.47))
    const shift = sitting ? 0 : rest * (0.07 * lean + 0.008 * idle) - 0.023 * sway
    const twist = 0.12 * Math.cos(beat - 0.24) * weight
    // The unloaded side of the pelvis drops shortly after the other foot lands.
    const list = -(running ? 0.08 : 0.062) * Math.sin(beat + 0.63) * weight
    const tilt = -(running ? 0.09 + 0.03 * tempo : 0.03) * weight
    pivot.set(shift, 0, 0)
    const pelvis = orient(bone.pelvis, tilt, -twist, list, 0, 0, 0)
    let grade = 0
    for (let side = 0; side < 2; side++) {
      const sign = 2 * side - 1
      const foot = steps[side]
      const base = hipX * sign
      const stance = sitting ? 0.48 + sign * lean * 0.23 : sign * lean * (state.trip ? 0.087 : 0.235)
      stride.step(foot, (cycle + side / 2) % 1, outfit, weight, stance, base)
      foot.turn = foot.yaw
      foot.across = 0
      let forward = foot.grade
      if (state.turn !== 0) {
        // Four alternating steps over a half-turn. Counter-rotate the planted
        // foot about the root so its world position and yaw remain constant.
        const arc = Math.abs(state.turn) * 2
        const part = arc - Math.floor(arc)
        const lead = Math.sign(state.turn) === sign ? 1 : 0
        const lift = clamp(part * 2 - lead)
        foot.turn =
          (Math.sign(state.turn) * (smooth((lift - clear) / (swung - clear)) - part) * Math.PI) / 2
        const cos = Math.cos(foot.turn)
        const sin = Math.sin(foot.turn)
        const x = foot.x * cos - (foot.d * sin * height) / outfit.width
        foot.d = foot.d * cos + (foot.x * sin * outfit.width) / height
        foot.x = x
        foot.y += 0.036 * (smooth(lift / 0.4) - smooth((lift - swung) / (1 - swung)))
        // The hill keeps its direction while the body turns on it.
        const turned = Math.PI * state.turn
        forward = state.slope * Math.cos(turned)
        foot.across = (state.slope * Math.sin(turned) * outfit.width) / height
        foot.rise = foot.x * foot.across + foot.d * forward
      }
      if (groundPlane) {
        // A caller's plane adds camber to the known heights along the route.
        const extra = groundPlane.forward - (state.trip ? state.slope : foot.grade)
        if (state.trip && state.turn === 0) {
          forward = foot.grade + extra
          foot.rise += foot.d * extra + foot.x * groundPlane.across
        } else {
          forward = groundPlane.forward
          foot.rise = foot.x * groundPlane.across + foot.d * forward
        }
        foot.across = groundPlane.across
      }
      foot.grade = forward
      grade += forward / 2
      if (sitting) continue
      pivot.set(base, 0, 0).applyMatrix4(pelvis)
      const ahead = foot.d + pivot.z,
        aside = foot.x - pivot.x
      const over =
        hips +
        pivot.y -
        foot.y -
        foot.rise -
        Math.sqrt(Math.max(0, reachable ** 2 - ahead * ahead - aside * aside))
      // Give way early for a foot still in the air, then settle onto it. A
      // runner's hips yield sooner, before the pushing leg locks at the knee.
      const ease = 0.012 + (running ? 0.02 * weight + 0.06 * foot.air : 0.03 * foot.air)
      if (over > ease) hips -= over
      else if (over > -ease) hips -= (over + ease) ** 2 / (4 * ease)
    }
    pelvis.elements[13] += hips
    pivot.set(shift, hips, 0)
    const pitch =
      (sitting
        ? -0.094 + lean * 0.3
        : -0.012 -
          weight *
            (running
              ? 0.08 + 0.05 * tempo + 0.02 * Math.cos(2 * beat - tau * support)
              : 0.02 + 0.026 * tempo) -
          0.4 * weight * Math.max(-0.15, Math.min(0.2, grade))) +
      0.012 * breath -
      0.049 * attention -
      (outfit.pack && !groundPlane ? 0.055 : 0)
    const yaw =
      (running ? 0.173 : 0.106) * weight * Math.cos(beat - 0.51) +
      0.026 * idle +
      (lean * 0.29 + 0.057 * pause) * rest
    const spine = orient(bone.spine, pitch, yaw, 0.032 * sway - shift * 0.56, 0, 0, 0)
    pivot.set(0, neck + 0.016, -0.048).applyMatrix4(spine)
    const look = reading
      ? -0.13 + 0.07 * idle
      : pause * (running ? 0.084 : sitting ? 0.31 : 0.24) +
        (personality - 0.5) * 0.41 * rest +
        0.24 * Math.sin(Math.PI * state.turn)
    orient(
      bone.head,
      -0.039 +
        breath * 0.019 +
        lean * 0.106 -
        0.48 * attention +
        0.037 * gesture * Math.sin(time * 4.77) -
        0.036 * weight,
      look + yaw * 0.42,
      lean * 0.076 - 0.02 * sway,
      0,
      neck,
      -0.033,
    )
    if (outfit.glasses) joints[bone.glasses].copy(joints[bone.head])
    else joints[bone.glasses].elements.fill(0)
    const head = joints[bone.head]
    if (outfit.visor && !groundPlane) {
      joints[cap].copy(head)
      // Tuck the crown underneath the visor, leaving the fringe visible.
      joints[hair].makeScale(0.916, 0.84, 0.9).setPosition(0, 0.106, 0.003).premultiply(head)
    } else {
      joints[cap].elements.fill(0)
      joints[hair].copy(head)
    }
    if (outfit.style === 3 || outfit.style === 1) {
      const bun = outfit.style === 1
      pivot.set(0, bun ? 0.72 : 0.655, bun ? 0.09 : 0.087)
      const bounce = -0.08 + weight * (running ? -0.15 : -0.06) * (1 + Math.sin(beat * 2 - 0.8))
      const tie = orient(tail, bun ? 0 : bounce, 0, bun ? 0 : 0.107 * sway, 0, 0, 0)
      if (bun) tie.scale(scale.set(1, 0.37, 0.9))
      tie.premultiply(head)
    } else joints[tail].elements.fill(0)
    if (!outfit.cup) joints[bone.cup].elements.fill(0)
    if (!reading) joints[phone].elements.fill(0)
    if (outfit.pack && !groundPlane) joints[pack].copy(spine)
    else joints[pack].elements.fill(0)

    for (let side = 0; side < 2; side++) {
      const sign = 2 * side - 1
      const offset = side * sideOffset
      const p = (cycle + side / 2) % 1
      const swing = Math.cos(p * tau - 0.27 - personality * 0.2) * weight
      const follow = Math.sin(p * tau - 0.38) * weight
      const base = hipX * sign
      const foot = steps[side]
      const { x: footX, turn: turnAngle, rise } = foot
      pivot.set(base, 0, 0).applyMatrix4(pelvis)
      const reach = foot.d + pivot.z
      const down = pivot.y - foot.y - rise
      const lateral = footX - pivot.x
      const angle = Math.atan2(reach, Math.hypot(down, lateral))
      const bend = Math.acos(clamp(Math.hypot(reach, down, lateral) / (2 * leg)))
      const spread = Math.atan2(lateral, down)
      const thigh = orient(bone.thigh + offset, angle + bend, 0, spread, base, 0, 0)
      pivot.set(base, -leg, 0).applyMatrix4(thigh)
      const shin = orient(bone.shin + offset, angle - bend, 0, spread, base, -leg, 0)
      pivot.set(base, -2 * leg, 0).applyMatrix4(shin)
      const shoe = orient(bone.foot + offset, foot.pitch, -sign * 0.08, 0, base, -2 * leg, 0)
      if (turnAngle !== 0) {
        // Turn in metres before the actor's independent X/Z scales. Restore
        // the ankle translation after counter-rotating the three basis vectors.
        const m = shoe.elements,
          c = Math.cos(turnAngle),
          s = Math.sin(turnAngle)
        for (let k = 0; k < 12; k += 4) {
          const x = m[k],
            z = m[k + 2]
          m[k] = c * x + (s * z * height) / outfit.width
          m[k + 2] = c * z - (s * x * outfit.width) / height
        }
        delta.set(base, -2 * leg, 0).applyMatrix4(shoe)
        shoe.setPosition(m[12] + pivot.x - delta.x, m[13], m[14] + pivot.z - delta.z)
      }
      if (foot.across !== 0 || foot.grade !== 0) {
        // Incline the sole about the ankle, preserving heel/toe roll during a turn.
        const m = shoe.elements
        for (let k = 0; k < 16; k += 4) m[k + 1] += foot.across * m[k] - foot.grade * m[k + 2]
        m[13] -= foot.across * footX + foot.grade * foot.d
      }

      const x = shoulder * sign
      const cup = outfit.cup && side === 1
      const readingHand = reading && side === 1
      const holding = cup || readingHand
      const conversational =
        !holding && side === (lean > 0 || outfit.cup || reading ? 0 : 1) ? gesture : 0
      // Shoulder leads, forearm and wrist follow with separate phase delays.
      // Ease into a gesture without freezing the rest of the arm swing.
      const relaxed = -0.115 + pitch + sign * lean * 0.17 * rest + 0.033 * idle
      const upper = readingHand
        ? 0.31 + 0.09 * pause
        : cup
          ? 0.085 + 0.064 * idle
          : sitting
            ? 0.295 + 0.12 * lean * sign + idle * 0.033
            : relaxed -
              swing * (running ? 0.46 + 0.16 * tempo : (0.285 + personality * 0.079) * tempo) +
              0.059 * follow +
              conversational * 0.22
      const elbow = readingHand
        ? 2.21 + 0.17 * pause
        : cup
          ? 1.82 + 0.16 * idle + 0.12 * talk
          : sitting
            ? 1.13 + 0.08 * breath + 0.77 * conversational
            : upper +
              0.245 +
              0.18 * personality +
              weight * (running ? 1.05 + 0.16 * tempo : 0.14) -
              swing * (running ? 0.18 : 0.085) -
              follow * (running ? 0.12 : 0.086) +
              conversational * (0.92 + 0.18 * breath)
      const cross =
        sign *
        (readingHand
          ? 0.47
          : cup
            ? 0.32
            : sitting
              ? 0.4 + 0.13 * lean
              : 0.09 + weight * 0.09 - swing * (running ? 0.23 : 0.067) + 0.14 * conversational)
      pivot.set(x, 0.47, 0).applyMatrix4(spine)
      const abduction =
        0.125 +
        0.019 * idle +
        0.048 * personality +
        0.083 * conversational +
        (running ? 0.07 * (1.2 - tempo) * weight : 0)
      const arm = orient(bone.arm + offset, upper, yaw, sign * abduction, x, 0.47, 0)
      pivot.set(x, 0.17, 0).applyMatrix4(arm)
      const forearm = orient(
        bone.elbow + offset,
        elbow,
        cross,
        -sign * (sitting ? 0.065 : 0.022),
        x,
        0.17,
        0,
      )
      if (side === 0) {
        if (running || outfit.style === 2) joints[watch].copy(forearm)
        else joints[watch].elements.fill(0)
      }
      pivot.set(x, -0.081, 0).applyMatrix4(forearm)
      const wrist = readingHand
        ? 1.77 + 0.09 * pause
        : cup
          ? 1.56 + 0.05 * idle
          : elbow - (sitting ? -0.07 : 0.096) - follow * 0.086 + 0.077 * conversational * idle
      const hand = orient(
        bone.hand + offset,
        wrist,
        cross,
        -sign * (0.069 + 0.085 * conversational),
        x,
        -0.081,
        0,
      )
      // Flex from the knuckles in the local hand frame.
      pivot.set(x, -0.164, 0)
      const curl = holding ? 1.04 : 0.35 + (running ? 0.8 : 0.12) * weight - conversational * 0.23
      orient(fingers + side, 0, 0, -sign * curl, x, -0.164, 0).premultiply(hand)
      if (readingHand) {
        pivot.set(x - 0.034, -0.149, -0.029).applyMatrix4(hand)
        orient(phone, -0.49 + 0.071 * pause, -0.22, -0.09, 0, 0, 0)
      }
      if (cup) {
        pivot.set(x - 0.048, -0.16, -0.006).applyMatrix4(hand)
        orient(bone.cup, 0, 0, 0, 0, 0, 0)
      }
    }
    return joints
  }
}
