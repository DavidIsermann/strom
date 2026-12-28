import type { Builder } from '../kaiserswerth/fabric'
import type { Ground } from '../deichweg/profile'

// Land NRW, LoD2. One anchor per existing Nordstadt part, then the two
// outer wall corners, in the order seen from outside. Units are course
// metres, snapped to the 2 cm city mesh. No outlines or roofs generated.
type Front = [cx: number, cz: number, x: number, z: number, endX: number, endZ: number]
export const fronts = {
  stable: [-4049, -6787, -4057.18, -6787.42, -4045.36, -6779.4],
  stableEnd: [-4049, -6787, -4045.36, -6779.4, -4040.34, -6787.18],
  south: [-4044, -6806, -4051.98, -6807.2, -4040.18, -6798.8],
  gable: [-4039, -6823, -4050.22, -6819.24, -4039.02, -6811.24],
  orchard: [-4039, -6823, -4039.02, -6811.24, -4027.62, -6827.2],
  garden: [-4016, -6862, -4015.72, -6853.7, -4008.36, -6865.32],
  return: [-4006, -6880, -4013.38, -6877.26, -3999.68, -6874.36],
  high: [-4002, -6900, -3997.26, -6891.34, -3992.58, -6899.78],
  house: [-3995, -6931, -3993.2, -6922.22, -3986.22, -6932.34],
  terrace: [-3984, -6978, -3988.18, -6969.52, -3979.28, -6985.62],
  paddock: [-3980, -6996, -3988.4, -6994.42, -3976.18, -6987.72],
  barnEnd: [-3961, -7017, -3966.76, -7013.86, -3962.36, -7010.12],
  barn: [-3961, -7017, -3962.36, -7010.12, -3954.32, -7019.78],
  west: [-3836, -7216, -3839.92, -7213.42, -3837.44, -7211.38],
  eaves: [-3830, -7212, -3837.44, -7211.38, -3829.06, -7204.4],
  hilgers: [-3830, -7212, -3829.06, -7204.4, -3822.72, -7211.9],
  bakehouse: [-3818, -7221, -3823.46, -7221.42, -3816.36, -7216.04],
  north: [-3782, -7254, -3787.48, -7250.76, -3782.12, -7247.74],
  shed: [-3533, -7683, -3539.24, -7684.26, -3529.56, -7679.12],
  ferry: [-3525, -7719, -3522.82, -7711.72, -3517.36, -7721.8],
  ferrySide: [-3525, -7719, -3532, -7716.74, -3522.82, -7711.72],
} satisfies Record<string, Front>

export function facing(
  m: Builder,
  ground: Ground,
  key: keyof typeof fronts,
  draw: (length: number) => void,
) {
  const [cx, cz, x, z, u, v] = fronts[key]
  m.at(x, ground(cx, cz), z, Math.atan2(v - z, u - x), () => draw(Math.hypot(u - x, v - z)))
}
