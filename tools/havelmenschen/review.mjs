import { launchReview } from '../rides/review.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'

const output = join(homedir(), '.cache/strom-review/havelmenschen')
const data = process.env.BERLIN_DATA || join(homedir(), '.cache/strom-review/berlin-data')
const assets = process.env.STROM_ASSETS || join(homedir(), '.cache/strom-assets')
await mkdir(output, { recursive: true })
const bundled = await build({
  configFile: false,
  logLevel: 'error',
  resolve: {
    dedupe: ['three'],
    alias: {
      waldgrund: resolve(process.env.WALDGRUND_DIR || 'src/waldgrund', 'index.ts'),
      schmetterling: resolve(process.env.SCHMETTERLING_DIR || 'src/schmetterling', 'index.ts'),
      gleisbogen: resolve(process.env.GLEISBOGEN_DIR || 'src/gleisbogen', 'index.ts'),
      avus: resolve(process.env.AVUS_DIR || 'src/avus', 'index.ts'),
      eichkamp: resolve(process.env.EICHKAMP_DIR || 'src/eichkamp', 'index.ts'),
      havelbruecken: resolve(process.env.HAVELBRUECKEN_DIR || 'src/havelbruecken', 'index.ts'),
    },
  },
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'tools/havelmenschen/scene.mjs', name: 'testScene', formats: ['iife'] },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  for (const mode of (process.env.MODES || 'dgm,base').split(',')) {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text())
      if (m.type() === 'log') console.log(m.text())
    })
    await page.route('**/*', (r) => {
      const url = new URL(r.request().url()).pathname
      if (url === '/')
        return r.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><title>Havelmenschen</title>',
        })
      if (
        mode === 'dgm' &&
        /^\/(portraits\/heads\.bin|havel-terrain\/(grunewald-v1\.bin|sommer-v1\.webp)|havelstadt\/stadt\.bin|materials\/(sky|sunset)\.hdr)$/.test(
          url,
        )
      )
        return r.fulfill({ path: join(assets, url) })
      return r.fulfill({ status: 404, body: '' })
    })
    await page.goto('http://havelmenschen.local/')
    await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }))
    await page.addScriptTag({ content: [bundled].flat()[0].output.find((c) => c.type === 'chunk').code })
    const lamps = JSON.parse(
      await readFile(join(data, mode === 'dgm' ? 'lights.json' : 'lights-fallback.json'), 'utf8'),
    ).map(({ x, z }) => ({ x, z, radius: 0.45 }))
    await page.evaluate(
      async ({ mode, lamps }) => {
        window.stage = await testScene.inspect(mode, lamps)
      },
      { mode, lamps },
    )
    const shots =
      process.argv.length > 2
        ? process.argv.slice(2)
        : [
            '1965_0_3_31',
            '4302_1_5_38',
            '390.86_5_4_36',
            '-9936_3_3_15',
            '11330_0_10_26',
            '18885_3_6_36',
            '22104_3_5_33',
          ]
    for (const key of shots) {
      if (!/^[\w.\-]+$/.test(key)) throw Error(key)
      const image = await page.evaluate((key) => stage.render(key), key)
      if (errors.length) throw Error(errors.join('\n'))
      await writeFile(
        join(output, mode + '-' + key + '.png'),
        Buffer.from(image.split(',')[1], 'base64'),
      )
      console.log(mode, key)
    }
    console.log('Released by stage', await page.evaluate(() => stage.end()))
    await page.close()
  }
} finally {
  await browser.close()
}
