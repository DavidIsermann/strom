import { CanvasTexture, Color, SRGBColorSpace, Vector3 } from 'three'
import { canopy, sprayEdge } from '../trees/forms'
import { assembly } from '../world/assembly'
import { bark, brush, canvas, twig } from './brushes'
import type { Model } from './growth'

export type Tile = [number, number, number, number]
export const size = 2048
export const barkTile = (model: Model): Tile => [
  model.species === 'K' ? 0 : model.species === 'B' ? 672 : 336,
  0,
  336,
  1152,
]
export const leafTile = (i: number): Tile => [
  1040 + 512 * (i % 2),
  16 + 512 * Math.floor(i / 2),
  480,
  480,
]
export const profile = (i: number): Tile => [16 + 336 * i, 1472, 336, 576]
export const reliefSize = 256
export const gap = 32

function project(model: Model, brushes: HTMLCanvasElement[]) {
  const [, , w, h] = profile(0)
  const colour = canvas(w, h)
  const relief = canvas(w, reliefSize)
  const stamp = canvas(80, 80)
  for (const ctx of [colour, relief]) {
    ctx.beginPath()
    ctx.rect(5, 5, w - 10, ctx.canvas.height - 5)
    ctx.clip()
    ctx.translate(w * 0.5, ctx.canvas.height)
    ctx.scale(w / model.width, ctx.canvas.height / model.height)
    ctx.lineCap = 'round'
  }
  for (const { path, radii } of model.limbs) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const diameter = radii[i] + radii[i - 1]
      const ink =
        model.species === 'B' && diameter > 0.085
          ? '#bcbba6'
          : model.species === 'K' && b.y > 6
            ? '#a67450'
            : '#655442'
      twig(colour, a.x, -a.y, b.x, -b.y, diameter, ink)
      twig(relief, a.x, -a.y, b.x, -b.y, diameter, '#bcbc9e')
    }
  }
  const ao = canopy(model)
  const tint = new Color(),
    normal = new Vector3()
  const byDepth = model.sprays.slice().sort((a, b) => a.tip.z - b.tip.z)
  const small = brushes.map((brush) => {
    const temp = canvas(160, 160)
    temp.drawImage(brush, 0, 0, 160, 160)
    return temp.canvas
  })
  for (const { base, tip, width, tile, roll } of byDepth) {
    const edge = sprayEdge(base, tip, roll).multiplyScalar(width)
    const light = ao(base.clone().lerp(tip, 0.74), base, normal)
    stamp.globalCompositeOperation = 'copy'
    stamp.drawImage(small[tile], 0, 0, 80, 80)
    stamp.globalCompositeOperation = 'source-in'
    stamp.fillStyle = tint
      .setRGB(0.5 + 0.5 * normal.x, 0.5 + 0.5 * normal.y, Math.min(1, light))
      .getStyle()
    stamp.fillRect(0, 0, 80, 80)
    for (const ctx of [colour, relief]) {
      ctx.save()
      ctx.transform(
        edge.x,
        -edge.y,
        base.x - tip.x,
        Math.min(model.height * 0.98 - Math.abs(edge.y) * 0.25, tip.y) - base.y,
        base.x,
        -base.y,
      )
      ctx.drawImage(ctx === colour ? small[tile] : stamp.canvas, -0.5, -1, 1, 1)
      ctx.restore()
    }
  }
  return { colour: colour.canvas, relief: relief.canvas }
}

export async function atlas(models: Model[], signal?: AbortSignal) {
  const panel = canvas(size, size)
  const checkpoint = assembly(signal)
  for (const i of [0, 2, 4]) {
    const [x, y, w, h] = barkTile(models[i])
    panel.drawImage(bark(models[i].species, w, h), x, y)
    await checkpoint()
  }
  const brushes = []
  for (let i = 0; i < 4; i++) {
    const image = brush(i)
    brushes.push(image)
    panel.drawImage(image, ...leafTile(i))
  }
  await checkpoint()
  for (let i = 0; i < models.length; i++) {
    const [x, y] = profile(i)
    const { colour, relief } = project(models[i], brushes)
    panel.drawImage(colour, x, y)
    panel.drawImage(relief, x, y - gap - reliefSize)
    await checkpoint()
  }
  const texture = new CanvasTexture(panel.canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 2
  texture.name = 'Grunewald – Borke, Nadeln und Laub'
  return texture
}
