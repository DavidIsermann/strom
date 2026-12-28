import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'

const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const course = JSON.parse(
  await readFile(
    process.env.HAVEL_COURSE ?? join(homedir(), '.cache/strom-review/berlin-data/course.json'),
    'utf8',
  ),
)
const { output } = [
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      target: 'es2022',
      lib: { entry: 'tools/havel-terrain/scene.mjs', formats: ['es'] },
    },
  }),
].flat()[0]
const browser = await launchReview({ channel: 'chrome', headless: true, chromiumSandbox: true })
try {
  const page = await browser.newPage()
  const errors = []
  let full = true
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (/^\/havel-terrain\/[\w-]+\.(bin|webp)$/.test(path) && full)
      return route.fulfill({ path: join(assets, path) })
    const file = output.find((f) => '/' + f.fileName === path)
    if (file) return route.fulfill({ contentType: 'text/javascript', body: file.code ?? file.source })
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
  })
  await page.goto('http://localhost/')
  const url = '/' + output.find((f) => f.isEntry).fileName
  for (full of [true, false]) {
    const model = await page.evaluateHandle(
      async ([url, course]) => (await import(url)).inspect(course),
      [url, course],
    )
    const summary = await model.evaluate((m) => m.summary)
    console.log(summary)
    assert.match(summary.name, full ? /DGM1/ : /Basismodell/)
    for (const distance of [2100, 10090, 10840, 11290, 16118, 19480]) {
      const { image, ...stats } = await model.evaluate(
        (m, args) => m.view(...args),
        [distance, !!process.env.HAVEL_CAPTURE],
      )
      if (image)
        await writeFile(
          join(process.env.HAVEL_CAPTURE, (full ? 'full' : 'base') + '-' + distance + '.png'),
          Buffer.from(image, 'base64'),
        )
      console.log(distance, stats)
      assert.ok(stats.calls > 0 && stats.triangles > 0)
      assert.deepEqual(errors, [])
    }
    assert.deepEqual(await model.evaluate((m) => m.end()), { geometries: 0, textures: 0 })
    await model.dispose()
  }
} finally {
  await browser.close()
}
