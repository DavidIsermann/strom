import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBridges } from '../../src/bridges'
import { createCity } from '../../src/city'
import { createLandmarks } from '../../src/landmarks'
import { loadTwin } from '../../src/twin'
import { circuits } from '../../src/world/course'
import { Path } from '../../src/world/path'
import { passages } from './passages'

const bicycle = { left: 0.85, right: 0.85, floor: 0.09, height: 2.2 }

describe('continuous ride clearance', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('finds a thin transformed post between nodes but lets a bridge pass overhead', () => {
    const path = new Path(
      [
        { x: 0, y: 2, z: 0 },
        { x: 8, y: 4, z: 0 },
      ],
      false,
    )
    const scene = new Group()
    const material = new MeshBasicMaterial()
    const post = new InstancedMesh(new BoxGeometry(0.04, 0.33, 0.06), material, 2)
    post.name = 'Stütze'
    post.setMatrixAt(0, new Matrix4().makeTranslation(3, 4, 0.4))
    post.setMatrixAt(1, new Matrix4().makeTranslation(4, 4, 4))
    post.position.x = 1
    const bridge = new Mesh(new BoxGeometry(2, 0.2, 15).toNonIndexed(), material)
    bridge.position.set(6, 6.3, 0)
    bridge.name = 'Brücke'
    scene.add(bridge, post)
    const inspect = passages(path, bicycle)
    expect(inspect(scene)).toEqual([{ name: 'Stütze', metres: [0] }])
    // Ceiling follows the gradient. This now hits on the uphill end only.
    bridge.position.y = 5.85
    expect(inspect(scene, (mesh) => mesh === bridge)).toEqual([{ name: 'Brücke', metres: [0] }])
    post.geometry.dispose()
    bridge.geometry.dispose()
    material.dispose()
  })

  for (const path of [circuits.city, circuits.north]) {
    it(path.title + ' – leaves the rider and cameras room on both sides of the Landtag', () => {
      const landmarks = createLandmarks()
      try {
        const inspect = passages(path, { left: 3.55, right: 2.55, floor: 0.03, height: 3.9 })
        expect(inspect(landmarks.root)).toEqual([])
        const landtag = landmarks.root.getObjectByName('Landtag NRW')!
        expect(passages(path, { left: 5, right: 5, floor: 0.03, height: 3.9 })(landtag)).toEqual([])
        // A regression at the original position must be observable, even when culled.
        landtag.position.set(-460.1, 6, 1228.9)
        const hit = passages(path, bicycle)(landtag)
        expect(hit[0].metres.some((d) => d >= 1064 && d <= 1112)).toBe(true)
      } finally {
        landmarks.dispose()
      }
    })
    it(
      path.title + ' – the city mesh and bridge structures clear a full lap',
      () => {
        const inspect = passages(path, bicycle)
        const city = createCity(path.geography)
        const bridges = createBridges(path.geography)
        try {
          expect(inspect(city.root)).toEqual([])
          expect(inspect(bridges.root)).toEqual([])
        } finally {
          city.dispose()
          bridges.dispose()
        }
      },
      20000,
    )
  }
  it.skipIf(!existsSync('public/twin/ufer.bin'))(
    'checks the actual optional riverfront survey meshes on both laps',
    async () => {
      vi.stubGlobal(
        'fetch',
        async (path: string) => new Response(new Uint8Array(await readFile('public' + path))),
      )
      vi.stubGlobal('createImageBitmap', async () => ({ width: 4096, height: 4096, close() {} }))
      const twin = await loadTwin()
      try {
        for (const path of [circuits.city, circuits.north])
          expect(passages(path, bicycle)(twin.root)).toEqual([])
      } finally {
        twin.dispose()
      }
    },
    12000,
  )
})
