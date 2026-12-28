import { DataTexture, LinearFilter, RedFormat } from 'three'
import fronts from './fronts.json'

export type Patch = { vertex: number; left: number; right: number; bottom: number; height: number }

/** One small single-channel texture for the detailed near-field street fronts. */
export function createShadowAtlas() {
  const width = 1024
  let height = 1, x = 1, y = 0
  // The baker sorts the rectangles tallest first. Leave texel (0,0) white.
  const layout = fronts.map(front => {
    if (x + front.w > width) {
      y = height
      x = 1
    }
    const position = { front, x, y }
    x += front.w + 1
    height = Math.max(height, y + front.h + 1)
    return position
  })
  const pixels = new Uint8Array(width * height).fill(255)
  const patches = new Map<number, Patch[]>()
  for (const { front: { part, vertex, w, h, data }, x, y } of layout) {
    let i = 0
    for (let k = 0; k < data.length; k++) {
      const code = data.charCodeAt(k) - 48
      const value = Math.round((code & 7) * 255 / 7)
      for (let j = 0; j <= (code >> 3); j++, i++) {
        pixels[(y + Math.floor(i / w)) * width + x + i % w] = value
      }
    }
    if (i !== w * h) throw new Error('Invalid city shadow patch')
    let group = patches.get(part)
    if (!group) patches.set(part, group = [])
    group.push({
      vertex, left: (x + 0.5) / width, right: (x + w - 0.5) / width,
      bottom: (y + 0.5) / height, height: (h - 1) / height,
    })
  }
  const texture = new DataTexture(pixels, width, height, RedFormat)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return { texture, patches }
}
