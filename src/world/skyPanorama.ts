import { DefaultLoadingManager, type DataTexture, type LoadingManager } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

type Panorama = ReturnType<HDRLoader['parse']>

async function decode(file: ArrayBuffer, signal: AbortSignal) {
  signal.throwIfAborted()
  let worker: Worker | undefined
  let cancel = () => {}
  try {
    const thread = (worker = new Worker(new URL('./sky.worker.ts', import.meta.url), { type: 'module' }))
    return await new Promise<Panorama>((resolve, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
      thread.onmessage = ({ data }: MessageEvent<'ready' | Panorama>) => {
        if (data !== 'ready') return resolve(data)
        try {
          thread.postMessage(file, [file])
        } catch (error) {
          reject(error)
        }
      }
      thread.onerror = (event) => {
        event.preventDefault()
        reject(new Error(event.message))
      }
      thread.onmessageerror = () => reject(new Error('Invalid sky worker response'))
    })
  } catch (error) {
    // The file is detached once a running worker has taken it. Until then a
    // worker that cannot start costs neither the sky nor a second request.
    if (signal.aborted || !file.byteLength) throw error
    return new HDRLoader().parse(file)
  } finally {
    signal.removeEventListener('abort', cancel)
    worker?.terminate()
  }
}

/** The request and its decode are one loading item, ending only after the sky is applied. */
export function loadPanorama(
  url: string,
  manager: LoadingManager = DefaultLoadingManager,
  onLoad: (texture: DataTexture) => void,
  onError: (error: unknown) => void,
) {
  const loader = new HDRLoader(manager)
  if (typeof Worker === 'undefined') {
    loader.load(url, onLoad, undefined, onError)
    return
  }
  const { signal } = manager.abortController
  // Three's FileLoader coalesces in-flight requests by URL across managers.
  // Transferring its shared buffer to one worker would detach the other
  // world's sky during a fast course switch. Give each world its own body.
  const path = manager.resolveURL(url)
  async function load() {
    const response = await fetch(new Request(path, { signal }))
    if (!response.ok) throw new Error('Missing local sky ' + path)
    const file = await response.arrayBuffer()
    const panorama = await decode(file, signal)
    signal.throwIfAborted()
    // Reuse Three's texture configuration with the already parsed result.
    loader.parse = () => panorama
    onLoad(loader.createDataTexture(file))
  }
  manager.itemStart(path)
  void load()
    .catch((error) => {
      manager.itemError(path)
      onError(error)
    })
    .finally(() => manager.itemEnd(path))
}
