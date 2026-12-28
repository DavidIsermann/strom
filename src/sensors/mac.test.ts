import { afterEach, expect, it, vi } from 'vitest'
import { macScan, type ScanState } from './mac'

afterEach(() => vi.unstubAllGlobals())

async function connectMac() {
  let stream!: ReadableStreamDefaultController<Uint8Array>
  const events = new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller
    },
  })
  // Several events can share one network chunk.
  const push = (...events: object[]) =>
    stream.enqueue(new TextEncoder().encode(events.map((e) => JSON.stringify(e) + '\n').join('')))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) =>
      path.endsWith('scan')
        ? new Response(events, { headers: { 'Content-Type': 'application/x-ndjson' } })
        : new Response('{}'),
    ),
  )
  let status: ScanState | undefined
  const picker = macScan('trainer', (s) => {
    status = s
  })
  const receive = vi.fn(),
    lost = vi.fn()
  const pending = picker.open(receive, lost)
  push({ type: 'session', session: 'test' })
  push({ type: 'state', state: 'poweredOn' })
  push({ type: 'device', id: '1', name: 'VANRYSEL-HT-Test' })
  await vi.waitFor(() => expect(status?.devices).toHaveLength(1))
  await picker.select('1')
  push({ type: 'connected', name: 'VANRYSEL-HT-Test', protocol: 'FTMS' })
  return { connection: await pending, push, receive, lost, close: () => stream.close() }
}

it('uses the connected peripheral name to parse VANRYSEL speed on the Mac bridge', async () => {
  const { connection, push, receive, lost, close } = await connectMac()
  expect(connection.reconnect).toBeUndefined()
  // The bridge has no way to write, so it never offers control.
  expect(connection.powerControl).toBeUndefined()
  push({
    type: 'data',
    characteristic: 0x2ad2,
    bytes: [64, 0, 150, 0, 2, 0, 12, 0, 0, 0, 0, 0, 28, 0, 232, 3],
  })
  await vi.waitFor(() => expect(receive.mock.calls).toEqual([[{ powerW: 2, speedKmh: 1.5 }]]))
  await connection.disconnect()
  close()
  expect(lost).toHaveBeenCalledOnce()
})

it('reports a loss once and drops measurements queued behind it', async () => {
  const { connection, push, receive, lost } = await connectMac()
  const data = (watts: number) => ({
    type: 'data',
    characteristic: 0x2ad2,
    bytes: [0x41, 0, watts, 0],
  })
  push(data(120), { type: 'disconnected' }, data(130), { type: 'error', message: 'late' })
  await vi.waitFor(() => expect(lost).toHaveBeenCalledOnce())
  await connection.disconnect()
  expect(receive.mock.calls).toEqual([[{ powerW: 120 }]])
  expect(lost).toHaveBeenCalledOnce()
})
