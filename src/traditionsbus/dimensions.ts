/** Metres in the local frame: +X to the driver's right, +Y up, forwards -Z.
 * The origin lies on the road midway between the axles. */
export const bus = {
  /** Documented for the BVG type DE. */
  length: 11.165,
  width: 2.5,
  height: 4.04,
  /** Estimated from the perspective of three period photographs. */
  wheelbase: 5.8,
  frontOverhang: 2.6,
  rearOverhang: 2.765,
  tyreRadius: 0.522,
  /** Distance between the outer tyres of an axle, centre to centre. */
  frontTrack: 2.0,
  rearTrack: 2.1,
  /** Outermost point of either mirror, measured from the centre line. */
  mirrorReach: 1.455,
  /** Clear opening of the folding front door on the right-hand side. */
  frontDoor: { x: 1.226, z: -4.45, width: 1.24, bottom: 0.42, top: 2.2 },
  middleDoor: { x: 1.226, z: 1.03, width: 1.24, bottom: 0.42, top: 2.2 },
} as const

export const nose = -bus.wheelbase / 2 - bus.frontOverhang
export const tail = bus.wheelbase / 2 + bus.rearOverhang
export const axles = [-bus.wheelbase / 2, bus.wheelbase / 2] as const
