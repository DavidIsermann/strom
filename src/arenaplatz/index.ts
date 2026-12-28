import { Group, Mesh, type Material, type BufferGeometry } from 'three'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { paths, type Ground } from './paths'
import { fittings, pavement, pavingTile, reach } from './material'
import { furniture, print, signs } from './furniture'
import { hedgerow, leaves, planting, plantReach } from './planting'

// The dike is nearly straight here. Project the quads onto its axis to
// draw one contiguous index range, with a conservative margin for width.
// Outside this range even the farthest textures have already faded in the shader.
const axis = (x: number, z: number) => Math.floor((-0.9 * x - 0.42 * z) / 16)
function windowAlongDike(geo: BufferGeometry, reach: number) {
  const indices = geo.index!,
    position = geo.getAttribute('position')
  const bins = new Map<number, number[]>()
  for (let i = 0; i < indices.count; i += 6) {
    const j = indices.getX(i)
    const n = axis(position.getX(j), position.getZ(j))
    let ids = bins.get(n)
    if (!ids) bins.set(n, (ids = []))
    for (let k = 0; k < 6; k++) ids.push(indices.getX(i + k))
  }
  const first = Math.min(...bins.keys()),
    last = Math.max(...bins.keys())
  const starts = [0]
  for (let i = first; i <= last; i++) {
    const ids = bins.get(i) ?? []
    indices.array.set(ids, starts[i - first])
    starts.push(starts[i - first] + ids.length)
  }
  const radius = Math.ceil((reach + 16) / 16)
  return (x: number, z: number) => {
    const at = axis(x, z) - first
    const a = starts[Math.max(0, at - radius)] ?? indices.count
    const b = starts[Math.min(starts.length - 1, at + radius + 1)] ?? 0
    geo.setDrawRange(a, Math.max(0, b - a))
    return b > a
  }
}

export function createArenaplatz(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Stockum · Arenaplatz und Baumschule'
  root.visible = false
  if (course.id !== 'long')
    return {
      root,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }

  const atlas = signs(),
    tile = pavingTile(),
    greenery = hedgerow()
  const paving = pavement(tile),
    plants = leaves(greenery)
  const { material: steel, dusk } = fittings(atlas)
  const roads = paths(course, ground),
    beds = planting(course, ground),
    fixtures = furniture(course, ground, beds.shade)
  const { shade, geo } = beds.shade.build()
  const batches: {
    mesh: Mesh
    limit: number
    counts?: number[]
    shadow: boolean
    select?: (x: number, z: number) => boolean
  }[] = []
  function add(
    name: string,
    geometry: BufferGeometry,
    material: Material,
    range: number,
    counts?: number[],
    shadow = false,
  ) {
    const mesh = new Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.name = 'Am Staad · ' + name
    mesh.visible = false
    geometry.computeBoundingBox()
    root.add(mesh)
    // The Stage receives the wheel position. The orbit and chase eye may
    // be several metres behind it when the last fragment finishes fading.
    batches.push({
      mesh,
      limit: (range + 12) ** 2,
      counts,
      shadow,
      select: !counts ? windowAlongDike(geometry, range) : undefined,
    })
  }
  add('Lohauser Deich, Messezufahrt und Sportpark', roads, paving, reach)
  for (const [name, builder] of [
    ['Fahrradstellplätze und Wegweiser', fixtures.close],
    ['Parkzugang', fixtures.park],
    ['Einfriedungen', fixtures.fields],
  ] as const) {
    const { geometry, counts } = builder.build()
    print(geometry)
    add(name, geometry, steel, reach, counts, builder === fixtures.close)
  }
  add('Wiesensaum und Junggehölz', beds.foliage, plants, plantReach)
  add('Bodenkontakt', geo, shade, 42)
  return {
    root,
    lamps: fixtures.park.lamps,
    setDusk(enabled) {
      dusk.value = enabled
    },
    update(x, z) {
      root.visible = false
      for (const { mesh, limit, counts, shadow, select } of batches) {
        const { min, max } = mesh.geometry.boundingBox!
        const distance = Math.max(0, min.x - x, x - max.x) ** 2 + Math.max(0, min.z - z, z - max.z) ** 2
        mesh.visible = distance < limit && (!select || select(x, z))
        if (!mesh.visible) continue
        root.visible = true
        mesh.castShadow = shadow && distance < 64 ** 2
        if (counts)
          mesh.geometry.setDrawRange(0, counts[distance < 58 ** 2 ? 2 : distance < 138 ** 2 ? 1 : 0])
      }
    },
    dispose() {
      if (!batches.length) return
      root.removeFromParent()
      root.visible = false
      root.clear()
      for (const { mesh } of batches) mesh.geometry.dispose()
      batches.length = 0
      for (const resource of [paving, steel, plants, tile, atlas, greenery, shade]) resource.dispose()
    },
  }
}
