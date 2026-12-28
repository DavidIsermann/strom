import { progressiveTrees } from '../trees/progression'
import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4 } from 'three'
import type { Plant } from '../trees'
import { paintAtlas } from '../trees/atlas'
import { forms, grow, random } from '../trees/forms'
import { geometry, shrubDistanceScale, type Level } from '../trees/geometry'
import { rhine, treeTransitions } from '../trees/transitions'
import { treeMaterials } from '../trees/material'

const cell = (v: number) => Math.floor(v / 192)

const horizon = rhine.fade.end
const nearLimit = rhine.near.count
const middleLimit = rhine.middle.count

function specimen(plant: Plant) {
  const { x, z, kind, height } = plant
  const rand = random(Math.imul(x, 73856093) ^ Math.imul(z, 19349663))
  const variant = kind === 'bush' ? 3 : kind === 'poplar' ? 2 : rand() < 0.5 ? 0 : 1
  const angle = rand() * 2 * Math.PI
  const width = height * (0.84 + 0.3 * rand())
  const warmth = rand() ** 3
  const tint = new Color(0.89 + warmth * 0.43, 0.95 + 0.13 * rand(), 0.84 + 0.18 * rand())
  if (kind === 'poplar') tint.b += 0.14
  tint.multiplyScalar(0.84 + 0.27 * rand())
  const scale = kind === 'bush' ? shrubDistanceScale : 1
  return {
    plant,
    variant,
    width,
    c: width * Math.cos(angle),
    s: width * Math.sin(angle),
    tint,
    scale,
    d: 0,
  }
}

type Specimen = ReturnType<typeof specimen>
type Batch = {
  mesh: InstancedMesh
  level: Level
  slots: Specimen[]
  first: number
  end: number
}

export function renderTrees(plants: Plant[]) {
  const root = new Group()
  root.name = 'Nordrunde – Gehölze'
  if (plants.length === 0) {
    return {
      root,
      update(_x: number, _z: number, _timeSeconds: number) {},
      dispose() {
        root.removeFromParent()
      },
    }
  }

  const cells = new Map<number, Specimen[]>()
  const counts = forms.map(() => 0)
  for (const plant of plants) {
    const tree = specimen(plant)
    const key = cell(plant.x) * 65536 + cell(plant.z)
    const bucket = cells.get(key)
    if (bucket) bucket.push(tree)
    else cells.set(key, [tree])
    counts[tree.variant]++
  }
  const models = forms.map((_, i) => grow(i))
  const atlas = paintAtlas(models)
  const { material, depth, viewerTime, transition } = treeMaterials(atlas, rhine.fade)
  const bands = treeTransitions(transition, rhine.step * shrubDistanceScale, rhine.near, rhine.middle)
  const shape = progressiveTrees((i, level, layout) => geometry(models[i], i, level, layout))
  const batches: Batch[] = []
  function batch(variant: number, level: Level, capacity: number): Batch {
    const geo = shape(variant, level)
    const mesh = new InstancedMesh(geo, material, Math.min(counts[variant], capacity))
    mesh.name = `${forms[variant]}-${variant}-${level}`
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0, new Color())
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.castShadow = level === 'near'
    mesh.receiveShadow = level !== 'far'
    mesh.customDepthMaterial = depth
    mesh.count = 0
    mesh.visible = false
    root.add(mesh)
    const group = { mesh, level, slots: [], first: Infinity, end: 0 }
    batches.push(group)
    return group
  }
  const variants = counts.map((n, i) =>
    n
      ? {
          near: batch(i, 'near', nearLimit),
          middle: batch(i, 'middle', middleLimit),
          far: batch(i, 'far', n),
        }
      : null,
  )

  const matrix = new Matrix4()
  function submit(group: Batch, tree: Specimen) {
    const index = group.mesh.count++
    if (group.slots[index] === tree) return
    group.slots[index] = tree
    const { x, y, z, height } = tree.plant
    const c = group.level === 'far' ? tree.width : tree.c
    const s = group.level === 'far' ? 0 : tree.s
    matrix.set(c, 0, s, x, 0, height, 0, y, -s, 0, c, z, 0, 0, 0, 1)
    group.mesh.setMatrixAt(index, matrix)
    group.mesh.setColorAt(index, tree.tint)
    group.first = Math.min(group.first, index)
    group.end = index + 1
  }

  const local: Specimen[] = []
  let lastX = Infinity
  let lastZ = Infinity
  function update(x: number, z: number, timeSeconds: number) {
    viewerTime.set(x, z, timeSeconds)
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < rhine.step ** 2) return bands.update(x, z)
    lastX = x
    lastZ = z
    for (const group of batches) group.mesh.count = 0
    local.length = 0
    // Stable grid order keeps the billboard buffers unchanged until membership changes.
    for (let i = cell(x - horizon - rhine.step); i <= cell(x + horizon + rhine.step); i++) {
      for (let j = cell(z - horizon - rhine.step); j <= cell(z + horizon + rhine.step); j++) {
        const bucket = cells.get(i * 65536 + j)
        if (!bucket) continue
        for (const tree of bucket) {
          const d2 = ((tree.plant.x - x) ** 2 + (tree.plant.z - z) ** 2) * tree.scale ** 2
          if (d2 >= (horizon + rhine.step * tree.scale) ** 2) continue
          if (d2 >= bands.outer ** 2) submit(variants[tree.variant]!.far, tree)
          else {
            tree.d = Math.sqrt(d2)
            local.push(tree)
          }
        }
      }
    }
    // Same budgets and transition overlaps as src/trees, shared by every
    // cell and every species. Only the nearest 180 m need a distance sort.
    local.sort((a, b) => a.d - b.d)
    const { nearEnd, middleEnd, middleStart, farStart } = bands.select(local, x, z)
    for (const tree of local) {
      const group = variants[tree.variant]!
      if (tree.d < nearEnd) submit(group.near, tree)
      if (tree.d >= middleStart && tree.d < middleEnd) submit(group.middle, tree)
      if (tree.d >= farStart) submit(group.far, tree)
    }
    for (const group of batches) {
      const { mesh, first, end } = group
      mesh.visible = mesh.count > 0
      group.slots.length = mesh.count
      if (!end) continue
      for (const buffer of [mesh.instanceMatrix, mesh.instanceColor!]) {
        // A culled mesh may still have an upload pending from a previous update.
        const pending = buffer.updateRanges[0]
        const from = Math.min(first * buffer.itemSize, pending?.start ?? Infinity)
        const to = Math.max(end * buffer.itemSize, pending ? pending.start + pending.count : 0)
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(from, to - from)
        buffer.needsUpdate = true
      }
      mesh.computeBoundingSphere()
      group.first = Infinity
      group.end = 0
    }
  }

  function dispose() {
    root.removeFromParent()
    root.clear()
    cells.clear()
    local.length = 0
    for (const { mesh, slots } of batches) {
      slots.length = 0
      mesh.geometry.dispose()
      mesh.dispose()
    }
    material.dispose()
    depth.dispose()
    atlas.dispose()
  }

  return { root, update, dispose, atlas }
}
