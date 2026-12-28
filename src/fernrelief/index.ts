import type { Field } from './field'
import { makeSurface } from './material'
import { buildMesh } from './mesh'
import { prepare, type Point } from './refine'

type Options = { route: Point[] }

async function elevation(route: Point[], signal: AbortSignal) {
  if (typeof Worker === 'undefined') return prepare(route, signal)
  const worker = new Worker(new URL('./field.worker.ts', import.meta.url), { type: 'module' })
  let cancel: () => void = () => {}
  try {
    return await new Promise<Field>((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      worker.onmessage = ({ data }: MessageEvent<{ field: Field } | { error: string }>) => {
        if ('error' in data) reject(new Error(data.error))
        else resolve(data.field)
      }
      worker.onerror = (event) => reject(new Error(event.message))
      worker.onmessageerror = () => reject(new Error('Invalid terrain worker response'))
      worker.postMessage(route)
    })
  } finally {
    signal.removeEventListener('abort', cancel)
    worker.terminate()
  }
}

/** Build the camera-independent ground first. Surface pages stream on approach. */
export async function createLongTerrain({ route }: Options, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const controller = new AbortController()
  const cancel = () => controller.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  const surface = makeSurface(controller.signal)
  try {
    const [field, maps] = await Promise.all([elevation(route, controller.signal), surface])
    signal?.throwIfAborted()
    const mesh = buildMesh(field, maps.material)
    function update(x: number, z: number, timeSeconds: number) {
      if (controller.signal.aborted) return
      mesh.update(x, z)
      maps.update(mesh.pages, x, z, timeSeconds)
    }
    update(route[0].x, route[0].z, 0)
    return {
      root: mesh.root,
      ground: mesh.ground,
      update,
      dispose() {
        if (controller.signal.aborted) return
        controller.abort()
        mesh.dispose()
        maps.dispose()
      },
    }
  } catch (error) {
    controller.abort()
    void surface.then(
      (maps) => maps.dispose(),
      () => {},
    )
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)
  }
}
