import type { CanvasTexture, DataTexture, Texture } from 'three'

/**
 * For immutable maps owned by one world and one renderer only. In r188 the
 * WebGL upload (including mip generation) precedes onUpdate. All users share
 * the same Texture, never a clone. Keep the Source identity and version for
 * binding and disposal. A new world loads fresh maps after context loss.
 */
export function releaseAfterUpload(texture: DataTexture | CanvasTexture | Texture<ImageBitmap>) {
  function release() {
    texture.onUpdate = null
    texture.removeEventListener('dispose', release)
    const image = texture.image
    if ('data' in image) image.data = null
    else if ('close' in image) image.close()
    else image.width = image.height = 0
  }
  texture.onUpdate = release
  // Hidden batches, evicted pages and abandoned scenes might never upload.
  texture.addEventListener('dispose', release)
}
