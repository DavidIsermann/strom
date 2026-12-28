import { expect, it } from 'vitest'
import { initialMaps } from './initialMaps'

it('waits for the last batch, including normal maps that fall back on error', async () => {
  const { manager, ready } = initialMaps()
  manager.itemStart('sky')
  manager.itemEnd('sky')
  manager.itemStart('paving')
  manager.itemStart('normals')
  let loaded = false
  const gate = ready().then(() => {
    loaded = true
  })
  manager.itemEnd('paving')
  await Promise.resolve()
  expect(loaded).toBe(false)
  manager.itemError('normals')
  manager.itemEnd('normals')
  await gate
  expect(loaded).toBe(true)
})
it('prevents an old load from blocking a new route and always keeps the procedural fallback available', async () => {
  const a = initialMaps(),
    b = initialMaps()
  const controller = new AbortController()
  a.manager.itemStart('old')
  b.manager.itemStart('current')
  const old = a.ready(controller.signal)
  controller.abort()
  await expect(old).rejects.toMatchObject({ name: 'AbortError' })
  await expect(b.ready(undefined, 12)).resolves.toBeUndefined()
  a.manager.itemEnd('old')
  b.manager.itemEnd('current')
  await expect(a.ready(controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
})
