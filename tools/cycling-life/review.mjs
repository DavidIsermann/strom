import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const folder = join(homedir(), '.cache/strom-review/gegenverkehr')
await mkdir(folder, { recursive: true })
const scenes = process.argv.slice(2)
if (!scenes.length) scenes.push('studio', 'city', 'north', 'long')

// Load the actual game with a deterministic clock. Inject the stage only
// into the in-memory review build if the host hasn't integrated it yet.
const { output } = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'review-clock',
      enforce: 'pre',
      transform(src, id) {
        if (!id.endsWith('/world/renderer.ts')) return
        return (
          "import { createCyclingLife as reviewLife } from '../cycling-life'\n" +
          src
            .replace(
              'stages.push(createRiverLife(geography))',
              `
        stages.push(createRiverLife(geography))
        const traffic = stages.find(s=>s.root.name==='Rheinradweg · Gegenverkehr') ?? reviewLife(course,stages.find(s=>s.ground).ground)
        if(!stages.includes(traffic))stages.push(traffic)
        globalThis.prime=(start,t)=>{const p=course.at(start);traffic.update(p.x,p.z,t)}
        globalThis.traffic = traffic`,
            )
            .replace('elapsed += dt', 'elapsed = globalThis.seconds')
        )
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    rolldownOptions: { input: resolve('tools/cycling-life/scene.js') },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--enable-unsafe-swiftshader'],
})
let error = false
try {
  for (const name of scenes) {
    const studio = name === 'studio'
    const page = await browser.newPage({
      viewport: studio ? { width: 980, height: 940 } : { width: 1400, height: 840 },
    })
    page.on('pageerror', (err) => {
      console.error(err)
      error = true
    })
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('Failed to load resource')) {
        console.error(m.text())
        error = true
      }
    })
    await page.route('**/*', async (route) => {
      const path = new URL(route.request().url()).pathname.slice(1)
      if (!path)
        return route.fulfill({
          contentType: 'text/html',
          body: `<style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script type=module src="/${output.find((c) => c.isEntry).fileName}"></script>`,
        })
      const module = output.find((c) => c.fileName === path)
      if (module)
        return route.fulfill({
          contentType: 'application/javascript',
          body: module.code ?? module.source,
        })
      for (const root of [
        'public',
        join(homedir(), '.cache/strom-assets'),
        join(homedir(), '.cache/strom-relief'),
      ]) {
        const file = join(root, path)
        if ((await stat(file).catch(() => null))?.isFile()) return route.fulfill({ path: file })
      }
      return route.fulfill({ status: 404 })
    })
    await page.goto('http://strom.local/')
    const shots = await page.evaluate((scene) => window.start(scene), name)
    await page.waitForLoadState('networkidle')
    for (const shot of shots) {
      const stats = await page.evaluate((s) => window.draw(s), shot)
      await page.screenshot({ path: join(folder, name + '-' + shot[0] + '.png') })
      console.log(name, shot[0], stats)
    }
    await page.close()
  }
} finally {
  await browser.close()
}
if (error) process.exitCode = 1
