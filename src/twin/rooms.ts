// The same opening drives the close-up joinery and the distant photograph.
// Intensities are relative to a warmly lit shop, not measured occupancy.
export type Opening = {
  x: number
  y: number
  width: number
  height: number
  level: number
}

export function variation(key: number) {
  const v = Math.sin(key * 12.9898) * 43758.5453
  return v - Math.floor(v)
}

// Occupied runs in the academy, including the chamfer around the corner.
function workshop(river: boolean, along: number, y: number, attic: boolean) {
  if (attic) return river ? along > 27 && along < 31 : along > 8 && along < 11
  if (y < 14) return river ? along > 8 && along < 16 : along > 5 && along < 12
  if (y < 19) return river ? along < 7 || along > 32 : along < 4
  return river ? along > 18 && along < 27 : along > 14
}

// Neighbours in the same suite share a switch. Use the promenade chainage
// across short facets, including both round corners and the Rathaus bays.
export function roomLight(
  x: number,
  z: number,
  along: number,
  y: number,
  room: number,
  shop: boolean,
  attic: boolean,
) {
  const school = z >= 362 && z < 409 && x < 102
  const offices = z >= 409 && z <= 473
  const waterfront = z >= 507 && z < 637
  const chain = z - 0.39 * x
  const floor = Math.round(y * 2)
  const suite = Math.floor(chain / (offices ? 8 : 5.7))
  const key = suite * 17 + floor * 29
  let level: number
  let tone: number
  if (shop) {
    // Dining rooms under the awnings, quieter exhibition bays, then doorways.
    const cafe = waterfront && (z < 555 || z > 622)
    const open = offices ? chain < 400 || (chain > 420 && chain < 438) : cafe || z < 409
    level = (open ? (cafe ? 0.8 : 0.51) : 0.11) * (0.48 + 0.39 * room + 0.13 * variation(suite))
    tone = cafe ? 0.04 : 0.27
  } else if (school) {
    // A brighter run of arched windows on the square, lights around the
    // chamfered corner, one workshop and a quiet slate attic on the river.
    const lit = workshop(z > 374, along, y, attic)
    level = lit ? (attic ? 0.27 : y < 14 ? 0.67 : 0.52) * (0.64 + 0.36 * room) : 0
    tone = y < 14 ? 0.19 : 0.47
  } else {
    const lit = variation(key)
    const threshold = attic ? 0.16 : offices ? 0.18 : 0.32
    level = lit < threshold ? (0.42 + 0.48 * variation(key + 3)) * (0.68 + 0.32 * room) : 0
    if (attic) level *= 0.68
    if (offices) level *= 0.8
    tone = (offices ? 0.43 : 0.03) + 0.47 * variation(key + 2)
  }
  return { level, tone }
}
