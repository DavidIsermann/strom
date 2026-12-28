import { expect, it, vi } from 'vitest'
import { family, gpuClients, monitor, rival } from '../tools/rides/courtesy.mjs'

const client = (pid, name, ...ns) => `+-o AGXDeviceUserClient  <class AGXDeviceUserClient, id 0x1>
    {
      "AppUsage" = (${ns.map((n) => `{"API"="Metal","lastSubmittedTime"=22,"accumulatedGPUTime"=${n}}`).join(',')})
      "IOUserClientCreator" = "pid ${pid}, ${name}"
    }
`

it('adds up every queue and client of a process', () => {
  const clients = gpuClients(
    client(63819, 'Google Chrome He', 5, 7) +
      client(425, 'WindowServer', 3) +
      client(63819, 'Google Chrome He', 1),
  )
  expect(clients.get(63819)).toEqual({ name: 'Google Chrome He', ns: 13 })
  expect(clients.get(425).ns).toBe(3)
})

it('finds nested children regardless of their order', () => {
  expect([...family('  30 20\n  20 10\n  10 1\n  40 1\n', 10)].sort()).toEqual([10, 20, 30])
})

it('only gives way to another busy browser', () => {
  const at = (chrome, test, server) =>
    gpuClients(
      client(1, 'Google Chrome He', chrome) +
        client(2, 'Google Chrome He', test) +
        client(3, 'WindowServer', server),
    )
  const own = new Set([2])
  const before = at(5e9, 0, 0)
  expect(rival(before, at(5e9 + 1.2e9, 1.3e9, 1.9e9), 2, own)).toMatchObject({ pid: 1, load: 600 })
  expect(rival(before, at(5e9 + 2e8, 1.3e9, 1.9e9), 2, own)).toBeNull()
  expect(rival(new Map(), at(5e9, 0, 0), 2, own)).toBeNull()
})

it('waits out one spike, interrupts once on two consecutive busy readings and stops sampling', async () => {
  vi.useFakeTimers()
  try {
    let n = 0
    const load = [0, 1, 1, 3, 5, 7]
    const read = () => ({
      at: n * 4000,
      gpu: gpuClients(client(12, 'Google Chrome He', load[n++] * 1e9)),
      own: new Set(),
    })
    const interrupt = vi.fn()
    const cleanup = await monitor(read, interrupt)
    await vi.advanceTimersByTimeAsync(12000)
    expect(n).toBe(4)
    expect(interrupt).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(25000)
    expect(n).toBe(5)
    expect(interrupt).toHaveBeenCalledExactlyOnceWith({ pid: 12, name: 'Google Chrome He', load: 500 })
    cleanup()
  } finally {
    vi.useRealTimers()
  }
})

it('never interrupts after teardown, even if a reading was already in flight', async () => {
  vi.useFakeTimers()
  try {
    const read = (i) => ({
      at: i * 4000,
      gpu: gpuClients(client(12, 'Google Chrome He', i * 2e9)),
      own: new Set(),
    })
    const last = Promise.withResolvers()
    const sample = vi
      .fn()
      .mockResolvedValueOnce(read(0))
      .mockResolvedValueOnce(read(1))
      .mockReturnValue(last.promise)
    const interrupt = vi.fn()
    const cleanup = await monitor(sample, interrupt)
    await vi.advanceTimersByTimeAsync(9500)
    expect(sample).toHaveBeenCalledTimes(3)
    cleanup()
    last.resolve(read(2))
    await vi.advanceTimersByTimeAsync(20000)
    expect(interrupt).not.toHaveBeenCalled()
    expect(sample).toHaveBeenCalledTimes(3)
  } finally {
    vi.useRealTimers()
  }
})
