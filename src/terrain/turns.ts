// Below the browser's 50 ms long-task threshold. There is no CPU clock in the
// browser, so time lost to other processes counts as well. On a busy machine
// this yields more often instead of blocking input for longer.
const sliceMs = 45

/**
 * Finish resumable work in slices. Each one starts in a fresh turn, because
 * the caller may already have spent part of the current one. Cancellation
 * abandons the work at the next turn, even if step() ignores the signal.
 */
export async function inTurns<T>(
  work: Iterator<void, T, void>,
  step: () => Promise<void>,
  signal?: AbortSignal,
): Promise<T> {
  while (true) {
    await step()
    signal?.throwIfAborted()
    const end = performance.now() + sliceMs
    do {
      const next = work.next()
      if (next.done) return next.value
    } while (performance.now() < end)
  }
}
