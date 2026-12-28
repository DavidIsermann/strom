import {
  type BufferGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Texture,
  Vector3,
} from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { circuits } from '../../src/world/course'
import type { Stage } from '../../src/world/renderer'
import { draw, frame, look } from '../handelshafen/raster'
import { riverside } from '../handelshafen/scene'

vi.mock('../../src/trees/atlas', async (original) => ({
  ...(await original<typeof import('../../src/trees/atlas')>()),
  paintAtlas: () => new Texture(),
}))

const assets = process.env.STROM_ASSETS
const river = new Mesh(new PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new MeshBasicMaterial())
river.position.set(-1500, 0, 1000)

/** The part of the riprap mesh that belongs to the groyne outside the beach. */
function cut(mesh: Mesh<BufferGeometry>) {
  const { position } = mesh.geometry.attributes
  const all = [...mesh.geometry.index!.array]
  const inside = (n: number) =>
    position.getX(n) > -1093 && position.getX(n) < -1072 && position.getZ(n) < 1234
  const geometry = mesh.geometry.clone()
  geometry.setIndex(all.filter((_, i) => [0, 1, 2].every((k) => inside(all[i - (i % 3) + k]))))
  return new Mesh(geometry, mesh.material)
}

/** Enlarges the picture around a point, so that a thin line covers whole samples. */
function zoom(project: Matrix4, at: Vector3, factor: number) {
  const { x, y } = at.clone().applyMatrix4(project)
  return new Matrix4()
    .set(factor, 0, 0, -factor * x, 0, factor, 0, -factor * y, 0, 0, 1, 0, 0, 0, 0, 1)
    .multiply(project)
}

describe.skipIf(!assets).each(['city', 'north'] as const)('groyne in the complete scene, %s', (id) => {
  const course = circuits[id]
  let stages: Stage[] = []
  beforeAll(async () => {
    stages = await riverside(course, assets!)
  }, 60000)
  afterAll(() => {
    for (const s of stages) s.dispose()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('stays open to the rider', () => {
    const own = stages.find(({ root }) => root.name === 'Hafenmund')!
    const groyne = cut(own.root.children[0] as Mesh<BufferGeometry>)
    for (const s of [900, 1127, 1255, 1330, 1405, 1430]) {
      const p = course.at(s)
      for (const part of stages) part.update(p.x, p.z, 0, s)
      const project = zoom(look(course, s, 'chase'), new Vector3(-1083, 1, 1215), 6)
      const f = frame()
      draw(f, project, groyne)
      draw(f, project, river)
      const count = () => f.owner.reduce((sum, o) => sum + (o === 0 ? 1 : 0), 0)
      const alone = count()
      const hidden: string[] = []
      for (const part of stages) {
        if (part === own) continue
        const before = count()
        draw(f, project, part.root)
        if (count() < before) hidden.push(`${part.root.name} ${before - count()}`)
      }
      console.info(`${id} ${s} m: ${alone} -> ${count()} samples ${hidden.join(', ')}`)
      // Trees pass in front of it on the way. Foliage counts as opaque here.
      if ([900, 1255, 1405, 1430].includes(s)) expect(count() / alone).toBeGreaterThan(0.95)
    }
  }, 60000)
})
