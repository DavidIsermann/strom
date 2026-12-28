// Optional release check. All files are served in memory, without a listening socket.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, relative } from 'node:path'
import { chromium } from '@playwright/test'
import { build } from 'vite'

const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const materials = process.env.STROM_MATERIALS ?? join(homedir(), '.cache/strom-relief/materials')
const baseline = process.env.BASELINE
const plugins = () =>
  baseline
    ? [
        {
          name: 'memory-baseline',
          enforce: 'pre',
          load(id) {
            const path = relative(process.cwd(), id)
            if (!/^src\/(terrain|twin|fernrelief)\/[\w.]+\.ts$/.test(path)) return
            return execFileSync('git', ['show', baseline + ':' + path], { encoding: 'utf8' })
          },
        },
      ]
    : []
const built = await build({
  configFile: false,
  logLevel: 'error',
  plugins: plugins(),
  worker: { plugins },
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'src/terrain/probe.mjs', formats: ['es'] },
  },
})
const bundle = [built].flat()[0].output
const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true, headless: true })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (/^\/(terrain|facades|twin|fernrelief)\/[\w-]+\.(bin|webp)$/.test(path))
      return route.fulfill({ path: join(assets, path) })
    if (/^\/materials\/\w+\.jpg$/.test(path))
      return route.fulfill({ path: join(materials, path.slice('/materials/'.length)) })
    const file = bundle.find((f) => '/' + f.fileName === path)
    if (file) return route.fulfill({ contentType: 'text/javascript', body: file.code ?? file.source })
    return route.fulfill({ status: 404 })
  })
  await page.goto('http://localhost/')
  const url = '/' + bundle.find((f) => f.isEntry).fileName
  const cdp = await page.context().newCDPSession(page)
  async function bytes() {
    await cdp.send('HeapProfiler.collectGarbage')
    return (await cdp.send('Runtime.getHeapUsage')).backingStorageSize
  }
  for (const id of ['city', 'north', 'long']) {
    const probe = await page.evaluateHandle(
      async ([url, id]) => (await import(url)).setup(id),
      [url, id],
    )
    // Four photos at the start of this release's long course, plus horizon and detail.
    await page.waitForFunction((p) => p.stats().maps >= 6, probe)
    const before = await probe.evaluate((p) => p.stats())
    const loaded = await bytes()
    const hash = await probe.evaluate((p) => p.draw())
    const visible = await probe.evaluate((p) => p.stats())
    await probe.evaluate((p) => p.upload())
    const after = await probe.evaluate((p) => p.stats())
    const uploaded = await bytes()
    assert.equal(await probe.evaluate((p) => p.draw()), hash)
    assert.equal(before.height, after.height)
    assert.equal(after.gpuMaps, before.maps)
    if (!baseline) {
      assert.equal(after.data, 0)
      assert.equal(after.imagePixels, 0)
    }
    assert.deepEqual(await probe.evaluate((p) => p.dispose()), { geometries: 0, textures: 0 })
    await probe.dispose()
    console.log({ id, hash, before, visible, after, loaded, uploaded, disposed: await bytes() })
    assert.deepEqual(errors, [])
  }
} finally {
  await browser.close()
}
