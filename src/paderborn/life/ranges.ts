/** Visibility in metres from the bike. A later level for stronger machines may raise them. */
export const ranges = {
  /** Fittings, middle detail, outline. Measured to the edge of each section. */
  street: [26, 70, 260],
  lamps: [40, 110, 340],
  /** Paving and planting in front of the houses. */
  yards: 130,
  streetShadow: 24,
  lampShadow: 45,
  /** Full bodywork, simple bodywork, contact shadow. */
  cars: [24, 150, 60],
  dogs: 84,
  dogShadow: 30,
  signs: 220,
  shelterGlass: 150,
} as const

/** Length of the merged sections along the loop. */
export const SECTION = 240
