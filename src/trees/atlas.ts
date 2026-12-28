import { CanvasTexture, SRGBColorSpace, Color, Vector3 } from 'three'
import { canopy, sprayEdge, random, type TreeForm } from './forms'

export const atlasSize = 1536
export type Tile = [x: number, y: number, width: number, height: number]
export const bark: Tile[] = [
  [0, 0, 320, 928],
  [320, 0, 192, 928],
]
export const shoots: Tile[] = [
  [592, 16, 448, 448],
  [1072, 16, 448, 448],
  [592, 496, 448, 448],
]
export const reliefHeight = 160
export const reliefGap = 32
export const silhouettes: Tile[] = [
  [0, 1216, 448, 320],
  [448, 1216, 448, 320],
  [896, 1216, 224, 320],
  [1120, 1216, 416, 320],
]

type Context = CanvasRenderingContext2D
function canvas(width: number, height: number): Context {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  const context = element.getContext('2d')
  if (!context) throw new Error('Vegetation requires Canvas 2D')
  return context
}

// Plane bark sheds irregular plates. Warp several frequencies of noise before
// quantising the colours. A different, vertical grain suits the poplars.
function paintBark(ctx: Context, [x, y, w, h]: Tile, plane: boolean) {
  const rand = random(11932)
  const grid = new Float32Array(65536)
  for (let i = 0; i < grid.length; i++) grid[i] = rand()
  function noise(u: number, v: number) {
    const i = Math.floor(u)
    const j = Math.floor(v)
    const s = u - i
    const t = v - j
    const k = i + j * 256
    return (
      (grid[k & 65535]! * (1 - s) + grid[(k + 1) & 65535]! * s) * (1 - t) +
      (grid[(k + 256) & 65535]! * (1 - s) + grid[(k + 257) & 65535]! * s) * t
    )
  }
  const pixels = ctx.createImageData(w, h)
  const plates = [
    [207, 194, 161],
    [184, 176, 142],
    [159, 155, 127],
    [139, 131, 109],
    [107, 95, 78],
  ] as const
  const data = pixels.data
  for (let j = 0, n = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const grit = noise(i * 0.39, j * 0.29) - 0.5
      const u = i + 10 * noise(i / 17, j / 39) + grit * 3.5
      const grain = noise(u / 4, j / 49)
      const rough = grit * 33 + (rand() - 0.5) * 20
      if (plane) {
        const v = j + 19 * noise(i / 13, j / 18) + grit * 5
        const patches =
          0.56 * noise(u / 15, v / 26) + 0.29 * noise(u / 7, v / 14) + 0.15 * noise(u / 3, v / 6)
        const edge = patches * 7.3 - 1.56 + (j / h) * 0.75
        const band = Math.max(0, Math.min(4, Math.floor(edge)))
        const plate = plates[band]!
        // A darker lip on the flaking edge, with more cracks low on the trunk.
        const lip = edge - band < 0.065 ? -25 : edge - band > 0.95 ? 17 : 0
        const crack = grain < 0.11 + (0.16 * j) / h && patches > 0.53 ? 43 : 0
        const value = rough + lip + (grain - 0.5) * 21 - crack
        data[n++] = plate[0] + value
        data[n++] = plate[1] + value
        data[n++] = plate[2] + value
      } else {
        const value = 77 + 58 * grain + rough + (grain < 0.29 ? -37 : 0)
        data[n++] = value + 5
        data[n++] = value - 2
        data[n++] = value - 12
      }
      data[n++] = 255
    }
  }
  // Blend the vertical seam where the two sides of the wrap meet.
  const inset = Math.round(w * 0.03)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < inset * 2; i++) {
      const t = Math.min(0.5, 1 - i / (inset * 2))
      for (let c = 0; c < 3; c++) {
        const a = 4 * (j * w + i) + c
        const b = 4 * (j * w + w - i - 1) + c
        const delta = t * (data[b]! - data[a]!)
        data[a] = data[a]! + delta
        data[b] = data[b]! - delta
      }
    }
  }
  ctx.putImageData(pixels, x, y)
}

function twig(ctx: Context, x: number, y: number, u: number, v: number, thickness: number) {
  ctx.strokeStyle = thickness < 1 ? '#887353' : '#63553c'
  ctx.lineWidth = thickness
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(u, v)
  ctx.stroke()
}

function paintShoot(ctx: Context, seed: number, broad: boolean) {
  const rand = random(seed)
  const leaf = new Path2D(
    broad
      ? 'M0 0 L-4 -1 -4 -3 -9 -4 -8 -5 -13 -10 -7 -9 -8 -12 -11 -18 -6 -15 -3 -16 -3 -19 -2 -18 0 -25 3 -17 4 -19 4 -15 7 -16 11 -19 8 -12 7 -9 13 -11 10 -7 11 -7 8 -4 5 -4 4 -1 Z'
      : 'M0 0 Q-12 -6 -5 -15 L-6 -15 Q-2 -18 0 -24 Q2 -19 6 -14 L5 -14 Q11 -8 0 0 Z',
  )
  const palette = broad
    ? ['#263d2b', '#334e32', '#435b34', '#536c3b', '#667e44', '#859545', '#a8a54e']
    : ['#20392b', '#2d4b32', '#365c37', '#48683e', '#597a46', '#799148', '#969e56']
  const fold = ctx.createLinearGradient(-11, 0, 10, 0)
  fold.addColorStop(0, 'rgba(0,26,6,0.07)')
  fold.addColorStop(0.47, 'rgba(0,18,4,0.32)')
  fold.addColorStop(0.51, 'rgba(229,234,147,0.21)')
  fold.addColorStop(1, 'rgba(225,250,184,0.01)')
  const veins = new Path2D('M0 3 L0 -22 M0 -3 L-10 -9 M0 -4 L10 -9 M0 -5 L-8 -15 M0 -6 L8 -16')
  ctx.lineCap = 'round'
  // Curve the shoot from its foot into the tip. Lateral branches leave it
  // at different heights and overlap the stem in projection.
  const length = broad ? 1.03 : 1.12
  const spread = 6
  const leafCount = 6
  const curl = (rand() - 0.5) * 55
  const stem = (t: number) => 240 + t * curl + 9 * Math.sin(t * 7)
  // Pull the basal leaves inwards to clear the edges of a single-triangle shoot.
  const taper = (y: number) => 0.48 + 0.47 * Math.min(1, (480 - y) / 310)
  const limit = (y: number) => Math.min(196, (480 - y) * 1.13 - 30, 2.45 * y + 66)
  function fit(x: number, y: number) {
    // The same artwork fits the triangle and the diamond. Allow space for
    // individual leaf blades on either side of the stem and below the tip.
    const bottom = (480 - y) * 0.483 - 33
    const top = rise(y) / (2 * (1 - 0.7)) - 50
    const width = Math.max(0, Math.min(196, bottom, top))
    const dx = Math.abs(x - 240) * taper(y)
    const shoulder = width * 0.73
    const v = dx < shoulder ? dx : shoulder + Math.min(width - shoulder, (dx - shoulder) * 0.68)
    return 240 + Math.sign(x - 240) * v
  }
  function rise(y: number) {
    return 480 - (480 - y) * 0.96
  }
  function draw(x0: number, y0: number, x1: number, y1: number, w: number) {
    twig(ctx, fit(x0, y0), rise(y0), fit(x1, y1), rise(y1), w)
  }
  let px = 240,
    py = 480
  for (let arm = 0; arm <= 10; arm++) {
    const f = arm / 10
    const side = arm % 2 ? 1 : -1
    const x = stem(f)
    const y = 419 - f * 297
    draw(px, py, x, y, broad ? 6.1 - 3.5 * f : 4.7 - 2.9 * f)
    px = x
    py = y
    const tx = arm === 10 ? x + 7 : 240 + side * (115 + rand() * 58) * (1 - 0.41 * f * f)
    const ty = arm === 10 ? 44 : 282 - 208 * f + (rand() - 0.5) * 52
    const bearing = Math.atan2(tx - x, y - ty)
    const bend = 36 * rand() - 11
    let bx = x,
      by = y
    for (let i = 1; i <= spread; i++) {
      const t = i / spread
      const u = x + (tx - x) * t + side * Math.sin(t * Math.PI) * bend
      const v = y + (ty - y) * t + Math.sin(t * Math.PI) * bend
      const angle = bearing + (i % 2 ? 1 : -1) * (0.72 + rand() * 1.4)
      const reach = 33 + 54 * rand()
      const endX = u + Math.sin(angle) * reach
      const endY = v - Math.cos(angle) * reach
      draw(bx, by, u, v, broad ? 3.1 - 1.95 * t : 2.4 - 1.45 * t)
      bx = u
      by = v
      const exposure = 0.64 * f + 0.96 * t + rand() * 1.18
      let lastX = u,
        lastY = v
      for (let k = 1; k <= leafCount; k++) {
        const s = k / leafCount
        const lx = u + (endX - u) * s,
          ly = v + (endY - v) * s
        if (ly < 33 || Math.abs(lx - 240) > limit(ly)) break
        draw(lastX, lastY, lx, ly, 1.42 - 0.8 * s)
        lastX = lx
        lastY = ly
        const size = length * (0.72 + rand() * 0.72)
        const shade = Math.min(6, Math.floor(exposure + 4.17 * rand()))
        ctx.save()
        ctx.translate(fit(lx, ly), rise(ly))
        ctx.rotate(angle + (k === leafCount ? 0 : k % 2 ? 1 : -1) + rand() - 0.5)
        ctx.scale(size * (0.39 + rand() * 0.76), size)
        ctx.fillStyle = 'rgba(9,24,17,0.31)'
        ctx.translate(-1.6, 2.4)
        ctx.fill(leaf)
        ctx.translate(1.6, -2.4)
        ctx.fillStyle = palette[shade]!
        ctx.fill(leaf)
        ctx.fillStyle = fold
        ctx.fill(leaf)
        ctx.lineWidth = 0.48
        ctx.strokeStyle = 'rgba(232,222,140,0.29)'
        ctx.stroke(veins)
        ctx.restore()
      }
    }
  }
}

// Paint the matching view-space normal and sky visibility of each shoot
// through the same leaf mask. Store it above the colour silhouette. Scaling
// only its height keeps both atlas lookups on the same horizontal UV.
function paintSilhouette(
  ctx: Context,
  form: TreeForm,
  [x, y, w, h]: Tile,
  brushes: HTMLCanvasElement[],
) {
  const relief = canvas(w, reliefHeight)
  const stamp = canvas(96, 96)
  const sample = canopy(form)
  const normal = new Vector3()
  const rgb = new Color()
  ctx.save()
  ctx.beginPath()
  ctx.rect(x + 4, y + 4, w - 8, h - 4)
  ctx.clip()
  ctx.translate(x + w * 0.5, y + h)
  ctx.scale(w / form.width, h / form.height)
  relief.translate(w * 0.5, reliefHeight)
  relief.scale(w / form.width, reliefHeight / form.height)
  ctx.lineCap = 'round'
  for (const { path, radii } of form.limbs) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const r = radii[i - 1]! + radii[i]!
      twig(ctx, a.x, -a.y, b.x, -b.y, r)
      if (r > 0.18) {
        const g = ctx.createLinearGradient(a.x - r * 0.5, -a.y, a.x + r * 0.5, -a.y)
        g.addColorStop(0, '#675f52')
        g.addColorStop(0.52, '#a29981')
        g.addColorStop(1, '#756d60')
        ctx.strokeStyle = g
        ctx.stroke()
      }
    }
  }
  // Project the same spread and roll as the 3D shoots. Edge-on sprays leave
  // gaps, through which the rear layers and the supporting wood can show.
  const sorted = form.sprays.slice().sort((a, b) => a.tip.z - b.tip.z)
  for (const { base, tip, width, tile, roll } of sorted) {
    const edge = sprayEdge(base, tip, roll).multiplyScalar(width * 1.23)
    const top = Math.min(tip.y, form.height * 0.984 - Math.abs(edge.y) * 0.34)
    const brush = brushes[tile]!
    const point = base.clone().lerp(tip, 0.72)
    const ao = sample(point, base, normal)
    stamp.globalCompositeOperation = 'copy'
    stamp.drawImage(brush, 0, 0, 96, 96)
    stamp.globalCompositeOperation = 'source-in'
    stamp.fillStyle = rgb.setRGB(0.5 + 0.5 * normal.x, 0.5 + 0.5 * normal.y, Math.min(1, ao)).getStyle()
    stamp.fillRect(0, 0, 96, 96)
    for (const layer of [ctx, relief]) {
      layer.save()
      layer.transform(edge.x, -edge.y, base.x - tip.x, top - base.y, base.x, -base.y)
      layer.drawImage(layer === ctx ? brush : stamp.canvas, -0.5, -1, 1, 1)
      layer.restore()
    }
  }
  ctx.restore()
  ctx.drawImage(relief.canvas, x, y - reliefGap - reliefHeight)
}

export function paintAtlas(models: TreeForm[]) {
  const ctx = canvas(atlasSize, atlasSize)
  paintBark(ctx, bark[0]!, true)
  paintBark(ctx, bark[1]!, false)
  const brushes = shoots.map((_, i) => {
    const brush = canvas(480, 480)
    paintShoot(brush, 12880 + 41 * i, i !== 2)
    return brush.canvas
  })
  shoots.forEach((rect, i) => ctx.drawImage(brushes[i]!, ...rect))
  models.forEach((form, i) => paintSilhouette(ctx, form, silhouettes[i]!, brushes))
  const texture = new CanvasTexture(ctx.canvas)
  texture.anisotropy = 2
  texture.colorSpace = SRGBColorSpace
  texture.name = 'Rhein – bark, leaves and silhouettes'
  return texture
}
