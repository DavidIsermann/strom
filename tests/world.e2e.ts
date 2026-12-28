import { expect, test } from '@playwright/test'
import { captureError } from '../tools/rides/diagnostics.mjs'
import { enter, startAt, tryRoute } from './start'

test('cancels a slow terrain request without starting a workout and rides only the final route', async ({
  page,
}) => {
  test.setTimeout(80000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const root = page.locator('main')
  let release!: () => void
  const blocked = new Promise<void>((open) => {
    release = open
  })
  await page.route('**/terrain/rhine.bin', async (route) => {
    await blocked
    await route.continue()
  })
  const loading = page.waitForRequest('**/terrain/rhine.bin')
  await page.goto('/')
  try {
    await expect(root).toHaveAttribute('data-world', 'idle')
    await expect(button('Hardware verbinden')).toBeEnabled()
    await enter(page)
    await tryRoute(page)
    await loading
    await expect(root).toHaveAttribute('data-world', 'loading')
    await expect(page.getByRole('status', { name: 'Rheinrunde wird geladen' })).toBeVisible()
    await expect(root).not.toHaveAttribute('data-phase', 'riding')
    await page.keyboard.press('Escape')
    await expect(root).toHaveAttribute('data-world', 'idle')
    await expect(button('Probefahrt')).toBeEnabled()
    await enter(page)
    await expect(button('Losfahren')).toBeEnabled()
    await button('Große Rheinschleife').click()
    await expect(button('Große Rheinschleife')).toHaveAttribute('aria-pressed', 'true')
    await button('Löricker Runde').click()
    await expect(button('Löricker Runde')).toHaveAttribute('aria-pressed', 'true')
    await tryRoute(page)
    await expect(page.getByRole('status', { name: 'Löricker Runde wird geladen' })).toBeVisible()
  } finally {
    release()
  }
  await expect(root).toHaveAttribute('data-scene', 'ready', { timeout: 35000 })
  await expect(page.locator('.assembly')).toHaveCount(0)
  await expect(page.locator('canvas.world')).toHaveCount(1)
  await expect(page.locator('canvas.world')).toHaveAttribute('aria-label', '3D-Fahrt · Löricker Runde')
  await expect(root).toHaveAttribute('data-phase', 'riding')
  await expect(page.locator('.location')).toContainText('Löricker Runde')
  expect(errors).toEqual([])
})

test('serves the real release through the local launcher on an isolated test origin', async ({
  request,
}) => {
  const index = await request.get('/')
  expect(index.ok()).toBe(true)
  expect(index.headers()['x-strom']).toBe('local-v1')
  expect(index.headers()['cache-control']).toContain('no-cache')
  expect(index.headers()['content-security-policy']).toContain("default-src 'self'")
  const main = (await index.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  expect(main).toBeTruthy()
  const script = await request.head(main!)
  expect(script.headers()['content-type']).toContain('javascript')
  expect(script.headers()['cache-control']).toContain('immutable')
  const same = await request.get(main!, { headers: { 'if-none-match': script.headers().etag } })
  expect(same.status()).toBe(304)
  const native = await request.get('/local/ble/status')
  expect(native.status()).toBe(503)
})

test('rebuilds the whole world on a fresh WebGL context without losing the workout', async ({
  page,
}) => {
  test.setTimeout(95000)
  const errors: Error[] = []
  page.on('pageerror', (err) => errors.push(err))
  const root = page.locator('main')
  const canvas = page.locator('canvas.world')
  const ready = async () => {
    await expect(root).toHaveAttribute('data-scene', 'ready', { timeout: 25000 })
    expect(
      await canvas.evaluate(
        (el: HTMLCanvasElement) =>
          el.width > 100 && el.height > 100 && el.getContext('webgl2')?.isContextLost() === false,
      ),
    ).toBe(true)
  }
  const interrupt = async () => {
    const old = await canvas.elementHandle()
    await old!.evaluate((el) => {
      const gl = (el as HTMLCanvasElement).getContext('webgl2')!
      gl.getExtension('WEBGL_lose_context')!.loseContext()
    })
    return () => expect.poll(() => old!.evaluate((el) => el.isConnected)).toBe(false)
  }
  await page.goto('/')
  await page.getByRole('button', { name: 'Probefahrt', exact: true }).click()
  await ready()
  const timer = page.locator('.metric.time .reading b')
  await expect(root).toHaveAttribute('data-phase', 'riding')
  await expect(timer).toHaveText(/:0[1-9]$/)
  const at = await timer.innerText()
  const replaced = await interrupt()
  await replaced()
  await ready()
  await expect(root).toHaveAttribute('data-phase', 'riding')
  await expect(timer).not.toHaveText(at)
  const retry = await interrupt()
  await expect(root).toHaveAttribute('data-scene', 'fallback')
  await expect(root).toHaveAttribute('data-phase', 'riding')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(root).toHaveAttribute('data-phase', 'paused')
  const paused = await timer.innerText()
  await page.getByRole('button', { name: 'Ansicht neu laden' }).click()
  await retry()
  await ready()
  await expect(root).toHaveAttribute('data-phase', 'paused')
  await expect(timer).toHaveText(paused)
  expect(errors).toEqual([])
})

test('draws the near portraits at the stadium in daylight and at dusk', async ({ page }) => {
  test.setTimeout(110_000)
  const errors: string[] = []
  page.on('console', (item) => captureError(errors, item))
  page.on('pageerror', (error) => errors.push(error.message))
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const main = page.locator('main')
  const time = page.getByRole('group', { name: 'Fahrzeit' }).locator('b')
  await page.goto('/')
  await enter(page)
  await click('Strecke')
  await page.getByRole('radio', { name: 'Große Rheinschleife' }).click()
  await startAt(page, /^Blick zur Arena /)
  await expect(main).toHaveAttribute('data-scene', 'ready', { timeout: 35_000 })
  await click('Tageslicht')
  await click('Abendlicht')
  await expect(page.getByRole('button', { name: 'Blaue Stunde', exact: true })).toBeVisible()
  await tryRoute(page)
  await expect(main).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
  await expect(time).toHaveText(/00:00:0[5-9]/, { timeout: 14_000 })
  await click('Pause')
  await expect(main).toHaveAttribute('data-phase', 'paused')
  expect(
    await page
      .locator('canvas.world')
      .evaluate((el) => (el as HTMLCanvasElement).getContext('webgl2')?.getError()),
  ).toBe(0)
  expect(errors).toEqual([])
})
