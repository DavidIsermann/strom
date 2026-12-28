import { BufferGeometry, Float32BufferAttribute, Mesh, Texture, TextureLoader } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import * as northern from '../../src/long-course'
import { createNorthBridges } from '../../src/nordbruecken'
import { circuits } from '../../src/world/course'
import { createFallback } from '../../src/world/ground'
import { Path } from '../../src/world/path'
import { rider } from './inspection'
import { passages } from './passages'
import { buried } from './profile'

afterEach(() => vi.restoreAllMocks())

it('actually crosses below the Flughafenbrücke on both legs, including when culled', () => {
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture<HTMLImageElement>())
  const course = circuits.long
  const terrain = createFallback(course)
  const bridges = createNorthBridges(northern, terrain.ground)
  try {
    expect(passages(course, rider)(bridges.root)).toEqual([])
    const airport = bridges.root.getObjectByName('Flughafenbrücke')!
    // Raise the probe above the bottom chord. Neither the outbound nor
    // returning low road should disappear by projecting to a single XZ hit.
    const overhead = passages(course, { ...rider, height: 8 })(airport).flatMap((hit) => hit.metres)
    for (const { from, to } of northern.shared)
      expect(overhead.some((s) => from <= s && s <= to)).toBe(true)
  } finally {
    bridges.dispose()
    terrain.dispose()
  }
}, 15000)

it('locates both ends and the peak of a raised terrain triangle between nodes on a grade', () => {
  const path = new Path(
    [
      { x: 0, y: 0, z: 0 },
      { x: 8, y: 6, z: 0 },
    ],
    false,
  )
  const geometry = new BufferGeometry()
  // At z=0 the surface is at y=4 between x=2 and x=6.
  geometry.setAttribute('position', new Float32BufferAttribute([0, 2, -1, 8, 2, -1, 4, 2, 1], 3))
  const mesh = new Mesh(geometry)
  mesh.position.y = 2
  try {
    expect(buried(path, mesh, 1)).toEqual([{ from: 2.5, to: 5, peak: 2.5, height: 2.5 }])
  } finally {
    geometry.dispose()
  }
})
