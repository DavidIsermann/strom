import { Path, offset } from '../world/path'
import { Frame, type Ground, type Pair } from './batch'

// Rounded and thinned OSM street centrelines. The right of each line is
// the park / dyke, the left is the building side. See README for the ODbL.
export class Street extends Path {
  constructor(
    points: Pair[],
    readonly half: number,
    readonly walk: number,
    readonly kerb: number,
  ) {
    super(
      points.map(([x, z]) => ({ x, z, y: 0 })),
      false,
    )
  }

  frame(s: number, d: number, ground: Ground, up = 0) {
    const p = this.at(s, 5)
    const base = offset(p, d)
    base.y = ground(base.x, base.z) + up
    return new Frame(base, p.dx, p.dz)
  }
}

export const avenue = new Street(
  [
    [-566.9, -2091.4],
    [-535.6, -2061.4],
    [-526.6, -2053.5],
    [-493.9, -2027.2],
    [-471, -2008.4],
    [-443.1, -1984.6],
    [-428, -1971.4],
    [-405.9, -1951.7],
    [-364.9, -1913.8],
    [-324.7, -1874.4],
    [-251.8, -1795.9],
    [-221.8, -1760.7],
    [-149.5, -1667],
    [-107.5, -1606.5],
  ],
  6.15,
  9.25,
  12.55,
)
export const junction = avenue.project({ x: -405.9, z: -1951.7 }).distance
export const approach = avenue.project({ x: -535.6, z: -2061.4 }).distance
export const bend = new Street(
  [
    [-550.2, -415.7],
    [-553, -428.3],
    [-554.5, -434.2],
    [-571.9, -500.2],
    [-582, -529.5],
    [-593.8, -559.6],
    [-613.2, -605.8],
    [-628.1, -637.8],
    [-646.8, -675.3],
    [-655.8, -695.1],
    [-692.8, -761.6],
  ],
  2.71,
  5.48,
  4.7,
)
export const dyke = new Street(
  [
    [-692.8, -761.6],
    [-731.2, -819.8],
    [-767.1, -865.5],
    [-813.8, -918.2],
    [-870, -980.5],
    [-915.3, -1031.1],
    [-949.3, -1067.4],
    [-1086, -1213.8],
    [-1175.3, -1309],
    [-1219.2, -1361.3],
    [-1224.7, -1368.5],
  ],
  2.71,
  5.48,
  4.7,
)
export const wilhelm = new Street(
  [
    [-693.1, 304.7],
    [-677.8, 293.1],
    [-658.2, 275],
    [-633.2, 246],
    [-617.3, 224.9],
    [-595.6, 192.9],
    [-579.8, 165.7],
    [-566.2, 137.5],
    [-554.3, 107.7],
    [-543.5, 76.9],
    [-535.6, 36.4],
    [-532.2, 13.1],
    [-528.5, -17.9],
    [-531.2, -65.3],
    [-534, -140.8],
  ],
  3.08,
  5.5,
  6.1,
)
export const friedrich = new Street(
  [
    [-535.8, -212.4],
    [-535.8, -267.5],
    [-536.2, -289.1],
    [-534.9, -301.9],
    [-532.5, -311.4],
    [-526.9, -317.3],
    [-535, -328.9],
    [-539.3, -339.6],
    [-548.3, -402.2],
    [-550.2, -415.7],
  ],
  3.08,
  5.5,
  6.1,
)

// For the optional bank-planting filter. This does not change RNG order.
export function occupiesStreet(x: number, z: number) {
  if (x > -500 || x < -1260 || z > 328 || z < -1390) return false
  const p = { x, z }
  const street = z < -761.6 ? dyke : z < -415.7 ? bend : z < -172 ? friedrich : wilhelm
  const { distance, separation } = street.project(p)
  if (separation > 24) return false
  const f = street.at(distance)
  const d = (z - f.z) * f.dx - (x - f.x) * f.dz
  return d < street.kerb + 1 && d > (street === dyke ? -22 : -17)
}
