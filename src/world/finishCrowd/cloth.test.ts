import { setTimeout as pause } from 'node:timers/promises'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { type BufferGeometry, DataTexture, InstancedMesh } from 'three'
import type { MeshStandardMaterial, Object3D } from 'three'
import { beforeEach, expect, it, vi } from 'vitest'
import { cast } from './portraits.fixture'
import { circuits } from '../course'

const course = circuits.city
/** Everyone is present here, on the flat ground of the test too. */
const finish = 540
const floor = () => course.at(finish, 3.8).y

function wardrobe(root: Object3D) {
  const meshes = root.children.filter(
    (m): m is InstancedMesh => m instanceof InstancedMesh && m.geometry.hasAttribute('figureJoints'),
  )
  const map = (meshes[0].material as MeshStandardMaterial).map as DataTexture
  return { geometries: meshes.map((m) => m.geometry), map }
}
const cloth = ['position', 'color', 'figureJoints', 'uv', 'normal']
const parts = (g: BufferGeometry) => [...cloth.map((name) => g.getAttribute(name)), g.index!]

/** A page that has just been loaded and has no clothes yet. */
async function page() {
  vi.resetModules()
  const { createPeople } = await import('../../promenade-people')
  const { createFinishCrowd } = await import('./index')
  return { createPeople, createFinishCrowd }
}
function timed<T>(run: () => T) {
  const start = performance.now()
  const result = run()
  return { result, ms: performance.now() - start }
}
let load: Awaited<ReturnType<typeof page>>
beforeEach(async () => {
  load = await page()
})

it.each([true, false])('wears the clothes of the other people, portraits: %s', async (portraits) => {
  const faces = portraits ? cast() : undefined
  const people = load.createPeople([], faces)
  // WeakRef retains its target until the end of the current job. A finish can
  // be many minutes later, so only the people on the route should keep it alive.
  setFlagsFromString('--expose-gc')
  const collect = runInNewContext('gc') as () => void
  await pause(5)
  collect()
  const crowd = load.createFinishCrowd(course, floor, faces)
  expect(crowd.place(finish)).toHaveLength(8)
  const theirs = wardrobe(people.root),
    ours = wardrobe(crowd.root)
  expect(ours.geometries).toHaveLength(6)
  for (const [i, geometry] of ours.geometries.entries()) {
    const other = theirs.geometries[i]
    for (const [k, part] of parts(geometry).entries()) {
      expect(part.array).toBe(parts(other)[k].array)
      // The renderer keeps one buffer per attribute and frees it with the geometry.
      expect(part).not.toBe(parts(other)[k])
    }
    expect(geometry.getAttribute('personInfo').array).not.toBe(other.getAttribute('personInfo').array)
  }
  expect(ours.map.image.data).toBe(theirs.map.image.data)
  expect(ours.map.source).not.toBe(theirs.map.source)
  expect(ours.map).toMatchObject({
    generateMipmaps: theirs.map.generateMipmaps,
    magFilter: theirs.map.magFilter,
    minFilter: theirs.map.minFilter,
  })
  crowd.dispose()
  people.dispose()
})

it('frees its own graphics memory only, and all of it', () => {
  const faces = cast()
  const people = load.createPeople([], faces)
  const crowd = load.createFinishCrowd(course, floor, faces)
  const watch = (root: Object3D) => {
    const freed = vi.fn()
    const { geometries, map } = wardrobe(root)
    for (const item of [...geometries, map]) item.addEventListener('dispose', freed)
    return freed
  }
  const ours = watch(crowd.root),
    theirs = watch(people.root)
  crowd.place(finish)
  // The placeholders go before the clothes arrive.
  expect(ours).toHaveBeenCalledTimes(7)
  crowd.place(null)
  expect(ours).toHaveBeenCalledTimes(14)
  crowd.place(finish)
  crowd.dispose()
  expect(ours).toHaveBeenCalledTimes(21)
  expect(theirs).not.toHaveBeenCalled()
  people.dispose()
  expect(theirs).toHaveBeenCalledTimes(8)
})

it('keeps no clothes once the world is gone', async () => {
  setFlagsFromString('--expose-gc')
  const collect = runInNewContext('gc') as () => void
  function visit() {
    const people = load.createPeople([])
    const crowd = load.createFinishCrowd(course, floor)
    crowd.place(finish)
    const { geometries, map } = wardrobe(crowd.root)
    const kept = [...geometries.flatMap(parts).map((p) => p.array), map.image.data as Uint8Array]
    const refs = kept.map((array) => new WeakRef<object>(array))
    crowd.dispose()
    people.dispose()
    return refs
  }
  const refs = visit()
  for (let i = 0; i < 20 && refs.some((ref) => ref.deref()); i++) {
    await pause(5)
    collect()
  }
  expect(refs.filter((ref) => ref.deref())).toHaveLength(0)
})

it('measures the first finish with and without other people', { timeout: 20_000 }, async () => {
  const alone: number[] = [],
    shared: number[] = []
  for (let i = 0; i < 5; i++) {
    for (const others of [false, true]) {
      const { createPeople, createFinishCrowd } = await page()
      const faces = cast()
      const people = others ? createPeople([], faces) : undefined
      const crowd = createFinishCrowd(course, floor, faces)
      const { result, ms } = timed(() => crowd.place(finish))
      expect(result).toHaveLength(8)
      ;(others ? shared : alone).push(ms)
      crowd.dispose()
      people?.dispose()
    }
  }
  const list = (times: number[]) => times.map((ms) => ms.toFixed(1)).join(', ')
  console.info(`Erstes Ziel allein ${list(alone)} ms, nach dem übrigen Publikum ${list(shared)} ms`)
  expect(Math.min(...shared)).toBeLessThan(Math.min(...alone) / 5)
})
