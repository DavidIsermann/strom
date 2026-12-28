// The Strom mark: a river bend made of parallel flow lines that reads as an S.
// All lanes are exact offsets of one centre line, so every gap stays the same width.
const lime = '#c3fc50'
const f = (n) => +n.toFixed(2)

/** Lane `k` units off the centre line. y runs down, the line runs from bottom left to top right. */
export function lane({ x0, x1, x2, x3, base, radius, lean }, k, tail = 0, tip = 0) {
  const mid = base - 2 * radius,
    top = base - 4 * radius
  const slant = (x, y) => [f(x - (y - base) * lean), f(y)]
  const arc = (cx, cy, r, a, b) => {
    // Quarter arcs as cubics, sheared together with the straights.
    const parts = []
    const n = Math.ceil(Math.abs(b - a) / (Math.PI / 4) - 1e-6)
    for (let i = 0; i < n; i++) {
      const s = a + ((b - a) * i) / n,
        e = a + ((b - a) * (i + 1)) / n
      const h = (4 / 3) * Math.tan((e - s) / 4) * r
      const p = [
        [cx + r * Math.cos(s) - h * Math.sin(s), cy + r * Math.sin(s) + h * Math.cos(s)],
        [cx + r * Math.cos(e) + h * Math.sin(e), cy + r * Math.sin(e) - h * Math.cos(e)],
        [cx + r * Math.cos(e), cy + r * Math.sin(e)],
      ]
      parts.push('C' + p.map(([x, y]) => slant(x, y).join(' ')).join(' '))
    }
    return parts.join('')
  }
  const H = Math.PI / 2
  return (
    'M' +
    slant(x0 + tail, base + k).join(' ') +
    'L' +
    slant(x1, base + k).join(' ') +
    arc(x1, base - radius, radius + k, H, -H) +
    'L' +
    slant(x2, mid - k).join(' ') +
    arc(x2, mid - radius, radius - k, H, 3 * H) +
    'L' +
    slant(x3 + tip, top + k).join(' ')
  )
}

export const large = {
  gap: 20,
  width: 13.6,
  radius: 53,
  base: 412,
  x0: 66,
  x1: 300,
  x2: 188,
  x3: 352,
  lean: 0.26,
  tones: ['a', 'b', 'a', 'b', 'a'],
  tail: [84, 46, 64, 22, 0],
  tip: [36, 18, 0, -18, -36],
}
export const small = {
  gap: 37,
  width: 26,
  radius: 70,
  base: 396,
  x0: 70,
  x1: 302,
  x2: 196,
  x3: 372,
  lean: 0.26,
  tones: ['a', 'b', 'a'],
  tail: [56, 26, 0],
  tip: [30, 0, -30],
}
export function lanes(mark) {
  const shape = { ...mark, lean: 0 }
  return mark.tones.map((_, i) =>
    lane(shape, (i - (mark.tones.length - 1) / 2) * mark.gap, mark.tail[i], mark.tip[i]),
  )
}
/** Shearing about the base line cuts the lane ends on the slant and keeps the gaps even. */
export const slant = ({ base, lean }) =>
  `translate(${(base * lean).toFixed(2)} 0) skewX(${((-Math.atan(lean) * 180) / Math.PI).toFixed(3)})`
const gradient = (id, { x0, x3, base, radius }, stops) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x0}" y1="${base}" x2="${x3 + 48}" y2="${base - 4 * radius}">` +
  stops.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('') +
  '</linearGradient>'
export const defs = (mark) =>
  gradient('a', mark, [
    [0, '#17857f'],
    [0.45, '#5fd070'],
    [0.85, lime],
  ]) +
  gradient('b', mark, [
    [0, '#0f5058'],
    [0.5, '#1c9179'],
    [1, '#6fd968'],
  ])
/** Silhouette of the 3D rider in src/rider, seen from the side and traced once. Its
 * canvas is 2400 × 2000 with y up, the tyres touch the ground at y = 63. */
export const riderPath = (outline) =>
  `<path fill="${lime}" transform="translate(300 153) scale(.07343 -.07343) translate(-1160 -63)" d="${outline.trim()}"/>`
export const strokes = (mark) =>
  `<g transform="${slant(mark)}" stroke-width="${mark.width}">` +
  lanes(mark)
    .map((d, i) => `<path stroke="url(#${mark.tones[i]})" d="${d}"/>`)
    .join('') +
  '</g>'
