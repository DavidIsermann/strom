import { execFileSync } from 'node:child_process'
import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { homedir } from 'node:os'
const cache = resolve(homedir(), '.cache/strom-review')
const output = resolve(cache, 'karlsberg')
const data = resolve(cache, 'berlin-data')
const grid = JSON.parse(
  execFileSync(
    process.env.PYTHON || resolve(data, 'env/bin/python'),
    ['tools/karlsberg/survey.py', data, '--preview'],
    { maxBuffer: 2 ** 21 },
  ),
)
mkdirSync(output, { recursive: true })
const materials = process.env.STROM_MATERIALS || 'public/materials'
const shots = [
  ['climb', 11182, [-3540, 62, 1325], 49.5],
  ['middle', 11064, [-3616.85, 72, 1314.08], 18],
  ['cafe', [-3588, 51, 1346], [-3610, 50.4, 1338], 28],
  ['blue', 11212, [-3616.85, 71, 1314.08], 31, 'dusk'],
  ['road', 11166, [-3616.85, 71, 1314.08], 49.5],
  ['front', 11337, [-3616.85, 72, 1314.08], 38],
  ['gate', [-3582, 50.5, 1294], [-3616.85, 57, 1314.08], 29],
  ['side', 11272, [-3616.85, 71, 1314.08], 40],
  ['garden', [-3575, 50.9, 1349], [-3616, 54, 1320], 24],
  ['top', [-3500, 81, 1330], [-3616.85, 86.5, 1314.08], 20],
  ['dusk', 11310, [-3616.85, 70, 1314.08], 41, 'dusk'],
  ['far', [-3180, 101, 1760], [-3616.85, 72, 1314.08], 8],
  ['sunset', 11175, [-3616.85, 70, 1314.08], 25, 'sunset'],
  ['havel', [-3689, 56, 1363], [-3616.85, 72, 1314.08], 40],
]
const result = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    lib: { entry: resolve('tools/karlsberg/view.js'), formats: ['iife'], name: 'Model' },
    write: false,
  },
})
const files = (Array.isArray(result) ? result[0] : result).output
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 855 } })
  page.on('console', (m) => {
    if (!m.text().includes('404')) console.log(m.text())
  })
  page.on('pageerror', (err) => {
    console.error(err)
    process.exitCode = 1
  })
  await page.route('**/*', (r) =>
    r.fulfill({
      status: r.request().resourceType() === 'document' ? 200 : 404,
      contentType: 'text/html',
      body: '<!DOCTYPE html><body></body>',
    }),
  )
  await page.route('**/materials/*.hdr', (r) => {
    const file = resolve(materials, new URL(r.request().url()).pathname.split('/').pop())
    return existsSync(file) ? r.fulfill({ path: file }) : r.fulfill({ status: 404 })
  })
  await page.goto('http://karlsberg.test/')
  await page.addScriptTag({ content: files.find((f) => f.type === 'chunk').code })
  await page.evaluate(
    async ([course, grid]) => {
      window.shot = await Model.render(course, grid)
    },
    [JSON.parse(readFileSync(resolve(cache, 'berlin-data/course.json'))), grid],
  )
  for (const shot of shots.sort((a, b) => Number(!!a[4]) - Number(!!b[4]))) {
    if (process.argv.length > 2 && !process.argv.includes(shot[0])) continue
    const png = await page.evaluate((s) => window.shot(s), shot)
    writeFileSync(resolve(output, shot[0] + '.png'), Buffer.from(png.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
