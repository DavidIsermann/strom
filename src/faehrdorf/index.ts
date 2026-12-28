import { Group, Mesh } from 'three'
import { Builder } from '../kaiserswerth/fabric'
import { materials } from '../hecken/material'
import { samples, pathMaterial } from '../landwege/surfaces'
import { Tracks } from '../landwege/tracks'
import type { Circuit } from '../world/course'
import { offset } from '../world/path'
import type { Ground } from '../deichweg/profile'
import type { Stage } from '../world/renderer'
import { gardenAtlas, gardens } from './gardens'
import { southern, oberbach, bend, hilgershof, landing } from './houses'
import { entrances } from './entrances'
import { farmhouse } from './surfaces'

// Existing Landwege brackets, local z=.805 and bottom y=4.553.
// Reuse the game's pooled street lights without a second set of posts.
function lights(course: Circuit, ground: Ground) {
  return [8052, 8130, 8228, 8372, 8509, 8638, 9133].map((s) => {
    const at = course.at(s)
    const p = offset(at, -4.9)
    const lens = offset(at, -4.9 + 0.805)
    lens.y = ground(p.x, p.z) + 4.54
    return lens
  })
}

export function createFaehrdorf(course: Circuit, ground: Ground, cityLoaded: boolean): Stage {
  const root = new Group()
  root.name = 'Langst · Höfe am Deich'
  const lamps = lights(course, ground)
  const atlas = gardenAtlas()
  const greenery = materials(atlas)
  const leaves = gardens(course, ground, cityLoaded)
  const hedge = new Mesh(leaves.geometry, greenery.material)
  hedge.customDepthMaterial = greenery.depth
  hedge.name = leaves.name
  hedge.receiveShadow = hedge.castShadow = true
  hedge.matrixAutoUpdate = false
  root.add(hedge)
  const map = samples()
  const { material, dusk } = farmhouse(map)
  const contact = pathMaterial(map)
  const groups: { solid: Mesh; shadow: Mesh; counts: number[] }[] = []
  function yard(name: string, draw: (m: Builder, access: ReturnType<typeof entrances>) => void) {
    const m = new Builder()
    const tracks = new Tracks()
    draw(m, entrances(course, ground, m, tracks))
    const { geometry, counts } = m.build()
    geometry.computeBoundingBox()
    lamps.push(...m.lamps)
    const solid = new Mesh(geometry, material)
    solid.name = name
    solid.receiveShadow = true
    solid.matrixAutoUpdate = false
    root.add(solid)
    const shadow = new Mesh(tracks.build(), contact)
    shadow.name = name + ' · Boden'
    shadow.matrixAutoUpdate = false
    root.add(shadow)
    groups.push({ solid, shadow, counts })
  }
  if (cityLoaded) {
    yard('Am Oberbach · Ortseingang', (m, a) => {
      southern(m, ground)
      a.gate(8028, 8.5, 0x876244, 1.42, true)
      a.gate(8060, 9.82, 0x714939, 1.73)
      a.trellis(8068.2, 8.1, 2.94, -0.08)
    })
    yard('Am Oberbach · Gartenhöfe', (m, a) => {
      oberbach(m, ground)
      a.trellis(8126.5, 7.53, 2.73, 0.02)
      a.gate(8135, 9.24, 0x754133, 1.45)
      a.gate(8161, 9.72, 0x30504a, 1.54)
      a.boundary(8188.6, 8188.4, 8.5, 14.4, 0x77563c)
    })
    yard('Am Oberbach · Koppel', (m, a) => {
      bend(m, ground)
      a.boundary(8221, 8238, 7.1, 8.38, 0x76513a)
      a.gate(8252, 10.07, 0x876144, 1.46, true)
      a.trellis(8293.64, 8.67, 3.98, -0.024)
    })
    yard('Rheindamm · Hilgershof', (m, a) => {
      hilgershof(m, ground)
      a.boundary(8519.8, 8533.12, 9.47, 8.45, 0x384d43)
      a.gate(8536, 9.34, 0x345248, 1.59)
      a.trellis(8569, 8.31, 2.85, 0.04)
    })
  }
  yard('Zur Rheinfähre · Weide', (m, a) => {
    if (cityLoaded) landing(m, ground)
    a.boundary(9125.8, 9134.56, 9.7, 7.99, 0x78563a)
    a.boundary(9134.56, 9134.38, 7.99, 23.5, 0x78563a, true)
    a.boundary(9147, 9147.5, 12.9, 27.8, 0x746448)
  })
  const { center, radius } = leaves.geometry.boundingSphere!
  let disposed = false
  function update(x: number, z: number, seconds: number) {
    greenery.riderTime.set(x, z, seconds)
    hedge.visible =
      (x - center.x) ** 2 + (z - center.z) ** 2 < (radius + 110) ** 2 && leaves.select(x, z)
    root.visible = hedge.visible
    for (const { solid, shadow, counts } of groups) {
      const { min, max } = solid.geometry.boundingBox!
      const d = Math.max(0, min.x - x, x - max.x) ** 2 + Math.max(0, min.z - z, z - max.z) ** 2
      solid.visible = d < 194 ** 2
      solid.castShadow = d < 55 ** 2
      shadow.visible = d < 49 ** 2
      if (!solid.visible) continue
      root.visible = true
      solid.geometry.setDrawRange(0, counts[d < 42 ** 2 ? 2 : d < 93 ** 2 ? 1 : 0])
    }
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    lamps,
    update,
    setDusk(enabled) {
      dusk.value = enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      for (const mesh of root.children) if (mesh instanceof Mesh) mesh.geometry.dispose()
      root.clear()
      groups.length = 0
      for (const item of [atlas, greenery.material, greenery.depth, map, material, contact])
        item.dispose()
    },
  }
}
