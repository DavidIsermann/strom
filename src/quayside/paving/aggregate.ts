import { DataTexture } from 'three'
import { grain } from '../../deichweg/grain'
import { clamp } from '../../world/path'

/** Prepare packed slopes once. Screen-space differences of unfiltered grit
 * give blocky, two-pixel glints when looking into the low evening sun. */
export function aggregate() {
  const bed = grain()
  const { width, height } = bed.image
  const data = bed.image.data!
  const pixels = new Uint8Array(width * height * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 0.73 * data[i] + 0.27 * data[i + 2]
    pixels[i + 1] = data[i + 1]
  }
  // Centred differences across the tile seam. The neutral derivative is 128.
  const chip = (x: number, y: number) =>
    pixels[4 * (((x + width) % width) + ((y + height) % height) * width)]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (x + y * width)
      pixels[i + 2] = clamp(128 + chip(x - 1, y) - chip(x + 1, y), 0, 255)
      pixels[i + 3] = clamp(128 + chip(x, y - 1) - chip(x, y + 1), 0, 255)
    }
  }
  const rock = new DataTexture(pixels, width, height)
  rock.wrapS = rock.wrapT = bed.wrapS
  rock.anisotropy = bed.anisotropy
  rock.minFilter = bed.minFilter
  rock.magFilter = bed.magFilter
  rock.generateMipmaps = true
  rock.needsUpdate = true
  return { bed, rock }
}
