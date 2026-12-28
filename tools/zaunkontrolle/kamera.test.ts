import { readFile, writeFile } from 'node:fs/promises'
import type { BufferGeometry } from 'three'
import { expect, it } from 'vitest'
import { band } from '../../src/gleisbogen/finish'
import { Cells } from '../../src/gleisbogen/mesh'
import { railway } from '../../src/gleisbogen/railway'
import { fenceAt, verge } from '../../src/gleisbogen/verge'
import { circuits } from '../../src/world/course'
import { offset, type XYZ } from '../../src/world/path'
import { groundFor } from '../encounters/ground'

const recording = process.env.ZAUN_AUFNAHME
const target = process.env.ZAUN_KAMERA

interface Recording {
  route: string
  fps: number
  viewport: { width: number; height: number }
  frames: { eye: number[]; aim: number[]; fov: number; shift: number[]; metres: number }[]
}

// Wires are the only parts of the railway in these colours, see railway.ts.
const wires = [0x423e38, 0x3c413b, 0x50504a]
const across = 13 // Scrub farther from the ride than this stands beyond the first tracks.
const reach = 220 // Metres around the ride. Farther parts are thinner than a pixel.

it.skipIf(!target || !recording)(
  'adds the fence, scrub and wires of the game to a recorded ride',
  async () => {
    const ride: Recording = JSON.parse(await readFile(recording!, 'utf8'))
    expect(ride.route).toBe('havel')
    const course = circuits.havel
    const ground = await groundFor(course)
    const flat = ({ x, y, z }: XYZ) => [x, y, z].map((v) => +v.toFixed(3))
    const eyes = ride.frames.filter((_, i) => i % 60 === 0).map((f) => f.eye)

    const quads: Record<string, number[][]> = {}
    function collect(cells: Cells, name: (v: number, paint: number, x: number, z: number) => string) {
      for (const batch of cells.batches.values()) {
        const { geometry }: { geometry: BufferGeometry } = batch.build()
        const { position, uv, color } = geometry.attributes
        // Batch stores every surface as four vertices of its own.
        for (let i = 0; i < position.count; i += 4) {
          const at = [0, 1, 2, 3].map((k) => [
            position.getX(i + k),
            position.getY(i + k),
            position.getZ(i + k),
          ])
          if (!eyes.some((e) => Math.hypot(e[0] - at[0][0], e[2] - at[0][2]) < reach)) continue
          const rgb = [color.getX(i), color.getY(i), color.getZ(i)].map((c) => Math.round(c * 255))
          const kind = name(
            uv.getY(i) * 1024,
            (rgb[0] << 16) | (rgb[1] << 8) | rgb[2],
            at[0][0],
            at[0][2],
          )
          ;(quads[kind] ??= []).push(at.flat().map((v) => +v.toFixed(3)))
        }
      }
    }
    const planted = new Cells()
    verge(planted, course, ground)
    collect(planted, (v, _, x, z) => {
      if (v >= band.grass[0]) return 'grass'
      if (v < band.scrub[0]) return 'fence'
      return course.project({ x, z }).separation < across ? 'scrub' : 'hedge'
    })
    // Batch keeps linear colours. Let it convert the reference colours as well.
    const sample = new Cells()
    for (const paint of wires)
      sample.at({ x: 0, y: 0, z: 0 }).bar({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 1, paint)
    const known = new Set<number>()
    for (const batch of sample.batches.values()) {
      const { color } = batch.build().geometry.attributes
      for (let i = 0; i < color.count; i++) {
        const rgb = [color.getX(i), color.getY(i), color.getZ(i)].map((c) => Math.round(c * 255))
        known.add((rgb[0] << 16) | (rgb[1] << 8) | rgb[2])
      }
    }
    const track = new Cells()
    railway(track, ground)
    collect(track, (_, paint) => (known.has(paint) ? 'wire' : 'rail'))
    for (const kind of ['fence', 'grass', 'scrub', 'hedge', 'wire', 'rail'])
      expect(quads[kind]?.length).toBeGreaterThan(50)

    const frames = ride.frames.map((f) => {
      const p = course.at(f.metres, 3.8)
      return { ...f, rider: flat(p), along: [p.dx, p.dz] }
    })
    const line: number[][] = []
    const last = ride.frames.at(-1)!.metres
    for (let s = ride.frames[0].metres - 10; s < last + 160; s += 2)
      // The fence stands on the edge of the embankment, 0.34 m below the crown of the road.
      line.push(flat(offset(course.at(s), fenceAt(s), -0.34)))
    await writeFile(
      target!,
      JSON.stringify({ fps: ride.fps, viewport: ride.viewport, frames, line, quads }),
    )
  },
)
