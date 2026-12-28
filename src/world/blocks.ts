import {
  CompressedTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  LoadingManager,
  RGBA_ASTC_4x4_Format,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three'
import { releaseAfterUpload } from '../terrain/upload'

const side = 2048
const header = 8
// 2048..4 are square ASTC 4x4 blocks. The last two mips still need one block each.
const payload = (4 * side ** 2 - 16) / 3 + 32

export function readBlocks(buffer: ArrayBuffer, normal: boolean) {
  if (buffer.byteLength !== header + payload) throw Error('Wrong ASTC mip chain size')
  const view = new DataView(buffer)
  if (
    view.getUint32(0) !== 0x52424131 || // RBA1
    view.getUint16(4, true) !== side ||
    view.getUint8(6) !== Number(normal) ||
    view.getUint8(7) !== 4
  )
    throw Error('Unexpected ASTC surface format')
  const mips = []
  let offset = header
  for (let width = side; width >= 1; width /= 2) {
    const bytes = Math.ceil(width / 4) ** 2 * 16
    mips.push({ data: new Uint8Array(buffer, offset, bytes), width, height: width })
    offset += bytes
  }
  const map = new CompressedTexture(mips, side, side, RGBA_ASTC_4x4_Format)
  if (!normal) map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.flipY = map.generateMipmaps = false
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.anisotropy = normal ? 4 : 8
  // Only for immutable, single-renderer maps. Leave Three's size metadata in
  // place. A fresh world reloads all mipmaps after a lost WebGL context.
  function release() {
    map.onUpdate = null
    map.removeEventListener('dispose', release)
    const blank = new Uint8Array(0)
    for (const mip of map.mipmaps) mip.data = blank
  }
  map.onUpdate = release
  map.addEventListener('dispose', release)
  map.needsUpdate = true
  return map
}

/** Texture capability belongs to a renderer, never to the page or device. */
export class SurfaceManager extends LoadingManager {
  constructor(readonly astc: boolean) {
    super()
  }
}

export function loadSurface(
  manager: LoadingManager | undefined,
  path: string,
  normal: boolean,
  accept: (map: Texture) => void,
  fallback: () => void,
) {
  if (!(manager instanceof SurfaceManager)) return fallback()
  const { signal } = manager.abortController

  const image = () => {
    if (signal.aborted) return
    if (typeof createImageBitmap !== 'function') return fallback()
    // <img>.onload can leave WebP decoding to texSubImage2D on the very
    // first draw. Decode while the rest of the world is being assembled.
    const url = path + '.webp'
    manager.itemStart(url)
    void (async () => {
      try {
        const response = await fetch(url, { signal })
        if (!response.ok) throw Error('Missing local WebP map')
        const file = await response.blob()
        if (signal.aborted) return
        // WebGL ignores flipY on ImageBitmaps. Match TextureLoader's UVs and
        // leave colour conversion to the material, including for normal maps.
        const bitmap = await createImageBitmap(file, {
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        })
        if (signal.aborted) return bitmap.close()
        const texture = new Texture(bitmap)
        texture.flipY = false
        releaseAfterUpload(texture)
        texture.needsUpdate = true
        accept(texture)
      } catch {
        if (!signal.aborted) fallback()
      } finally {
        manager.itemEnd(url)
      }
    })()
  }

  if (!manager.astc || path.includes('/asphalt')) return image()
  const url = path + '-astc.bin'
  manager.itemStart(url)
  void (async () => {
    try {
      const response = await fetch(url, { signal })
      if (!response.ok) throw Error('Missing local ASTC cache')
      const buffer = await response.arrayBuffer()
      if (!signal.aborted) accept(readBlocks(buffer, normal))
    } catch {
      // Begin the ordinary image before ending this item. This keeps the
      // loading gate closed until the fallback is ready too.
      image()
    } finally {
      manager.itemEnd(url)
    }
  })()
}
