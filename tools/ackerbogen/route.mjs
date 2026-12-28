import { runnerImport } from 'vite'
import { resolve } from 'node:path'

async function read(path) {
  return (await runnerImport(resolve(path), { configFile: false, logLevel: 'error' })).module
}

const { circuits } = await read('src/world/course.ts')
const { rows, centre } = await read('src/landwege/tracks.ts')
const { lanes } = await read('src/landwege/sites.ts')
const { long } = circuits
const road = []
for (let s = 19400; s <= 24000; s++) {
  const { x, z, dx, dz } = long.at(s)
  road.push([x, z, dx, dz])
}
const paths = lanes
  .filter(([at]) => at > 19400 && at < 24000)
  .map((lane) => [
    lane[3],
    rows(long, () => 0, lane).map((row) => {
      const { x, z } = centre(row)
      return [x, z]
    }),
  ])
console.log(JSON.stringify({ road, paths }))
