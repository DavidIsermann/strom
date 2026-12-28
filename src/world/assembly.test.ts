import { afterEach, describe, expect, it, vi } from 'vitest'
import { assembly } from './assembly'

describe('scene assembly', () => {
  it('lets input through between stages and reports each named milestone just once', async () => {
    const sequence: string[] = []
    const checkpoint = assembly(
      undefined,
      (name) => sequence.push(name),
      async () => {
        await Promise.resolve()
        sequence.push('input')
      },
    )
    await checkpoint('terrain')
    await checkpoint()
    await checkpoint('people')
    expect(sequence).toEqual(['terrain', 'input', 'input', 'people', 'input'])
  })

  it('abandons a replaced course before and after the browser task', async () => {
    const cancelled = new AbortController()
    const progress = vi.fn()
    const next = vi.fn(() => cancelled.abort())
    const checkpoint = assembly(cancelled.signal, progress, next)
    await expect(checkpoint('buildings')).rejects.toMatchObject({ name: 'AbortError' })
    await expect(checkpoint('light')).rejects.toMatchObject({ name: 'AbortError' })
    expect(progress.mock.calls).toEqual([['buildings']])
    expect(next).toHaveBeenCalledOnce()
  })
})

describe('scene task priority', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('lets ordinary input and BLE tasks run before the next piece of terrain', async () => {
    vi.useFakeTimers()
    const sequence: string[] = []
    const postTask = vi.fn(
      (task: () => void) =>
        new Promise<void>((done) => {
          setTimeout(() => {
            task()
            done()
          }, 1)
        }),
    )
    vi.stubGlobal('window', { scheduler: { postTask, yield: vi.fn() } })
    setTimeout(() => sequence.push('packet'), 0)
    const next = assembly()().then(() => sequence.push('terrain'))
    expect(postTask).toHaveBeenCalledWith(expect.any(Function), { priority: 'background' })
    await vi.advanceTimersByTimeAsync(1)
    await next
    expect(sequence).toEqual(['packet', 'terrain'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('continues via a timer if background tasks are being starved', async () => {
    vi.useFakeTimers()
    const postTask = vi.fn(() => new Promise<void>(() => {}))
    vi.stubGlobal('window', { scheduler: { postTask } })
    const resumed = vi.fn()
    const next = assembly()().then(resumed)
    await vi.advanceTimersByTimeAsync(1)
    expect(resumed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(50)
    await next
    expect(resumed).toHaveBeenCalledOnce()
  })

  it('uses a normal timer in a browser without the scheduling API', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('window', {})
    const next = assembly()()
    expect(vi.getTimerCount()).toBe(1)
    await vi.runAllTimersAsync()
    await next
  })
})
