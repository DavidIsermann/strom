import { t } from '../i18n'
import type { OpenLink } from './link'

/** 32 characters without 0, O, 1 and I. */
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const CODE_LENGTH = 6

/** A fresh code for every joint ride. It only finds the other window and is not a password. */
export function newTabCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
}

/** Accepts what people type, or returns undefined if it cannot be a code. */
export function readTabCode(input: string) {
  const code = input.toUpperCase().replace(/[\s-]/g, '')
  return code.length === CODE_LENGTH && [...code].every((c) => alphabet.includes(c)) ? code : undefined
}

/** Connects windows of one browser profile under the same address, without any network. */
export function tabLink(input: string): OpenLink {
  const code = readTabCode(input)
  if (!code)
    throw new RangeError(
      t('Ungültiger Code für die gemeinsame Ausfahrt', 'Invalid code for riding together'),
    )
  return (on) => {
    const channel = new BroadcastChannel(`strom.ausfahrt.1.${code}`)
    let closed = false
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (!closed && typeof data === 'string') on.message(data)
    }
    // The caller holds the link before it hears about it.
    queueMicrotask(() => {
      if (!closed) on.open()
    })
    return {
      send(text) {
        if (!closed) channel.postMessage(text)
      },
      close() {
        closed = true
        channel.close()
      },
    }
  }
}
