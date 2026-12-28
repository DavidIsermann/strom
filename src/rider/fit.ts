import { smooth } from './geometry'
import type { Vector3 } from 'three'
import type { RiderStyle } from './index'

export const buildScale = { slim: 0.91, regular: 1, strong: 1.105 }

const hip = 1.05
const shoulder = 0.88

/** Same bike fit and bone lengths. Taper back to the existing glove and shoe lasts. */
export function armScale(style: RiderStyle, distance = 0) {
  const scale = buildScale[style.build]
  if (style.athlete !== 'woman') return scale
  return scale * (shoulder + (1 - shoulder) * smooth((distance - 0.455) / 0.1))
}

export function legScale(style: RiderStyle, distance = 0) {
  const scale = buildScale[style.build]
  if (style.athlete !== 'woman') return scale
  const taper = smooth((distance - 0.11) / 0.305)
  const ankle = smooth((distance - 0.68) / 0.16)
  return scale * (hip - 0.13 * taper + 0.08 * ankle)
}

/** The hip starts at the same width as the bib. Ease in at the waist, then
 * open out over the ribs until the shoulder seam meets the sleeve head. */
export function panelWidth(y: number) {
  const waist = smooth((y - 0.078) / 0.125)
  const ribs = smooth((y - 0.204) / 0.17)
  const yoke = smooth((y - 0.4) / 0.1)
  return hip - 0.21 * waist + 0.07 * ribs + (shoulder - 0.91) * yoke
}

export function fittedPanel(point: Vector3, angle: number, y: number, scale: number) {
  const height = smooth((y - 0.083) / 0.094) * (1 - 0.78 * smooth((y - 0.508) / 0.069))
  const front = Math.max(0, Math.sin(angle))
  const drape = smooth((y - 0.277) / 0.101) * smooth((0.505 - y) / 0.127)
  const distance = Math.abs(point.x / scale)
  // One continuous compression panel under the zip with eased side panels.
  const contour = 0.029 + 0.01 * Math.exp(-(((distance - 0.062) / 0.046) ** 2))
  point.x *= panelWidth(y)
  point.z += 0.011 * height * Math.sin(angle)
  point.z -= drape * contour * front ** 1.7 * Math.sqrt(scale)
  point.z -= 0.007 * Math.exp(-(((y - 0.215) / 0.085) ** 2))
}
