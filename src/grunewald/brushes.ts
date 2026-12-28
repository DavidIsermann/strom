import { random } from '../trees/forms'
import type { Species } from './plan'

export function canvas(w: number, h: number) {
  const panel = document.createElement('canvas')
  panel.width = w
  panel.height = h
  return panel.getContext('2d')!
}

type Context = CanvasRenderingContext2D

// The bottom half of the strip is reserved for the first 3.4 metres.
// Domain-warped, staggered scales. Two cellular distances give a dark
// fissure with a raised lip, broken by smaller flakes and vertical grain.
export function bark(type: Species, w: number, h: number) {
  const ctx = canvas(w, h)
  const pixels = ctx.createImageData(w, h)
  const rng = random(771)
  const tiles = new Float32Array(65536)
  for (let i = 0; i < tiles.length; i++) tiles[i] = rng()
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const fx = x - i,
      fy = y - j,
      k = j * 256 + i
    return (
      (tiles[k & 65535] * (1 - fx) + tiles[(k + 1) & 65535] * fx) * (1 - fy) +
      (tiles[(k + 256) & 65535] * (1 - fx) + tiles[(k + 257) & 65535] * fx) * fy
    )
  }
  let index = 0
  for (let row = 0; row < h; row++) {
    const t = 1 - row / h
    const salmon = Math.min(1, Math.max(0, (t - 0.44) * 4.7))
    for (let col = 0; col < w; col++) {
      const grit = noise(col * 0.49, row * 0.38) - 0.5
      const curl = noise(col / 23, row / 41) - 0.5
      const u = col + curl * 15 + 5 * noise(col / 7, row / 13) + grit * 3.1
      const v = row + 22 * noise(col / 31, row / 26) + 6 * noise(col / 4, row / 6) + grit * 6
      const grain = noise(u / 3, v / 20)
      const patch = noise(u / 17, v / 27)
      let r, g, b
      if (type === 'B') {
        const dark = Math.max(0, 0.35 - t) * 2.1
        const stripe = noise(u / 23, v * 0.56)
        const fleck = (stripe < 0.22 ? 87 : 0) + (patch < 0.14 + dark * 0.4 ? 72 : 0)
        const c = 181 + 38 * patch - fleck - 87 * dark + 27 * stripe
        r = c + 5
        g = c
        b = c - 16
      } else {
        const pine = type === 'K'
        const x = u / (pine ? 20 : 11),
          y = v / (pine ? 38 : 63)
        const a = Math.floor(x),
          d = Math.floor(y)
        let first = 10,
          second = 10,
          tone = 0
        for (let j = d - 1; j <= d + 1; j++)
          for (let i = a - 1; i <= a + 1; i++) {
            const key = i + 256 * j
            const dx = i + 0.11 + tiles[key & 65535] * 0.78 - x
            const dy = j + 0.11 + tiles[(key + 13011) & 65535] * 0.78 - y
            const q = dx * dx + dy * dy
            if (q < first) {
              second = first
              first = q
              tone = tiles[(key + 38371) & 65535]
            } else if (q < second) second = q
          }
        const edge = second - first
        const crack = edge < 0.064 ? -44 : edge < 0.132 ? 14 : 0
        const grainCut = (grain < 0.16 ? -28 : 0) + (grain - 0.5) * 31
        const c = 64 + 36 * tone + 32 * patch + crack + grainCut + 12 * curl
        const light = salmon * (0.67 + 0.55 * patch)
        r = c + (pine ? 16 + 65 * light : 9)
        g = c + (pine ? -2 + 38 * light : 2)
        b = c - (pine ? 16 - 22 * light : 10)
      }
      const fleck = grit * 38 + (rng() - 0.5) * 32
      pixels.data[index++] = r + fleck
      pixels.data[index++] = g + fleck
      pixels.data[index++] = b + fleck
      pixels.data[index++] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  if (type === 'B') {
    for (let i = 0; i < 235; i++) {
      const x = rng() * w,
        y = rng() * h
      const size = 2 + rng() ** 4 * 31
      ctx.fillStyle = i % 3 ? '#3e3a32ba' : '#151612d6'
      ctx.beginPath()
      ctx.moveTo(x - size, y)
      ctx.lineTo(x, y - size * 0.17)
      ctx.lineTo(x + size, y + 1)
      ctx.quadraticCurveTo(x, y + size * (i % 9 === 0 ? 1.13 : 0.18), x - size, y)
      ctx.fill()
    }
  }
  return ctx.canvas
}

export function twig(
  ctx: Context,
  x: number,
  y: number,
  u: number,
  v: number,
  width: number,
  ink: string,
) {
  ctx.strokeStyle = ink
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(u, v)
  ctx.stroke()
}

// The panels in geometry.ts crop each brush along straight lines. Dense
// foliage on such a line would show up as a ruled edge in the crown. All
// lines follow from the corners, in pixels of the 512 pixel tile: heights on
// the right and left edge for a side shoot, then the same for the end of a
// twig together with its top. They must match the outlines in geometry.ts.
type Cut = [number, number, number, number]
const cuts = [
  [0, 189, 256, 394, 154],
  [164, 31, 302, 389, 205],
  [72, 72, 256, 292, 225],
  [72, 72, 287, 307, 225],
].map(([right, left, outerRight, outerLeft, top]): Cut[] => [
  [256, 512, 512, right],
  [256, 512, 0, left],
  [0, left, 512, right],
  [256, 512, 512, outerRight],
  [256, 512, 0, outerLeft],
  [top, 0, 512, outerRight],
  [0, outerLeft, top, 0],
  // Lower edges of the close-up blade
  [256, 512, 512, 312],
  [256, 512, 0, 312],
])

// Openings of changing width between the shoots follow those lines. Some
// close up entirely, so that no lane becomes visible in the uncropped brush.
function open(lines: Cut[], x: number, y: number, room: number) {
  return lines.some(([ax, ay, bx, by], i) => {
    const l = Math.hypot(bx - ax, by - ay)
    const along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l
    if (along < 40 || along > l) return false
    const across = ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / l
    const wave = Math.sin(along / 17 + 2.1 * i) + 0.8 * Math.sin(along / 7.3 + i)
    return Math.abs(across - 5 * Math.sin(along / 29 + i)) < room * (0.75 + 0.6 * wave)
  })
}

function needles(ctx: Context, seed: number) {
  const rand = random(seed * 119 + 228)
  const lines = cuts[seed]
  const shades = ['#1b372b', '#2d4432', '#345337', '#46633d', '#536f41', '#687e49', '#778c4e', '#8d9854']
  const curve = (rand() - 0.5) * 53
  // Buds are paired along a woody shoot. The needles fan forward, with
  // the newest tips appreciably lighter than last year's lower needles.
  for (let j = 0; j < 13; j++) {
    const f = j / 13
    const x = 256 + f * curve,
      y = 508 - 361 * f
    const dx = j === 12 ? 2 : (j % 2 ? 1 : -1) * (122 + rand() * 67) * (1 - 0.32 * f)
    const dy = -98 - rand() * 64 + 80 * f - (j < 2 ? 34 : 0)
    const angle = Math.atan2(dy, dx)
    twig(ctx, x, y, x + curve / 13, y - 361 / 13, 6 - 4 * f, '#75533c')
    twig(ctx, x, y, x + dx, y + dy, 3.8 - 2.2 * f, '#543f29')
    // Only the leading bud may reach across a cut.
    const room = j === 12 ? 5 : 8
    for (let k = 1; k <= 10; k++) {
      const s = k / 10
      const u = x + s * dx,
        v = y + s * dy
      const a = angle + (k === 10 ? 0 : (k % 2 ? 1 : -1) * (0.51 + rand() * 0.91))
      const l = 28 + rand() * 34
      const tx = u + l * Math.cos(a),
        ty = v + l * Math.sin(a)
      if (tx < 25 || tx > 487 || ty < 32 || ty > 460) continue
      const tuft: [number, number, number, number, number, string][] = []
      let end = 1
      for (let n = 0; n < 47; n++) {
        const d = rand()
        const ox = tx + (u - tx) * d,
          oy = ty + (v - ty) * d
        const pitch = a + (rand() - 0.5) * 3.12
        const reach = 7 + rand() * 16
        const px = ox + Math.cos(pitch) * reach,
          py = oy + Math.sin(pitch) * reach
        const tier = Math.floor(3.76 * rand() + 1.47 * s + 0.91 * f + 1.6 * (1 - d))
        const width = 1.2 + rand()
        if (open(lines, ox, oy, room) || open(lines, px, py, room)) continue
        tuft.push([ox, oy, px, py, width, shades[tier]])
        end = Math.min(end, d)
      }
      // The wood stops at its last needle.
      if (tuft.length) twig(ctx, u, v, tx + (u - tx) * end, ty + (v - ty) * end, 2.1, '#71543b')
      for (const needle of tuft) twig(ctx, ...needle)
    }
  }
}

function leaves(ctx: Context, birch: boolean) {
  const rand = random(birch ? 4987 : 1245)
  const lines = cuts[birch ? 3 : 2]
  const leaf = new Path2D(
    birch
      ? 'M0 0 L-8 -5 -7 -7 -10 -10 -8 -12 -9 -15 -5 -16 0 -25 4 -17 9 -15 7 -12 10 -9 7 -6 8 -4 Z'
      : 'M0 0 Q-8 -2 -5 -6 C-13 -6 -11 -14 -6 -11 Q-12 -22 -4 -18 Q-1 -31 3 -18 Q11 -24 7 -14 Q14 -10 6 -8 Q11 -4 0 0',
  )
  const shades = birch
    ? ['#385432', '#405d30', '#536e32', '#628037', '#759343', '#88a14a', '#a4b050', '#c1bd56']
    : ['#203b2c', '#2c4a2d', '#3a5732', '#526d34', '#647f38', '#779345', '#8c9e45', '#adad4e']
  const fold = ctx.createLinearGradient(-7, 0, 9, 0)
  fold.addColorStop(0, 'rgba(4,17,4,.02)')
  fold.addColorStop(0.42, 'rgba(4,22,6,.29)')
  fold.addColorStop(0.49, 'rgba(235,249,156,.22)')
  fold.addColorStop(1, 'rgba(235,249,156,0)')
  const vein = new Path2D('M0 2 L0 -22 M0 -5 L-6 -10 M0 -7 L6 -12 M0 -11 L-5 -16')
  let last = 256
  for (let j = 0; j < 13; j++) {
    const f = j / 12,
      side = j % 2 ? -1 : 1
    const x = 256 + 15 * Math.sin(5 * f),
      y = 502 - 365 * f
    twig(ctx, last, y + 365 / 12, x, y, 5.1 - 3.7 * f, '#635035')
    last = x
    const tx = j === 12 ? x + 5 : 256 + side * (137 + rand() * 56) * (1 - f * f * 0.45)
    const ty = j === 12 ? 44 : 310 - 211 * f + rand() * 47
    let px = x,
      py = y
    for (let k = 1; k <= 13; k++) {
      const t = k / 13
      const xx = x + (tx - x) * t,
        yy = y + (ty - y) * t + 18 * Math.sin(t * Math.PI)
      twig(ctx, px, py, xx, yy, 2.5 - 1.6 * t, '#635035')
      px = xx
      py = yy
      const a = Math.atan2(tx - x, y - ty) + (k % 2 ? 1 : -1) * (0.61 + rand() * 0.86)
      const length = 41 + rand() * 46
      const endX = xx + Math.sin(a) * length,
        endY = yy - Math.cos(a) * length
      let u = xx,
        v = yy
      for (let n = 1; n <= 7; n++) {
        const cx = xx + ((endX - xx) * n) / 7,
          cy = yy + ((endY - yy) * n) / 7
        if (Math.abs(cx - 256) > Math.min(217, (495 - cy) * 1.3, 1.82 * cy + 99) || cy < 37) break
        const size = (birch ? 0.88 : 1.04) * (0.71 + rand() * 0.69)
        // Turn a leaf away from an opening before giving it up.
        const turn = 0.65 + rand()
        const angle = [turn, -turn, 0.3 * turn, -0.3 * turn, 2 * turn]
          .map((t) => a + (n % 2 ? t : -t))
          .find((t) =>
            [4, 13, 22].every(
              (r) =>
                !open(
                  lines,
                  cx + Math.sin(t) * r * size,
                  cy - Math.cos(t) * r * size,
                  r === 13 ? 14 : 9,
                ),
            ),
          )
        if (angle === undefined) continue
        twig(ctx, u, v, cx, cy, 1.27, '#877144')
        u = cx
        v = cy
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(angle)
        ctx.scale(size * (0.48 + rand() * 0.76), size)
        const tone = Math.floor(4.5 * rand() + f * 0.9 + t * 1.53 + n * 0.15)
        ctx.fillStyle = shades[tone]
        ctx.fill(leaf)
        ctx.fillStyle = fold
        ctx.fill(leaf)
        ctx.strokeStyle = 'rgba(236,226,137,.37)'
        ctx.lineWidth = 0.48
        ctx.stroke(vein)
        ctx.restore()
      }
    }
  }
}

export function brush(i: number) {
  const ctx = canvas(512, 512)
  ctx.lineCap = 'round'
  if (i < 2) needles(ctx, i)
  else leaves(ctx, i === 3)
  return ctx.canvas
}
