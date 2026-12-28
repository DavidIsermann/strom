import { EventEmitter } from 'node:events'
import { afterEach, expect, it, vi } from 'vitest'

const { launch, giveWay } = vi.hoisted(() => ({ launch: vi.fn(), giveWay: vi.fn() }))
vi.mock('@playwright/test', () => ({ chromium: { launch } }))
vi.mock('../tools/rides/courtesy.mjs', () => ({ giveWay }))
import { launchReview } from '../tools/rides/review.mjs'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

it('keeps the hardware settings, watches until disconnect and refuses a busy Mac before launch', async () => {
  vi.stubEnv('SOFTWARE', undefined)
  vi.stubEnv('STROM_VULKAN', undefined)
  giveWay.mockRejectedValueOnce(Error('busy'))
  await expect(launchReview({})).rejects.toThrow('busy')
  expect(launch).not.toHaveBeenCalled()
  const stop = vi.fn()
  giveWay.mockResolvedValueOnce(stop)
  launch.mockResolvedValueOnce(new EventEmitter())
  const options = { channel: 'chrome', args: ['--use-angle=vulkan', '--mute-audio'] }
  const browser = await launchReview(options)
  expect(launch).toHaveBeenCalledExactlyOnceWith(options)
  expect(stop).not.toHaveBeenCalled()
  browser.emit('disconnected')
  expect(stop).toHaveBeenCalledOnce()
})

it('stops monitoring when a browser fails to start', async () => {
  vi.stubEnv('SOFTWARE', undefined)
  vi.stubEnv('STROM_VULKAN', undefined)
  const stop = vi.fn()
  giveWay.mockResolvedValueOnce(stop)
  launch.mockRejectedValueOnce(Error('missing'))
  await expect(launchReview({})).rejects.toThrow('missing')
  expect(stop).toHaveBeenCalledOnce()
})

it('makes a software-only inspection independent of the scene default', async () => {
  vi.stubEnv('SOFTWARE', '1')
  launch.mockResolvedValueOnce(new EventEmitter())
  await launchReview({
    args: [
      '--use-angle=vulkan',
      '--ignore-gpu-blocklist',
      '--enable-gpu',
      '--use-gl=egl',
      '--mute-audio',
    ],
  })
  expect(giveWay).not.toHaveBeenCalled()
  expect(launch).toHaveBeenCalledWith({
    args: [
      '--mute-audio',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-gpu-compositing',
    ],
  })
})

it('uses the requested backend also with the direct Chrome channel and keeps CPU-only requests on the CPU', async () => {
  const { graphicsArgs } = await import('../tools/rides/graphics.mjs')
  expect(graphicsArgs(undefined, {})).toEqual(['--enable-gpu'])
  expect(graphicsArgs(['--use-angle=gl', '--mute-audio'], { STROM_VULKAN: '1' })).toEqual([
    '--mute-audio',
    '--enable-gpu',
    '--use-angle=vulkan',
  ])
  expect(graphicsArgs(undefined, { SOFTWARE: '1', STROM_VULKAN: '1' })).toContain(
    '--use-angle=swiftshader',
  )
  expect(graphicsArgs(undefined, { SOFTWARE: '1', STROM_VULKAN: '1' })).not.toContain(
    '--use-angle=vulkan',
  )
})
