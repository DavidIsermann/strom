import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const out = process.env.VERGE_OUT ?? join(homedir(), '.cache/strom-review/verge')
await mkdir(out, { recursive: true })
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  resolve: {
    dedupe: ['three'],
    alias: { '../../src/fernrelief': resolve(process.env.FERNRELIEF_SRC ?? 'src/fernrelief') },
  },
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    lib: { entry: 'tools/verge/scene.ts', name: 'probe', formats: ['es'] },
  },
})
const chunks = [built].flat()[0].output
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: process.env.CPU
    ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    : process.platform === 'linux'
      ? ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist']
      : [],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text())
    if (m.type() === 'log') console.log(m.text().slice(0, 2000))
  })
  await page.route('**/*', async (r) => {
    const url = new URL(r.request().url()).pathname
    if (url === '/')
      return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Verge</title>' })
    const chunk = chunks.find((c) => '/' + c.fileName === url)
    if (chunk) return r.fulfill({ contentType: 'text/javascript', body: chunk.code ?? chunk.source })
    if (/^\/(fernrelief|nordgruen|materials|terrain)\/[\w.-]+$/.test(url)) {
      try {
        return await r.fulfill({ path: join(assets, url) })
      } catch {}
    }
    return r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://verge.local/')
  await page.evaluate(async (url) => {
    window.probe = await import(url)
  }, '/' + chunks[0].fileName)
  if (process.env.AUDIT) {
    for (const id of ['city', 'north']) {
      const result = await page.evaluate(
        ([id, measure]) => probe.auditCity(id, measure),
        [id, !!process.env.MEASURE],
      )
      console.log(result)
      assert.ok(result.roots > 100000 && result.minimum > 0.48)
    }
  }
  await page.evaluate(([trees, aa]) => probe.setup(trees, aa), [!!process.env.TREES, !process.env.NO_AA])
  if (process.env.MEASURE) {
    const stats = await page.evaluate(() => window.measure())
    console.log(stats)
    assert.ok(stats.tris > 10000 && stats.tris < 65000)
  }
  if (process.env.AUDIT) {
    const audit = await page.evaluate(() => window.audit())
    console.log(audit)
    assert.ok(audit.roots > 750000)
    assert.equal(audit.invalid, 0)
  }
  const views = process.argv.slice(2)
  for (const name of views.length
    ? views
    : ['10000', '9340,1', '3610', '21200,-1,1', '25544', '28200']) {
    assert.match(name, /^\d+(?:\.\d+)?(?:,-?[01](?:,[01])?)?$/)
    await page.evaluate((args) => window.place(...args), name.split(',').map(Number))
    await page.waitForLoadState('networkidle')
    const { png, calls, triangles } = await page.evaluate(() => window.draw(2))
    if (process.env.MOTION && name === '25544') {
      const stats = await page.evaluate(() => window.approach(25544))
      console.log('Mean absolute RGB changes', stats)
      assert.ok(stats.mean > 0 && stats.peak < 2 * stats.mean)
    }
    if (name === '10000') {
      const stats = await page.evaluate(() => window.pixels())
      console.log(stats)
      assert.ok(stats.grass > 35000 && stats.motion > 1000)
      assert.equal(stats.flicker, 0)
      assert.equal(stats.streaming, 0)
      assert.equal(stats.road, 0)
      assert.equal(stats.alpha, 0)
    }
    assert.deepEqual(errors, [])
    console.log(name, calls, triangles)
    await writeFile(join(out, name + '.png'), Buffer.from(png, 'base64'))
  }
  await page.evaluate(() => window.dispose())
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
