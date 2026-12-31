import { LoadingManager } from 'three'
import { expect, it, vi } from 'vitest'
import * as portraits from '../portraits'
import { assembly } from './assembly'
import { circuits } from './course'
import { cast } from './finishCrowd/portraits.fixture'
import { seentour } from './seentour'

it('releases portraits when the rider leaves during Seentour assembly', async () => {
  const faces = cast()
  const released = faces.flatMap(({ geometry, map }) => [
    vi.spyOn(geometry, 'dispose'),
    vi.spyOn(map, 'dispose'),
  ])
  const loading = vi.spyOn(portraits, 'loadPortraits').mockResolvedValue(faces)
  try {
    const controller = new AbortController()
    const { signal } = controller
    const step = assembly(signal, () => controller.abort())
    await expect(
      seentour(circuits.seentour, new LoadingManager(), step, undefined, undefined, undefined, signal),
    ).rejects.toBe(signal.reason)
    expect(loading).toHaveBeenCalledWith(signal)
    for (const dispose of released) expect(dispose).toHaveBeenCalledOnce()
  } finally {
    loading.mockRestore()
  }
})
