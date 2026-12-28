import type { Circuit } from '../world/course'
import type { Terrain } from '../world/ground'
import type { Route, Section } from './field'
import { photo, surface } from './material'
import { mesh } from './mesh'
import { prepare, type Prepared } from './prepare'

async function elevation(route: Route, signal: AbortSignal) {
  if (typeof Worker === 'undefined') return prepare(route, signal)
  const worker = new Worker(new URL('./field.worker.ts', import.meta.url), { type: 'module' })
  let cancel = () => {}
  try {
    return await new Promise<Prepared>((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      worker.onmessage = ({ data }: MessageEvent<Prepared | { error: string }>) => {
        if ('error' in data) reject(new Error(data.error))
        else resolve(data)
      }
      worker.onerror = (event) => reject(new Error(event.message))
      worker.onmessageerror = () => reject(new Error('Fehler beim Einlesen des Havelreliefs'))
      worker.postMessage(route)
    })
  } finally {
    signal.removeEventListener('abort', cancel)
    worker.terminate()
  }
}

export async function createHavelTerrain(
  course: Circuit,
  sections: readonly Section[],
  signal?: AbortSignal,
): Promise<Terrain> {
  signal?.throwIfAborted()
  const controller = new AbortController()
  const cancel = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', cancel, { once: true })
  const route = {
    points: course.points,
    distances: course.distances,
    sections,
    spans: course.geography.spans,
  }
  const image = photo(controller.signal)
  let maps: ReturnType<typeof surface> | undefined
  let terrain: ReturnType<typeof mesh> | undefined
  try {
    const [{ field, detail }, bitmap] = await Promise.all([elevation(route, controller.signal), image])
    signal?.throwIfAborted()
    const shading = (maps = surface(detail, bitmap))
    const model = (terrain = mesh(field, shading.material))
    let disposed = false
    function update(x: number, z: number) {
      if (disposed) return
      shading.focus.set(x, z)
      model.update(x, z)
    }
    update(course.points[0].x, course.points[0].z)
    return {
      root: model.root,
      ground: model.ground,
      update,
      dispose() {
        if (disposed) return
        disposed = true
        model.dispose()
        shading.dispose()
      },
    }
  } catch (error) {
    controller.abort()
    terrain?.dispose()
    if (maps) maps.dispose()
    else void image.then((bitmap) => bitmap?.close())
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)
  }
}
