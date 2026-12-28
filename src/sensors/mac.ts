import { t } from '../i18n'
import type { SensorConnection, SensorReading } from './index'
import { parseIndoorBikeData, parseHeartRateMeasurement, createCyclingPowerParser } from './measurements'

export type SensorPicker = (
  data: (d: SensorReading) => void,
  lost: () => void,
) => Promise<SensorConnection>
export type MacDevice = { id: string; name: string; services: number[]; rssi: number }
export type ScanState = {
  stage: 'permission' | 'search' | 'connecting'
  count: number
  devices: MacDevice[]
}
const url = '/local/ble/'
const noHelper = t(
  'Die Mac-Suche ist nicht erreichbar. Starte Strom über die lokale Startdatei.',
  'The Mac search cannot be reached. Start Strom through the local app.',
)
export async function offersMacScan() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return false
  try {
    const reply = await fetch(url + 'available', {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    })
    return (
      reply.ok && reply.headers.get('x-strom') === 'local-v1' && (await reply.json()).enabled === true
    )
  } catch {
    return false
  }
}
function send(path: string, body: object, signal: AbortSignal) {
  return fetch(url + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Strom-Ble': '1' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal,
    redirect: 'error',
  })
}

/** Start the helper on an explicit click. The caller owns a scan until it hands off a live connection. */
export function macScan(kind: 'trainer' | 'heart', report: (state: ScanState) => void) {
  const session = new AbortController()
  const { signal } = session
  const devices = new Map<string, MacDevice>()
  let selectedName = ''
  const parsePower = createCyclingPowerParser()
  let key = '',
    total = 0,
    connected = false,
    started = false,
    closed = false
  let stage: ScanState['stage'] = 'permission'
  let onData: (d: SensorReading) => void, onDisconnect: () => void
  let accept: (connection: SensorConnection) => void, reject: (err: Error) => void
  const connection = new Promise<SensorConnection>((ok, fail) => {
    accept = ok
    reject = fail
  })
  const update = () => report({ stage, count: total, devices: [...devices.values()] })
  const end = (message = t('Suche abgebrochen.', 'Search cancelled.')) => {
    if (closed) return
    closed = true
    session.abort()
    if (connected) onDisconnect()
    else reject(new Error(message))
  }
  async function select(id: string) {
    if (closed || !key || stage !== 'search' || !devices.has(id)) return
    stage = 'connecting'
    update()
    try {
      const reply = await send('select', { session: key, id }, signal)
      if (!reply.ok)
        end(
          t(
            'Die Auswahl ist abgelaufen. Starte die Suche noch einmal.',
            'The selection has expired. Start the search again.',
          ),
        )
    } catch {
      end(noHelper)
    }
  }
  function handle(line: string) {
    const event = JSON.parse(line)
    if (!event || closed) return
    switch (event.type) {
      case 'session':
        key = event.session
        break
      case 'state':
        if (event.state === 'poweredOn' && stage === 'permission') {
          stage = 'search'
          update()
        }
        if (event.state === 'poweredOff')
          end(
            t(
              'Schalte am Mac Bluetooth ein und starte die Suche erneut.',
              'Turn on Bluetooth on your Mac and start the search again.',
            ),
          )
        if (event.state === 'unauthorized')
          end(
            t(
              'macOS hat die Suche gesperrt. Erlaube der lokalen App Bluetooth unter „Datenschutz & Sicherheit“.',
              'macOS blocked the search. Allow Bluetooth for the local app under “Privacy & Security”.',
            ),
          )
        if (event.state === 'unsupported')
          end(t('Dieser Mac unterstützt Bluetooth LE nicht.', 'This Mac does not support Bluetooth LE.'))
        break
      case 'count':
        if (stage === 'search') {
          total = event.total
          update()
        }
        break
      case 'device':
        if (stage === 'search' && typeof event.id === 'string') {
          devices.set(event.id, event)
          update()
        }
        break
      case 'connected':
        if (connected || stage !== 'connecting') return
        connected = true
        selectedName = event.name
        accept({ name: event.name, protocol: event.protocol + ' · Mac', disconnect: async () => end() })
        break
      case 'data': {
        if (!connected || !Array.isArray(event.bytes)) return
        const packet = new DataView(Uint8Array.from(event.bytes).buffer)
        const reading =
          kind === 'heart'
            ? event.characteristic === 0x2a37
              ? parseHeartRateMeasurement(packet)
              : undefined
            : event.characteristic === 0x2ad2
              ? parseIndoorBikeData(packet, selectedName)
              : event.characteristic === 0x2a63
                ? parsePower(packet)
                : undefined
        if (reading) onData(reading)
        break
      }
      case 'error':
        end(String(event.message || noHelper))
        break
      case 'disconnected':
        end(t('Der Sensor hat die Verbindung beendet.', 'The sensor ended the connection.'))
        break
    }
  }
  async function listen() {
    try {
      const reply = await send('scan', { kind }, signal)
      if (reply.status === 409)
        return end(
          t(
            'Für diesen Sensor läuft schon eine Mac-Suche oder Verbindung. Schließe sie im anderen Fenster.',
            'A Mac search or connection for this sensor is already running. Close it in the other window.',
          ),
        )
      if (!reply.ok || !reply.body || !reply.headers.get('content-type')?.includes('ndjson'))
        return end(noHelper)
      const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      try {
        while (!closed) {
          const { value, done } = await reader.read()
          if (done) break
          const lines = (buffer + value).split('\n')
          buffer = lines.pop()!
          if (buffer.length > 8192) throw new Error('Invalid frame length')
          for (const line of lines) if (line) handle(line)
        }
      } finally {
        reader.releaseLock()
      }
      end(t('Die Suche wurde beendet. Versuche es erneut.', 'The search has ended. Try again.'))
    } catch {
      end(noHelper)
    }
  }
  const open: SensorPicker = (data, lost) => {
    if (started) throw Error(t('Diese Suche läuft bereits.', 'This search is already running.'))
    started = true
    onData = data
    onDisconnect = lost
    update()
    void listen()
    return connection
  }
  return {
    open,
    select,
    cancel: () => {
      if (started && !connected) end()
    },
  }
}
