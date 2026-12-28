// The complete riverside of the city course without a browser. Only artwork is replaced.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as T from 'three'
import { vi } from 'vitest'
import { createRiverLife } from '../../src/riverlife'
import type { Circuit } from '../../src/world/course'
import type { Stage } from '../../src/world/renderer'
import { urban } from '../../src/world/urban'

export async function riverside(course: Circuit, assets: string | null): Promise<Stage[]> {
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation(() => new T.Texture<HTMLImageElement>())
  vi.spyOn(T.ImageLoader.prototype, 'loadAsync').mockResolvedValue({} as HTMLImageElement)
  const context = new Proxy(
    {},
    { get: (_, key) => (key === 'getImageData' ? () => ({ data: [] }) : () => {}) },
  )
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4096, height: 4096, close() {} }))
  vi.stubGlobal('fetch', async (path: string) =>
    assets
      ? new Response(new Uint8Array(await readFile(join(assets, path))))
      : new Response(null, { status: 404 }),
  )
  return [...(await urban(course)), createRiverLife(course.geography)]
}
