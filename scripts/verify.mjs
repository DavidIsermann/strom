import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

// Use the same staged public tree on both machines. No download, no BLE
// device and no persistent copy of an expanded route from this verification.
const cwd = fileURLToPath(new URL('../', import.meta.url))
const assets = join(cwd, 'public')

function invoke(args, env = process.env) {
  const child = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit' })
  if (child.error) throw child.error
  return child.status ?? 1
}

async function verify() {
  const check = invoke(['scripts/assets.mjs', 'check'])
  if (check !== 0) return check
  const temp = await mkdtemp(join(tmpdir(), 'strom-verify-'))
  try {
    const route = join(temp, 'course.json')
    const { module } = await runnerImport(join(cwd, 'src/long-course/index.ts'), {
      configFile: false,
      logLevel: 'error',
    })
    await writeFile(route, JSON.stringify(module))
    const berlin = join(temp, 'berlin')
    await mkdir(berlin)
    const { module: havel } = await runnerImport(join(cwd, 'src/havel-course/index.ts'), {
      configFile: false,
      logLevel: 'error',
    })
    const havelFile = join(berlin, 'course.json')
    await writeFile(havelFile, JSON.stringify(havel))
    const water = invoke(['tools/havelwind/masks.mjs', berlin], {
      ...process.env,
      STROM_ASSETS: assets,
      BERLIN_DATA: berlin,
    })
    if (water !== 0) return water
    return invoke(['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], {
      ...process.env,
      STROM_ASSETS: assets,
      HAVEL_COURSE: havelFile,
      AVUS_DGM: join(assets, 'havel-terrain/grunewald-v1.bin'),
      GRUNEWALD_ROUTE: havelFile,
      TERRAIN_DIR: join(cwd, 'src/havel-terrain'),
      HAVELWIND_WATER: berlin,
      BERLIN_DATA: berlin,
      STROM_BERLIN_CACHE: berlin,
      STROM_MATERIALS: join(assets, 'materials'),
      FERNRELIEF_CACHE: join(assets, 'fernrelief'),
      NORTH_ASSETS: assets,
      PORTRAITS_CACHE: join(assets, 'portraits'),
      STROM_TWIN_TEST: join(assets, 'facades', 'ufer.bin'),
      NORDGRUEN_COURSE: route,
      NORDGRUEN_GROVES: join(assets, 'nordgruen', 'groves.csv'),
      COURSE: join(cwd, 'src/long-course'),
      STROM_FALLBACK: '1',
      STROM_ENDURANCE: '1',
      MARINA_TERRAIN: '1',
    })
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}
process.exitCode = await verify()
