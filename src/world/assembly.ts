export type BuildStage =
  'start' | 'terrain' | 'route' | 'buildings' | 'places' | 'people' | 'rider' | 'light' | 'view'

export type Checkpoint = (next?: BuildStage) => Promise<void>

/** Leave room for BLE, cancellation, and user input between sizeable chunks.
 * A microtask alone would keep the main thread until the last mesh was built. */
function turn() {
  if (typeof window === 'undefined') return
  // scheduler.yield() boosts its continuation. A chain of boosted stages can
  // keep regular tasks (including Bluetooth readings) waiting for seconds.
  type Queue = { postTask(task: () => void, options: { priority: 'background' }): Promise<void> }
  const queue = (window as Window & { scheduler?: Queue }).scheduler
  if (!queue?.postTask) return new Promise<void>((resume) => setTimeout(resume, 0))
  return new Promise<void>((resume) => {
    // Background priority should not stall a build when the page stays busy.
    const fallback = setTimeout(resume, 50)
    const release = () => {
      clearTimeout(fallback)
      resume()
    }
    void queue.postTask(release, { priority: 'background' }).catch(release)
  })
}

export function assembly(
  signal?: AbortSignal,
  onStage?: (next: BuildStage) => void,
  yieldTurn: () => void | Promise<void> = turn,
): Checkpoint {
  return async (next) => {
    signal?.throwIfAborted()
    if (next) onStage?.(next)
    await yieldTurn()
    signal?.throwIfAborted()
  }
}
