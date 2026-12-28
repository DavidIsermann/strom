import { launchReview } from '../rides/review.mjs'
import { build } from 'vite'
import { mkdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const folder = join(homedir(), '.cache/strom-review/north-walks')
await mkdir(folder, { recursive: true })
const frames = [
  ['begegnung', 51, 90, 'chase'],
  ['golzheim', 32, 4.5, 'cockpit'],
  ['bank', 145, 18, 'cockpit'],
  ['nordpark', 431, 55, 'chase'],
  ['lauf', 24914, 52.3, 'cockpit'],
  ['wittlaer', 26267, 45, 'chase'],
  ['schwarzbach', 25701, 4, 'cockpit'],
  ['markt', 28082, 66, 'chase'],
  ['anleger', 28080, 67, 'cockpit'],
  ['pfalz', 28315, 5, 'chase'],
  ['faehrerweg', 28610, 175, 'cockpit'],
  ['faehre', 28633, 212, 'cockpit'],
]
const selected = process.argv.slice(2)
const shots = frames.filter(([name]) => !selected.length || selected.includes(name))
if (!shots.length) throw Error('Unknown view, choose from ' + frames.map(([name]) => name))

// Same world, cameras and postprocessing as the app. Supply only the clock
// and, on a standalone feature branch, the missing stage in the memory build.
const { output } = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'north-walks-review',
      enforce: 'pre',
      transform(src, id) {
        if (id.endsWith('/world/country.ts') && !src.includes('createNorthWalks('))
          return (
            "import { createNorthWalks } from '../north-walks'\n" +
            src.replace(
              'return stages',
              'stages.push(createNorthWalks(geography,ground))\n return stages',
            )
          )
        if (!id.endsWith('/world/renderer.ts')) return
        return src.replace('elapsed += dt', 'elapsed = window.seconds').replace(
          'const bike = new THREE.Group()',
          `
          const terrain = stages.find(s=>s.ground)
          if(!terrain.root.name.includes('DGM1')) throw Error('Long terrain assets missing')
          window.prime = (s,t) => {const p = course.at(s);terrain.update(p.x,p.z,t)}
          window.meeting = (t) => {
            const start = course.at(0)
            stages.find(s=>s.root.name==='Rheinradweg · Gegenverkehr').update(start.x,start.z,t)
          }
          const objects = new Set()
          stages.find(s=>s.root.name==='Nordrunde · Spaziergänge').root.traverse(o=>objects.add(o))
          const original = renderer.renderBufferDirect.bind(renderer)
          renderer.renderBufferDirect=(...args)=>{
            const info=renderer.info.render
            const calls=info.calls, tris=info.triangles
            original(...args)
            if(objects.has(args[4])) {
              window.cost.calls+=info.calls-calls
              window.cost.triangles+=info.triangles-tris
            }
          }
          const bike = new THREE.Group()
        `,
        )
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    target: 'es2022',
    rolldownOptions: { input: resolve('tools/north-walks/scene.js') },
  },
})
const browser = await launchReview({
  channel: 'chrome',
  headless: true,
  chromiumSandbox: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (err) => {
    console.error(err)
    process.exitCode = 1
  })
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) {
      console.error(m.text())
      process.exitCode = 1
    }
  })
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname.slice(1)
    if (!path)
      return route.fulfill({
        contentType: 'text/html',
        body: `<style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script type=module src="/${output.find((c) => c.isEntry).fileName}"></script>`,
      })
    const chunk = output.find((c) => c.fileName === path)
    if (chunk)
      return route.fulfill({ contentType: 'application/javascript', body: chunk.code ?? chunk.source })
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
  await page.evaluate(() => window.start())
  for (const frame of shots) {
    await page.evaluate(([, s, t]) => window.prime(s, t - 1), frame)
    await page.waitForLoadState('networkidle')
    const cost = await page.evaluate((frame) => window.draw(frame), frame)
    await page.screenshot({ path: join(folder, frame[0] + '.png') })
    console.log(frame[0], cost)
  }
  await page.evaluate(() => window.release())
  await page.close()
} finally {
  await browser.close()
}
