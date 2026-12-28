import { SurfaceManager } from './blocks'

/** One loading group per world, so retiring a route never stalls or aborts
 * another. Network errors also lead to itemEnd after applying the fallback. */
export function initialMaps(astc = false) {
  let pending = false
  let notify: (() => void) | undefined
  const manager = new SurfaceManager(astc)
  manager.onLoad = () => {
    pending = false
    notify?.()
  }
  manager.onStart = () => {
    pending = true
  }
  async function ready(signal?: AbortSignal, limit = 2000) {
    signal?.throwIfAborted()
    if (!pending) return
    await new Promise<void>((resolve) => {
      function done() {
        clearTimeout(timeout)
        signal?.removeEventListener('abort', done)
        notify = undefined
        resolve()
      }
      const timeout = setTimeout(done, limit)
      notify = done
      signal?.addEventListener('abort', done, { once: true })
    })
    signal?.throwIfAborted()
  }
  return { manager, ready }
}
