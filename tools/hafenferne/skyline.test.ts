import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { buildings, edge, plant, reliefHeight } from '../../src/hafenferne/data'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { rhine } from '../../src/terrain/grid'
import { circuits } from '../../src/world/course'
import { rideCamera } from '../../src/world/rideCamera'

const assets = process.env.STROM_ASSETS
const course = circuits.city
const degrees = 180 / Math.PI

describe.skipIf(!assets)('skyline from the Landtag to the harbour crane', () => {
  const field = assets
    ? decodeField(gunzipSync(readFileSync(join(assets, 'terrain/rhine.bin'))))
    : undefined
  const terrain = groundSampler(field?.heights ?? new Int16Array(0), rhine)
  const surface = (x: number, z: number) => (x < edge ? reliefHeight(x, z) : terrain(x, z))
  const crowns = field ? plant(surface) : []

  // Highest elevation angle per degree to the right of the view, beyond 400 m.
  function skyline(s: number) {
    const { eye, target } = rideCamera(course, s, 'chase')
    const ahead = Math.atan2(target.z - eye.z, target.x - eye.x)
    const rise = new Float64Array(40).fill(-9)
    function add(x: number, z: number, top: number, half: number) {
      const d = Math.hypot(x - eye.x, z - eye.z)
      const right = (Math.atan2(z - eye.z, x - eye.x) - ahead) * degrees
      const angle = ((right + 540) % 360) - 180
      const spread = (half / d) * degrees
      for (let i = Math.max(0, Math.ceil(angle - spread)); i <= Math.min(39, angle + spread); i++)
        if (d > 400) rise[i] = Math.max(rise[i], Math.atan((top - eye.y) / d) * degrees)
    }
    for (const { x, y, z, height, width } of crowns) add(x, z, y + height, width / 2)
    for (const { ring, top } of buildings) for (const [x, z] of ring) add(x, z, top, 20)
    return rise
  }

  it('stands on the dry ground of the real terrain and meets its western edge', () => {
    // Only a few willows on the sand fall into the slightly wider modelled river.
    expect(crowns.length).toBeGreaterThan(0.95 * plant(() => 9).length)
    let gap = 0
    let count = 0
    for (let z = -300; z < 1900; z += 20) {
      const y = reliefHeight(edge, z)
      const beside = terrain(edge + 1, z)
      if (y < 3 || beside < 3) continue
      gap += Math.abs(y - beside)
      count++
    }
    expect(count).toBeGreaterThan(50)
    expect(gap / count).toBeLessThan(1)
  })

  it.each([1070, 1127, 1255])('closes the open horizon at %i m', (s) => {
    const right = [...skyline(s)].slice(20, 36)
    // DOM1 gives 0.3 to 1.8 degrees here, the model without this stage mostly less than zero.
    expect(right.filter((a) => a > 0.2).length).toBeGreaterThan(12)
    expect(Math.max(...right)).toBeGreaterThan(1)
    expect(Math.max(...right)).toBeLessThan(2.2)
  })
})
