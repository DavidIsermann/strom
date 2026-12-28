import { Color } from 'three'
import { callSign, raceNumber } from './club'
import type { RiderStyle } from './index'
import { insignia, word, wordWidth } from './lettering'
import { Print, blend, curve } from './print'

const graphite = 0x070e18
const flax = 0xfffcf3

function dye(value: unknown, fallback: number) {
  return typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)
    ? new Color(value).getHex()
    : fallback
}

function luminance(rgb: number) {
  const { r, g, b } = new Color(rgb)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function clubPalette(style: RiderStyle) {
  const base = dye(style.clubColor ?? style.jersey, 0x123d54)
  const ground = luminance(base)
  const light = ground >= 0.18
  const trim = dye(style.trimColor, light ? 0x123441 : 0x9debd9)
  const ink = light ? graphite : flax
  // Keep the actual dyes at the collar and cuffs. In the midtones ease the
  // backing towards the opposite pole, without a rectangular number patch.
  const tone = light ? flax : graphite
  const lift = Math.max(0, 0.16 - Math.abs(ground - 0.18) * 1.6)
  const field = blend(base, tone, lift)
  const hem = blend(base, graphite, 0.44)
  const accent = luminance(trim)
  const contrast = (Math.max(ground, accent) + 0.05) / (Math.min(ground, accent) + 0.05)
  const line = contrast < 2.5 ? blend(trim, ink, 0.68) : trim
  const sign = callSign(style.callsign)
  const number = raceNumber(style.raceNumber)
  const key = ['club', base, trim, sign, number].join('/')
  return {
    neck: base,
    trim,
    hem,
    label: graphite,
    ink: flax,
    club: { base, trim, hem, line, field, ink, sign, number, key },
  }
}
type Club = ReturnType<typeof clubPalette>['club']

// The lower arcs open into a fan across the pocket bags, then close up at
// the side seams. The front and back meet with horizontal tangents.
function bends(p: Print, c: Club, back: boolean) {
  const side = back ? 1 : -1
  const bank = (t: number) => {
    const start = 338 - 176 * t
    const end = 249 - 108 * t
    const middle = (back ? 232 : 317) - (back ? 97 : 164) * t
    const slope = 13 - (back ? 43 : 86) * t
    const arc = curve(
      -168 * side,
      start,
      -126 * side,
      start,
      -114 * side,
      middle + slope,
      -28 * side,
      middle,
      57 * side,
      middle - slope,
      105 * side,
      end,
      168 * side,
      end,
    )
    // The projected side seam moves a few millimetres with the folds. Keep
    // a short, level allowance on both sides of the actual cut.
    return [-220 * side, start, -176 * side, start, ...arc, 176 * side, end, 220 * side, end]
  }
  const shade = blend(c.hem, graphite, 0.24)
  p.fill(shade, [...bank(0), 220 * side, 80, -220 * side, 80])
  for (let i = 0; i <= 16; i++) {
    const t = i / 16
    p.stroke(bank(t), 1.2 + 1.9 * (1 - t), blend(c.line, shade, 0.12 + t * 0.72))
  }
  p.stroke(bank(0), 16, c.trim)
  p.stroke(bank(-0.15), 2.5, c.line)
  p.stroke(bank(-0.23), 1.25, blend(c.line, c.field, 0.5))
}

// Fit by the actual advance of the outlines. Initials keep their proportions
// and very long names become a little narrower before losing cap height.
function backPrint(p: Print, { sign, number, ink, line }: Club) {
  // Keep the outside letters inside the armholes and clear of the braid.
  const span = 174
  if (sign) {
    const track = sign.length <= 4 ? 1.9 : 1.15
    const units = wordWidth(sign, track)
    const height = Math.min(number ? 36 : 53, span / (units * 0.056))
    const width = Math.min(span, height * 0.083 * units)
    word(p, sign, 0, number ? 445 : 408, width, height, ink, track, 0.06)
  }
  if (number) {
    const units = wordWidth(number, 1)
    const height = Math.min(sign ? 91 : 104, span / (units * 0.054))
    word(p, number, 0, sign ? 364 : 393, Math.min(span, units * height * 0.073), height, ink, 1, 0.09)
  } else if (sign) {
    insignia(p, 0, 344, 54, line)
  } else {
    insignia(p, 0, 434, 112, line)
    word(p, 'STROM', 0, 359, 176, 34, ink, 1.4, 0.09)
  }
}

function torso(p: Print, c: Club, back: boolean) {
  p.panel = back ? 'back' : 'front'
  p.gradient([78, c.hem], [268, c.base], [314, c.field], [483, c.field], [561, c.base], [584, c.hem])
  bends(p, c, back)
  // Narrow woven stripes fanning out from the nape into the sleeve heads.
  for (let i = 0; i < 15; i++) {
    const y = 495 + i * 5.1
    const dy = 58 - i * 3
    p.stroke(
      curve(-202, y - dy, -113, y - dy, -83, y, 0, y, 83, y, 113, y - dy, 202, y - dy),
      1.1 + i * 0.095,
      blend(c.base, c.line, 0.07 + 0.019 * i),
    )
  }
  if (back) {
    backPrint(p, c)
    p.rect(-24, 135, 48, 19, graphite)
    p.rect(-24, 135, 3, 19, c.line)
    word(p, 'STROM', 1, 144.5, 34, 7, flax, 0.9)
  } else {
    insignia(p, 73, 435, 51, c.ink)
    word(p, 'STROM', -74, 436, 76, 15, c.ink, 1.3, 0.09)
    // Two rows of fine thread secure the concealed zip.
    const thread = blend(c.field, c.ink, 0.24)
    for (let y = 114; y < 576; y += 3.9) {
      p.rect(-7.3, y, 0.8, 2.6, thread)
      p.rect(6.5, y, 0.8, 2.6, thread)
    }
  }
  p.band(60, 50, c.hem)
  p.band(108, 1.8, blend(c.hem, graphite, 0.44))
  p.band(111, 1, blend(c.hem, flax, 0.36))
  p.band(578, 40, c.base)
  p.band(579, 1.8, blend(c.hem, graphite, 0.36))
  p.band(598, 5, c.trim)
  p.band(602, 1.5, c.line)
  p.weave(true)
}

function sleeve(p: Print, c: Club, left: boolean) {
  p.panel = left ? 'left' : 'right'
  const s = left ? 1 : -1
  p.gradient([0, c.hem], [103, c.field], [223, c.base], [268, c.hem])
  for (let i = 0; i < 17; i++) {
    const y = 99 + i * 6.7
    p.stroke(
      curve(-149 * s, y, -53 * s, y - 84 + i * 7, 45 * s, y + 83 - i * 5, 149 * s, y),
      1.3 + i * 0.08,
      blend(c.line, c.field, 0.21 + 0.043 * i),
    )
  }
  p.band(0, 33, c.hem)
  p.band(33, 2, c.line)
  p.band(39, left ? 43 : 8, c.trim)
  if (left) {
    word(p, 'STROM', 34, 60, 67, 13, luminance(c.trim) > 0.18 ? graphite : flax, 1.15, 0.09)
  } else {
    insignia(p, -34, 73, 44, c.ink)
  }
  p.weave()
}

export function clubPrint(club: Club) {
  const sheet = new Print(4)
  for (const first of [true, false]) {
    torso(sheet, club, first)
    sleeve(sheet, club, first)
  }
  return sheet.texture()
}
