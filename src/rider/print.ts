import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'

// One 8 MiB sheet, including both sleeves. The torso patterns are in mm, the
// sleeves unroll from the underarm seam, measuring up from the cut edge.
const width = 2048,
  height = 1024,
  resolution = 16 / 9
export type Panel = 'back' | 'front' | 'left' | 'right'
const centers: Record<Panel, [number, number]> = {
  back: [384, -48 * resolution],
  front: [1152, -48 * resolution],
  left: [1792, 16],
  right: [1792, 528],
}

export function printUV(x: number, y: number, panel: Panel): [number, number] {
  const [u, v] = centers[panel]
  return [(u + x * resolution) / width, (v + y * resolution) / height]
}

export function blend(a: number, b: number, t: number) {
  const channel = (shift: number) => {
    const x = (a >> shift) & 255,
      y = (b >> shift) & 255
    return Math.round(x + (y - x) * t) << shift
  }
  return channel(16) | channel(8) | channel(0)
}

export type Path = number[]

/** Sample cubic pen strokes, keeping the design independent of fonts and canvas. */
export function curve(x: number, y: number, ...points: number[]) {
  const path = [x, y]
  for (let i = 0; i < points.length; i += 6) {
    for (let j = 1; j <= 10; j++) {
      const t = j / 10,
        s = 1 - t
      path.push(
        x * s ** 3 + t * (3 * s * s * points[i] + 3 * s * t * points[i + 2] + t * t * points[i + 4]),
        y * s ** 3 + t * (3 * s * s * points[i + 1] + 3 * s * t * points[i + 3] + t * t * points[i + 5]),
      )
    }
    x = points[i + 4]
    y = points[i + 5]
  }
  return path
}

export function sampled(n: number, point: (t: number) => [number, number]) {
  const path: Path = []
  for (let i = 0; i <= n; i++) path.push(...point(i / n))
  return path
}

// Scan-convert vector artwork at garment scale. Clip each piece separately so
// a pattern can extend past its cut edges without bleeding into adjacent pieces.
export class Print {
  private pixels = new Uint32Array(width * height)
  private bytes = new Uint8Array(this.pixels.buffer)
  private rgba = new Uint8Array(4)
  private packed = new Uint32Array(this.rgba.buffer)
  private crossings: number[][]
  private coverage = new Int16Array(width + 2)
  panel: Panel = 'back'

  constructor(private readonly samples: 1 | 4 = 1) {
    this.crossings = Array.from({ length: height * samples }, () => [])
  }

  private color(ink: number) {
    this.rgba.set([ink >> 16, ink >> 8, ink, 255])
    return this.packed[0]
  }

  private column(x: number, scale = 1) {
    const [center] = centers[this.panel]
    const half = (center === 1792 ? 256 : 384) * scale
    return center * scale + Math.max(-half, Math.min(half, Math.round(x * resolution * scale)))
  }

  private row(y: number, scale = 1) {
    const low = this.panel === 'right' ? 512 * scale : 0
    const high = (this.panel === 'left' ? 512 : height) * scale
    return Math.max(low, Math.min(high, Math.round((centers[this.panel][1] + y * resolution) * scale)))
  }

  gradient(...stops: [number, number][]) {
    const x0 = this.column(-220),
      x1 = this.column(220)
    let i = 1
    for (let row = this.row(-20); row < this.row(640); row++) {
      const y = (row - centers[this.panel][1]) / resolution
      while (i < stops.length - 1 && y > stops[i][0]) i++
      const [a, lo] = stops[i - 1],
        [b, hi] = stops[i]
      const t = Math.max(0, Math.min(1, (y - a) / (b - a)))
      this.pixels.fill(this.color(blend(lo, hi, t)), row * width + x0, row * width + x1)
    }
  }

  rect(x: number, y: number, w: number, h: number, ink: number) {
    const start = this.column(x),
      end = this.column(x + w),
      top = this.row(y + h)
    const color = this.color(ink)
    for (let j = this.row(y); j < top; j++) this.pixels.fill(color, j * width + start, j * width + end)
  }

  band(y: number, h: number, ink: number) {
    this.rect(-220, y, 440, h, ink)
  }

  // Bin each edge only into the scanlines it intersects. Contour maps have
  // thousands of short segments but very few crossings on any single row.
  fill(ink: number, ...paths: Path[]) {
    const value = this.color(ink)
    const origin = centers[this.panel][1]
    const n = this.samples
    let low = height * n,
      high = 0
    for (const path of paths) {
      for (let i = 0, k = path.length - 2; i < path.length; k = i, i += 2) {
        const y0 = path[k + 1],
          y1 = path[i + 1]
        const start = this.row(Math.min(y0, y1), n),
          end = this.row(Math.max(y0, y1), n)
        if (start === end) continue
        low = Math.min(low, start)
        high = Math.max(high, end)
        const slope = (path[i] - path[k]) / (y1 - y0)
        for (let row = start; row < end; row++) {
          const y = ((row + 0.5) / n - origin) / resolution
          this.crossings[row].push(path[k] + slope * (y - y0))
        }
      }
    }
    for (let row = low; row < high; row++) {
      const cuts = this.crossings[row]
      if (cuts.length === 2 && cuts[0] > cuts[1]) cuts.reverse()
      else if (cuts.length > 2) cuts.sort((a, b) => a - b)
      if (n === 1) {
        for (let i = 0; i < cuts.length; i += 2) {
          this.pixels.fill(
            value,
            row * width + this.column(cuts[i]),
            row * width + this.column(cuts[i + 1]),
          )
        }
        cuts.length = 0
      }
    }
    if (n > 1) {
      for (let row = Math.floor(low / n); row < high / n; row++) this.resolve(row, value)
    }
  }

  // Accumulate a 4×4 coverage mask one scanline at a time. Even a hairline
  // gets a partial dye, with no second atlas or higher GPU resolution.
  private resolve(row: number, value: number) {
    let start = width,
      end = 0
    for (let j = row * 4; j < (row + 1) * 4; j++) {
      const cuts = this.crossings[j]
      for (let i = 0; i < cuts.length; i += 2) {
        const a = this.column(cuts[i], 4)
        const b = this.column(cuts[i + 1], 4)
        // Only record changes at span ends. Interior pixels get four
        // samples per subrow without visiting each subpixel separately.
        const left = a >> 2,
          right = b >> 2
        start = Math.min(start, left)
        end = Math.max(end, right + 2)
        this.coverage[left] += 4 - (a & 3)
        this.coverage[left + 1] += a & 3
        this.coverage[right] -= 4 - (b & 3)
        this.coverage[right + 1] -= b & 3
      }
      cuts.length = 0
    }
    let weight = 0
    for (let x = start; x < end; x++) {
      weight += this.coverage[x]
      this.coverage[x] = 0
      if (!weight) continue
      const i = row * width + x
      if (weight === 16) this.pixels[i] = value
      else {
        for (let k = 0; k < 3; k++) {
          const offset = i * 4 + k
          this.bytes[offset] += ((this.rgba[k] - this.bytes[offset]) * weight) / 16
        }
      }
    }
  }

  stroke(path: Path, size: number, ink: number) {
    const outline: Path = []
    for (const side of [1, -1]) {
      for (let j = 0; j < path.length; j += 2) {
        const i = side === 1 ? j : path.length - 2 - j
        const a = Math.max(i - 2, 0),
          b = Math.min(i + 2, path.length - 2)
        const dx = path[b] - path[a],
          dy = path[b + 1] - path[a + 1]
        const scale = (side * size * 0.5) / Math.hypot(dx, dy)
        outline.push(path[i] - dy * scale, path[i + 1] + dx * scale)
      }
    }
    this.fill(ink, outline)
  }

  // Ribbed sleeve fabric, perforated side panels and a fine gripper knit. The
  // detail is part of the mip chain so it fades smoothly in the chase camera.
  weave(mesh = false) {
    const sleeve = this.panel === 'left' || this.panel === 'right'
    const mid = centers[this.panel][0]
    const start = this.column(-220),
      end = this.column(220)
    const bottom = this.row(sleeve ? 0 : 70),
      top = this.row(sleeve ? 278 : 606)
    const bytes = this.bytes
    for (let row = bottom; row < top; row++) {
      const dist = row - bottom
      const hem = dist < (sleeve ? 59 : 72)
      const stitches = sleeve ? dist === 8 || dist === 52 : dist === 22 || dist === 60
      // Ventilated inserts widen over the shoulder blades. Keep the centre
      // panel denser so even small counters survive in the jersey print.
      const edge = mesh ? 205 - Math.max(0, dist - 655) * 0.34 : 231
      for (let x = start; x < end; x++) {
        const offset = Math.abs(x - mid)
        let shade: number
        if (stitches && x % 7 < 5) shade = 0.53
        else if (hem) shade = row % 4 === 0 ? 0.78 : 0.93
        else if (sleeve) shade = offset % 5 === 0 ? 0.82 : offset % 5 === 1 ? 0.94 : 1
        else if (offset > edge && (row + (offset & 4)) % 8 < 3 && offset % 4 < 2) shade = 0.73
        else if (row % 5 === 0 && (x + (row & 2)) % 4 < 2) shade = 0.91
        else continue
        if (shade === 1) continue
        const i = 4 * (row * width + x)
        bytes[i] *= shade
        bytes[i + 1] *= shade
        bytes[i + 2] *= shade
      }
    }
  }

  texture() {
    // All unprinted trim and skin sample white at (0,0).
    this.pixels.fill(this.color(0xffffff), 0, width * 16)
    return printedTexture(this.bytes)
  }
}

/** Reconstruct a transferred atlas with the very same sampling as a local print. */
export function printedTexture(bytes: Uint8Array<ArrayBuffer>) {
  const texture = new DataTexture(bytes, width, height)
  texture.colorSpace = SRGBColorSpace
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/** Alternating inclined loops with a narrow valley between wales. */
export function jerseyKnit() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = (y * Math.PI) / 4
      const column = (x * Math.PI) / 2 + 0.92 * Math.cos(row)
      const du = Math.sin(column) * 0.21 + 0.047 * Math.sin(column / 2)
      const dv = Math.sin(row) * (0.107 - 0.076 * Math.sin(column))
      const inv = 127 / Math.sqrt(1 + du * du + dv * dv)
      const i = 4 * (y * size + x)
      pixels[i] = Math.round(128 + du * inv)
      pixels[i + 1] = Math.round(128 + dv * inv)
      pixels[i + 2] = Math.round(128 + inv)
      pixels[i + 3] = 255
    }
  }
  const tile = new DataTexture(pixels, size, size)
  tile.generateMipmaps = true
  tile.magFilter = LinearFilter
  tile.minFilter = LinearMipmapLinearFilter
  tile.wrapS = tile.wrapT = RepeatWrapping
  tile.repeat.set(38, 19)
  tile.anisotropy = 2
  tile.needsUpdate = true
  return tile
}
