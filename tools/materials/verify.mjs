import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'

const built = await build({
  configFile: false,
  logLevel: 'error',
  publicDir: false,
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'tools/materials/probe.mjs', formats: ['es'] },
  },
})
const bundle = [built].flat()[0].output
const browser = await launchReview({
  channel: process.env.CHROME ?? 'chrome',
  args: ['--enable-gpu'],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (/^\/quay\/[a-z-]+\.(?:webp|bin)$/.test(path))
      return route.fulfill({ path: resolve(process.env.STROM_ASSETS ?? 'public', '.' + path) })
    const file = bundle.find((f) => '/' + f.fileName === path)
    return file ? route.fulfill({ contentType: 'text/javascript', body: file.code }) : route.abort()
  })
  await page.goto('http://localhost/')
  const { allocations, metrics } = await page.evaluate(
    async (path) => (await import(path)).inspect(),
    '/' + bundle[0].fileName,
  )
  assert.deepEqual(errors, [])
  assert.equal(allocations.length, 12)
  for (const format of [0x93b0, 0x93d0, 0x8058, 0x8c43])
    assert.equal(
      allocations.filter((a) => a.format === format && a.levels === 12).length,
      3,
      'Format ' + format,
    )
  console.table(
    metrics
      .filter((m) => m.level === 0)
      .map((m) => ({ name: m.name, slot: m.slot, psnr: m.psnr.toFixed(2), rms: m.rms.toFixed(2) })),
  )
  for (const metric of metrics) {
    if (metric.level === 0) assert.ok(metric.high - metric.low > 32, JSON.stringify(metric))
    assert.ok(metric.psnr > 27, JSON.stringify(metric))
  }
  console.log('Checked', metrics.length, 'GPU comparisons')
} finally {
  await browser.close()
}
