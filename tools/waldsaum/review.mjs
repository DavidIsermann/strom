import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const cache = join(homedir(), '.cache/strom-review')
const output = join(cache, 'waldsaum', process.env.BASE ? 'base' : 'dgm')
await mkdir(output, { recursive: true })
const data = JSON.parse(
  await readFile(process.env.COURSE || join(cache, 'berlin-data/course.json'), 'utf8'),
)
const terrain = process.env.TERRAIN_DIR || 'src/havel-terrain'
const forest = process.env.FOREST_DIR
const built = await build({
  configFile: false,
  logLevel: 'error',
  resolve: { dedupe: ['three'] },
  plugins: [
    {
      name: 'waldsaum-preview',
      resolveId(id) {
        if (id === 'terrain') return resolve(terrain, 'index.ts')
        if (id === 'profile') return resolve(terrain, 'road.ts')
        if (id === 'forest') return forest ? resolve(forest, 'index.ts') : '\0none'
      },
      load(id) {
        if (id === '\0none') return 'export const createGrunewald=null'
      },
    },
  ],
  build: {
    write: false,
    target: 'es2022',
    lib: { entry: 'tools/waldsaum/scene.mjs', name: 'testScene', formats: ['iife'] },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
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
      return r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Waldsaum</title>' })
    if (
      (!process.env.BASE && /^\/havel-terrain\/(grunewald-v1\.bin|sommer-v1\.webp)$/.test(url)) ||
      (process.env.HDR && /^\/materials\/(sky|sunset)\.hdr$/.test(url))
    )
      return r.fulfill({ path: join(homedir(), '.cache/strom-assets', url) })
    return r.fulfill({ status: 404, body: '' })
  })
  await page.goto('http://waldsaum.local/')
  await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }))
  await page.addScriptTag({
    content: [built].flat()[0].output.find((chunk) => chunk.type === 'chunk').code,
  })
  await page.evaluate(async (data) => {
    window.stage = await testScene.inspect(data)
  }, data)
  const names =
    process.argv.length > 2
      ? process.argv.slice(2)
      : [
          '385_24',
          '1840_42',
          '2688_34',
          '2763_29',
          '4877_41',
          '8279_31',
          '9924_-43',
          '13035_32',
          '15227_45',
        ]
  for (const key of names) {
    if (!/^[\w.\-]+$/.test(key)) throw Error(key)
    const image = await page.evaluate((key) => stage.render(key), key)
    if (errors.length) throw Error(errors.join('\n'))
    await writeFile(join(output, key + '.png'), Buffer.from(image.split(',')[1], 'base64'))
    console.log(key)
  }
  const left = await page.evaluate(() => stage.end())
  console.log('Resources released by Waldsaum', left)
  if (left.geometries < 1 || left.textures !== 2) throw Error('Freigabe der GPU-Ressourcen')
} finally {
  await browser.close()
}
