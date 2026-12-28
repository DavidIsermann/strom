import { DataTexture, LinearFilter, RGFormat } from 'three'
import { seeded, type XYZ } from '../world/path'

// The two long avenues run roughly NW–SE. Two rotated strips cover the
// street surfaces beyond the small moving shadow camera at 1 texel/metre.
// R = broken crown shadows, G = diffuse reflected light under a lantern.
export function streetShade() {
  const width = 1024,
    height = 256
  const pixels = new Uint8Array(width * height * 2)
  const map = new DataTexture(pixels, width, height, RGFormat)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  function spot(x: number, z: number, radius: number, channel: number, energy: number) {
    const east = x - z > 1000
    const u = (x + z + 2700) * Math.SQRT1_2
    const v = (x - z - (east ? 1440 : 0)) * Math.SQRT1_2 + (east ? 128 : 0)
    for (
      let j = Math.max(east ? 128 : 0, Math.floor(v - radius));
      j < Math.min(v + radius, east ? 256 : 128);
      j++
    ) {
      for (let i = Math.max(0, Math.floor(u - radius)); i < Math.min(width, u + radius); i++) {
        const d2 = ((u - i - 0.5) ** 2 + (v - j - 0.5) ** 2) / radius ** 2
        if (d2 >= 1) continue
        const n = (j * width + i) * 2 + channel
        const weight = 1 - d2
        pixels[n] = Math.min(255, pixels[n] + 255 * energy * weight * weight)
      }
    }
  }
  function canopy({ x, z }: XYZ, h: number) {
    const rand = seeded(Math.floor(x * 103))
    spot(x, z, h * 0.32, 0, 0.53)
    for (let i = 0; i < 29; i++) {
      const y = h * (0.41 + rand() * 0.45)
      spot(
        x + 1.5 * y + h * (rand() - 0.5) * 0.59,
        z - 0.71 * y + h * (rand() - 0.5) * 0.59,
        h * (rand() * 0.13 + 0.11),
        0,
        0.22 + rand() * 0.38,
      )
    }
  }
  function lights(lamps: XYZ[]) {
    for (const { x, z } of lamps) {
      if (z < -720) spot(x, z, x - z > 1000 ? 12 : 8.4, 1, 0.95)
    }
  }
  return { map, canopy, lights }
}

export const shadeShader = /*glsl*/ `
  uniform sampler2D streetShade;
  vec2 groundLight(vec2 p) {
    float east=step(1000.,p.x-p.y);
    vec2 uv=vec2(p.x+p.y+2700.,p.x-p.y-east*1440.)*.70710678;
    uv.y+=128.*east;
    return texture2D(streetShade,uv/vec2(1024.,256.)).rg;
  }
`
