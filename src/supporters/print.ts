import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { releaseAfterUpload } from '../terrain/upload'

// Self-drawn block lettering. Each row is a five-bit mask, read from the top.
const type: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  L: [16, 16, 16, 16, 16, 16, 31],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  Ü: [10, 0, 17, 17, 17, 17, 14],
  0: [14, 17, 17, 17, 17, 17, 14],
  1: [4, 12, 20, 4, 4, 4, 4],
  2: [30, 1, 1, 14, 16, 16, 31],
  5: [31, 16, 16, 30, 1, 1, 30],
  7: [31, 1, 1, 2, 4, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 30],
}

const red = 0xd60624
const wine = 0x9b0722
const cream = 0xfff9ed
const gold = 0xe9b86c

export const kits = ['home', 'away', 'terrace', 'classic', 'retro'] as const
export type Kit = (typeof kits)[number]

const width = 512
const height = 1024
const shirtRow = (kit: Kit) => 12 + kits.indexOf(kit) * 160

// The unprinted knit and the embroidered cap tab share the remaining corner.
export const knit = (u: number, y: number): [number, number] => [
  (400 + 100 * u) / width,
  (904 + 44 * (y + 0.38)) / height,
]
export const badge = (u: number, v: number): [number, number] => [
  (406 + 88 * u) / width,
  (958 + 60 * v) / height,
]

export function jersey(kit: Kit) {
  const bottom = shirtRow(kit)
  return (around: number, y: number): [number, number] => [
    (504 - 496 * around) / width,
    (bottom + 7 + (y - 0.02) * 268) / height,
  ]
}

export function printAtlas() {
  const rgba = new Uint8Array(width * height * 4).fill(255)
  function rect(x: number, y: number, w: number, h: number, rgb: number) {
    for (let j = y; j < y + h; j++) {
      let i = (j * width + x) * 4
      for (let k = 0; k < w; k++) {
        rgba[i++] = rgb >> 16
        rgba[i++] = rgb >> 8
        rgba[i++] = rgb
        i++
      }
    }
  }

  function letters(
    label: string,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
    ink: number,
    weight = 0,
  ) {
    const x = Math.round(cx - ((label.length * 6 - 1) * dx + weight) / 2)
    const y = Math.round(cy - (7 * dy + weight) / 2)
    for (let n = 0; n < label.length; n++) {
      const glyph = type[label[n]]
      for (let j = 0; j < 7; j++) {
        for (let k = 0; k < 5; k++) {
          if (glyph[j] & (16 >> k)) {
            rect(x + (n * 6 + k) * dx, y + (6 - j) * dy, dx + weight, dy + weight, ink)
          }
        }
      }
    }
  }

  // Half a turn per panel. The back is on the left of the print sheet.
  for (const [i, kit] of kits.entries()) {
    const y = shirtRow(kit)
    const away = kit === 'away'
    const ink = away ? red : cream
    rect(0, y, width, 156, away ? cream : red)
    for (let x = 0; x < width; x++) {
      const side = Math.abs(((x + 240) % 248) - 124)
      if (kit === 'retro' && side % 48 >= 25) rect(x, y, 1, 156, cream)
      if (kit === 'terrace' && side % 16 < 2) rect(x, y, 1, 156, wine)
      if (kit === 'away' && x >= 256) {
        const h = Math.round(44 + 0.28 * (x - 248))
        rect(x, y + h, 1, 25, red)
        rect(x, y + h - 4, 1, 2, wine)
      }
      if (kit === 'home') {
        const h = Math.round(side * 0.32)
        for (let j = 0; j < 4; j++) rect(x, y + h + 13 + 13 * j, 1, 8, 0xbe0720)
      }
      if (side > 110) rect(x, y, 1, 154, away ? red : wine)
    }
    if (kit === 'classic') {
      rect(270, y + 71, 220, 22, cream)
      rect(270, y + 97, 220, 3, cream)
    }
    rect(0, y + 9, width, 3, ink)
    rect(0, y + 14, width, 1, kit === 'terrace' ? gold : ink)
    if (kit === 'retro') rect(71, y + 35, 122, 84, red)
    letters('DÜSSELDORF', 132, y + 108, 2, 2, ink)
    letters(['95', '7', '12', '10', '11'][i], 132, y + 68, 6, 7, ink, 2)
    // Block print on the chest and small contrasting woven hem tab.
    if (kit === 'retro') rect(349, y + 75, 62, 18, red)
    letters('1288', 380, y + (kit === 'away' ? 93 : 83), 2, 2, kit === 'classic' ? red : cream)
    rect(312, y + 18, 11, 6, 0x252031)
    rect(314, y + 20, 7, 2, gold)
  }

  // Scarf, hand flag and the alternating bands of a draped scarf.
  rect(0, 810, width, 81, wine)
  rect(4, 819, 504, 64, red)
  for (const y of [820, 878]) rect(4, y, 504, 4, cream)
  for (const x of [25, 50, 447, 472]) rect(x, 819, 15, 64, cream)
  letters('DÜSSELDORF', 256, 851, 6, 6, cream, 2)
  rect(0, 896, 240, 126, cream)
  rect(0, 950, 240, 72, red)
  letters('1288', 120, 982, 6, 6, cream, 2)
  for (let i = 0; i < 12; i++) rect(i * 20, 901, 20, 45, i % 2 ? red : cream)
  rect(256, 896, 128, 128, red)
  for (const y of [907, 926, 961, 996]) rect(256, y, 128, y === 907 ? 6 : 14, cream)
  rect(264, 896, 5, 128, wine)
  rect(369, 896, 5, 128, wine)

  rect(400, 952, 100, 72, wine)
  rect(408, 960, 84, 56, cream)
  rect(410, 962, 80, 52, red)
  letters('95', 450, 988, 5, 5, cream, 2)

  // Two interlocking yarns. Mipmaps integrate the ribs at riding distance.
  for (let y = 12; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = (y * width + x) * 4
      const rib = (x + (y >> 1)) & 3
      const shade = 1 - (rib === 0 ? 0.054 : rib === 2 ? 0.016 : 0) - (y & 1) * 0.012
      for (let c = 0; c < 3; c++) rgba[k + c] = Math.round(rgba[k + c] * shade)
    }
  }

  const texture = new DataTexture(rgba, width, height)
  texture.colorSpace = SRGBColorSpace
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  releaseAfterUpload(texture)
  return texture
}
