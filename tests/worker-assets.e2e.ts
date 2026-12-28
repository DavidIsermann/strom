import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { rhine } from '../src/terrain/grid'
import { enter, tryRoute } from './start'

const dist = process.env.STROM_DIST || 'dist'
const inputs = ['materials/sky.hdr', 'materials/sunset.hdr', 'terrain/rhine.bin']

test('loads the full height field and both HDR skies through workers under the launcher policy', async ({
  page,
}) => {
  test.skip(
    inputs.some((name) => !existsSync(join(dist, name))),
    'Requires the local terrain and skies',
  )
  test.setTimeout(75_000)
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname.slice(1)
    if (inputs.includes(path)) requests.push(path)
  })
  // A fast load on its own can also mean we fell back to the flat plain
  // or procedural sky. Inspect only the sizes of actual worker replies.
  await page.addInitScript(() => {
    window.Worker = class extends Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.addEventListener('message', ({ data }) => {
          if (data?.heights instanceof Int16Array && data?.rgba instanceof Uint8Array) {
            performance.mark('terrain', { detail: [data.heights.length, data.rgba.length] })
          }
          if (data?.data instanceof Uint16Array && data.header?.includes('RADIANCE')) {
            performance.mark('panorama', { detail: data.data.length })
          }
        })
      }
    }
  })
  const results = (name: string) =>
    page.evaluate(
      (key) =>
        performance.getEntriesByName(key, 'mark').map((entry) => (entry as PerformanceMark).detail),
      name,
    )
  await page.goto('/')
  await enter(page)
  expect(requests).toEqual([])
  await tryRoute(page)
  await expect(page.locator('main')).toHaveAttribute('data-world', 'ready', { timeout: 45_000 })
  expect(await results('terrain')).toEqual([
    [rhine.vertices, 4 * rhine.textureWidth * rhine.textureHeight],
  ])
  const size = 2048 * 1024 * 4
  await expect.poll(() => results('panorama')).toEqual([size])
  await page.getByRole('button', { name: 'Einstellungen', exact: true }).click()
  await page.getByRole('button', { name: 'Darstellung', exact: true }).click()
  await page.getByRole('button', { name: 'Abend', exact: true }).click()
  await expect.poll(() => results('panorama'), { timeout: 15_000 }).toEqual([size, size])
  expect(requests.sort()).toEqual([...inputs].sort())
  expect(errors).toEqual([])
})
