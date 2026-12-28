// Export only geometry and protected views. Read the actual approach to 759.
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

async function read(path) {
  const entry = fileURLToPath(new URL('../../src/' + path + '.ts', import.meta.url))
  const { module } = await runnerImport(entry, { configFile: false, logLevel: 'error' })
  return module
}

const { circuits } = await read('world/course')
const { rideCamera } = await read('world/rideCamera')
const course = circuits.long
const reserved = []
for (const name of ['messe', 'kaiserswerth', 'krefeld', 'ferry']) {
  const sites = await read(name + '/index')
  reserved.push(...sites.exclusions, ...(sites.arenaView ?? []))
}
const cameras = []
for (let s = 0; s < course.length; s += 40) {
  const { eye, target } = rideCamera(course, s, 'chase')
  cameras.push([eye.x, eye.z, eye.y, target.x - eye.x, target.z - eye.z])
}
process.stdout.write(JSON.stringify({ ...course.geography, reserved, cameras }))
