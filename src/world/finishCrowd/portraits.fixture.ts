import { BufferAttribute, BufferGeometry, Color, Texture } from 'three'
import type { Face } from '../../portraits'

export function cast(): Face[] {
  return Array.from({ length: 8 }, () => {
    const geometry = new BufferGeometry()
    for (const [name, size] of Object.entries({
      position: 3,
      normal: 3,
      uv: 2,
      region: 2,
      closeEye: 3,
      smile: 3,
    }))
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(3 * size), size))
    geometry.setIndex([0, 1, 2])
    return { geometry, map: new Texture(), reference: new Color(1, 1, 1) } as unknown as Face
  })
}
