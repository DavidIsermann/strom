import { afterEach, expect, it, vi } from 'vitest'
import { standardBike } from '../training/profile'
import { JointRide, newTabCode, readTabCode, tabLink, type OwnPosition } from './index'

// Real channels of the runtime, with real delivery between them.
const open: JointRide[] = []
function window(alias: string, distanceM: number) {
  const own: OwnPosition = { route: 'city', distanceM, speedMps: 0, phase: 'ready', leg: 0 }
  const joint = new JointRide(() => own)
  open.push(joint)
  const me = { alias, rider: standardBike }
  return {
    joint,
    host: (code: string) => joint.host(tabLink(code), me),
    join: (code: string) => joint.join(tabLink(code), me),
    status: () => joint.getState().status,
  }
}
afterEach(() => {
  for (const joint of open.splice(0)) joint.leave()
  vi.unstubAllGlobals()
})

it('creates short codes and reads them as people type them', () => {
  const codes = Array.from({ length: 200 }, newTabCode)
  expect(new Set(codes).size).toBe(200)
  for (const code of codes) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/)
  expect(readTabCode(' ab3-d ef')).toBe('AB3DEF')
  for (const wrong of ['', 'ABC', 'ABCDEFG', 'ABCDE0', 'ABCDEI'])
    expect(readTabCode(wrong)).toBeUndefined()
  expect(() => tabLink('ABC')).toThrow(RangeError)
})

it('opens no channel until the link is used', () => {
  const channel = vi.fn()
  vi.stubGlobal('BroadcastChannel', channel)
  tabLink(newTabCode())
  new JointRide(() => ({ route: 'city', distanceM: 0, speedMps: 0, phase: 'ready', leg: 0 }))
  expect(channel).not.toHaveBeenCalled()
})

it('connects two windows, refuses the third and delivers the farewell', async () => {
  const code = newTabCode()
  const [anna, ben, carl, dora] = [
    window('EISVOGEL 27', 100),
    window('MILAN 11', 150),
    window('REIHER 50', 0),
    window('KRANICH 33', 0),
  ]
  dora.host(newTabCode())
  anna.host(code)
  await vi.waitFor(() => expect(anna.status()).toBe('waiting'))
  ben.join(code.toLowerCase())
  await vi.waitFor(() => expect([anna.status(), ben.status()]).toEqual(['together', 'together']))
  await vi.waitFor(() => expect(anna.joint.marker()?.gapM).toBeCloseTo(50))
  carl.join(code)
  await vi.waitFor(() => expect(carl.status()).toBe('full'))
  expect([anna.status(), ben.status(), dora.status()]).toEqual(['together', 'together', 'waiting'])
  ben.joint.leave()
  await vi.waitFor(() => expect(anna.status()).toBe('waiting'))
  carl.join(code)
  await vi.waitFor(() => expect(anna.joint.getState().companion?.alias).toBe('REIHER 50'))
  anna.joint.leave()
  await vi.waitFor(() => expect(carl.status()).toBe('ended'))
})

it('drops anything that is not text and stays silent once closed', async () => {
  const code = newTabCode()
  const on = { open: vi.fn(), message: vi.fn(), lost: vi.fn() }
  const link = tabLink(code)(on)
  expect(on.open).not.toHaveBeenCalled()
  const other = new BroadcastChannel(`strom.ausfahrt.1.${code}`)
  other.postMessage({ v: 1 })
  other.postMessage('text')
  await vi.waitFor(() => expect(on.message.mock.calls).toEqual([['text']]))
  link.close()
  expect(() => link.send('late')).not.toThrow()
  other.close()
  const unopened = { ...on, open: vi.fn() }
  tabLink(code)(unopened).close()
  await Promise.resolve()
  expect(unopened.open).not.toHaveBeenCalled()
})
