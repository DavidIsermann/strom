import { ease, lean } from '../src/ui/lanes'

/** One screen per change, with a little room either side to see the whole picture.
 * No tween or timer here. A given scroll offset always produces the same split. */
export function split(
  position: number,
  width: number,
  height: number,
  anchor: number,
  reduced: boolean,
) {
  const index = Math.floor(position)
  const t = reduced ? Math.round(position - index) : ease((position - index - 0.17) / 0.66)
  const stripe = Math.min(width, height) * 0.017
  const slant = height * lean
  const top = width + slant + 2 * stripe - (width + slant + 4 * stripe) * t
  const bottom = top - slant
  const light = ease((width * anchor - (top + bottom) / 2) / (0.32 * height) + 0.5)
  return { index, t, stripe, top, bottom, light, current: index + Number(t >= 0.5) }
}
