import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Texture } from 'three'
import { paintAtlas } from '../trees/atlas'
import { forms, grow, random } from '../trees/forms'
import { geometry, type Level } from '../trees/geometry'
import { port, treeTransitions } from '../trees/transitions'
import { progressiveTrees } from '../trees/progression'
import { treeMaterials } from '../trees/material'
import type { Ground } from './geometry'

/** Height and crown diameter in metres. */
export type Grove = [x: number, z: number, height: number, crown: number]

// Positions, heights and crowns from DOM1 minus DGM1, each crown taken as a disc
// of the same area. Exceptions are listed in the README.
/** Roadside trees standing on their own. */
export const avenue: Grove[] = [
  [-7966, -12796, 16, 13],
  [-7934, -12776, 9.8, 5.3],
  [-7921, -12755, 8.3, 5.4],
  [-7916, -12746, 8.7, 6.4],
  [-7907, -12738, 9.6, 6.3],
  [-7901, -12727, 9.1, 5.8],
  [-7894, -12715, 8.8, 5.8],
  [-7887, -12707, 9.7, 6.2],
  [-7909, -12760, 8.1, 3.4],
  [-7895, -12738, 10.6, 5.8],
  [-7890, -12731, 9.8, 6.6],
  [-7884, -12724, 9.2, 4.4],
  [-7924, -12789, 5.8, 2.4],
]
/** The overgrown sewage works in the hollow between Floßstraße and the junction. */
export const thicket: Grove[] = [
  [-8036, -12913, 15.6, 14.8],
  [-8036, -12892, 11.8, 11.1],
  [-8013, -12887, 14.3, 11.9],
  [-8031, -12885, 13, 11.4],
  [-8003, -12882, 15.3, 11.2],
  [-8036, -12878, 13.6, 12.9],
  [-8024, -12878, 10, 7.5],
  [-7998, -12876, 17, 6],
  [-7986, -12873, 11.9, 11.3],
  [-8024, -12871, 12.3, 11.7],
  [-8035, -12871, 15.3, 9.3],
  [-7998, -12867, 12.4, 5],
  [-7988, -12866, 10.7, 5],
  [-8033, -12861, 11.9, 6.8],
  [-8026, -12861, 10.8, 7],
  [-8034, -12852, 12.6, 12],
  [-8040, -12849, 11.1, 5.9],
  [-8019, -12829, 8.4, 6.2],
  [-8077, -12934, 10.4, 9.9],
  [-8093, -12920, 11.2, 10.6],
  [-8083, -12924, 9.9, 7.8],
  [-8096, -12911, 9.4, 7.6],
  [-8073, -12923, 8.9, 8.5],
  [-8108, -12940, 8.2, 6.6],
]
/** Low growth below and between them, wider than tall and leafy from the ground. */
export const understorey: Grove[] = [
  [-8044, -12903, 9.4, 4.9],
  [-8021, -12889, 8.6, 5.7],
  [-8046, -12884, 9.3, 7.7],
  [-8009, -12871, 7.9, 5.2],
  [-8066, -12877, 5.7, 7],
  [-8053, -12877, 5.4, 6.8],
  [-8060, -12867, 6.5, 7.9],
  [-8053, -12861, 5.6, 7.7],
  [-8046, -12860, 6.4, 8.1],
  [-8023, -12853, 9.2, 7.9],
  [-8042, -12841, 7.5, 5.4],
  [-8027, -12841, 3.4, 3.5],
  [-8085, -12901, 5, 4.3],
  [-8058, -12903, 5.2, 5.4],
]
/** Five small trees in the planted circle on the roundabout. */
export const planted: Grove[] = [
  [-7970, -12840, 5.1, 2],
  [-7960, -12833, 4.8, 2],
  [-7962, -12822, 4, 1.8],
  [-7973, -12820, 4.6, 1.8],
  [-7979, -12830.5, 4.2, 1.8],
]

/** Diameter of a disc with the plan area of each crown, for a tree of height one. */
export const natural = [0.89, 0.92, 0.25, 1.68]
export const nearLimit = port.near.count
export const middleLimit = port.middle.count
const updateStep = port.step
/** The group dissolves towards this distance and costs nothing beyond. */
export const horizon = port.fade.end

function specimen([x, z, height, crown]: Grove, bush: boolean, ground: Ground) {
  const rand = random(Math.imul(2 * x, 73856093) ^ Math.imul(2 * z, 19349663))
  // The upright form also suits young trees, whose crown starts low on the stem.
  const variant = bush ? 3 : crown < height / 2 ? 2 : rand() < 0.5 ? 0 : 1
  const angle = rand() * 2 * Math.PI
  const width = crown / natural[variant]
  const warmth = rand() ** 3
  const tint = new Color(0.89 + warmth * 0.43, 0.95 + 0.13 * rand(), 0.84 + 0.18 * rand())
  tint.multiplyScalar(0.84 + 0.27 * rand())
  return {
    x,
    // Sink the flare of the roots, which is wider than the drop on the slope.
    y: ground(x, z) - (bush ? 0.13 : 0.02 * height),
    z,
    height,
    variant,
    width,
    c: width * Math.cos(angle),
    s: width * Math.sin(angle),
    tint,
    plant: { x, z },
    scale: 1,
    d: 0,
  }
}
type Specimen = ReturnType<typeof specimen>

/** Trees from src/trees with the measured crowns of this place. Close branches
 * converge on the intermediate shape before dissolving into a silhouette. */
export function createGrove(ground: Ground, treeAtlas?: Texture) {
  const root = new Group()
  root.name = 'Hafen · Gehölze am Kreisverkehr'
  const trees = [
    ...[...avenue, ...thicket, ...planted].map((t) => specimen(t, false, ground)),
    ...understorey.map((t) => specimen(t, true, ground)),
  ]
  const models = forms.map((_, i) => grow(i))
  // The northern groves and the port use the same four tree forms. The
  // country stage owns both for the lifetime of the course.
  const atlas = treeAtlas ?? (typeof document === 'undefined' ? new Texture() : paintAtlas(models))
  const { material, depth, viewerTime, transition } = treeMaterials(atlas, port.fade)
  const bands = treeTransitions(transition, updateStep, port.near, port.middle)
  const shape = progressiveTrees((i, level, layout) => geometry(models[i], i, level, layout))

  function batch(variant: number, level: Level, limit: number) {
    const capacity = Math.min(trees.filter((t) => t.variant === variant).length, limit)
    const geo = shape(variant, level)
    // These shrubs grow as tall as a house. Let them change level like the trees.
    const { detail } = geo.attributes
    for (let i = 0; i < detail.count; i++) detail.setW(i, 1)
    const mesh = new InstancedMesh(geo, material, capacity)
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
    return { mesh, far: level === 'far', slots: [] as Specimen[], dirty: false }
  }
  const batches = models.map((_, i) => ({
    near: batch(i, 'near', nearLimit),
    middle: batch(i, 'middle', middleLimit),
    far: batch(i, 'far', Infinity),
  }))
  const all = batches.flatMap((b) => [b.near, b.middle, b.far])

  const matrix = new Matrix4()
  function submit(group: (typeof all)[number], tree: Specimen) {
    const index = group.mesh.count++
    if (group.slots[index] === tree) return
    group.slots[index] = tree
    group.dirty = true
    const { x, y, z, height } = tree
    const c = group.far ? tree.width : tree.c
    const s = group.far ? 0 : tree.s
    matrix.set(c, 0, s, x, 0, height, 0, y, -s, 0, c, z, 0, 0, 0, 1)
    group.mesh.setMatrixAt(index, matrix)
    group.mesh.setColorAt(index, tree.tint)
  }

  let lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number, timeSeconds: number) {
    viewerTime.set(x, z, timeSeconds)
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 < updateStep ** 2) return bands.update(x, z)
    lastX = x
    lastZ = z
    for (const { mesh } of all) mesh.count = 0
    for (const tree of trees) tree.d = Math.hypot(tree.x - x, tree.z - z)
    trees.sort((a, b) => a.d - b.d)
    const { nearEnd, middleEnd, middleStart, farStart } = bands.select(trees, x, z)
    for (const tree of trees) {
      if (tree.d >= horizon + 1) break
      const group = batches[tree.variant]
      if (tree.d < nearEnd) submit(group.near, tree)
      if (tree.d >= middleStart && tree.d < middleEnd) submit(group.middle, tree)
      if (tree.d >= farStart) submit(group.far, tree)
    }
    for (const group of all) {
      const { mesh } = group
      mesh.visible = mesh.count > 0
      group.slots.length = mesh.count
      if (!mesh.visible) continue
      mesh.computeBoundingSphere()
      if (!group.dirty) continue
      group.dirty = false
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
  }

  function dispose() {
    root.removeFromParent()
    root.clear()
    for (const { mesh } of all) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
    all.length = 0
    material.dispose()
    depth.dispose()
    if (!treeAtlas) atlas.dispose()
  }
  return { root, update, dispose }
}
