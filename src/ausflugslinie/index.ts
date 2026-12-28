import { DoubleSide, Group, Mesh, MeshStandardMaterial, type BufferGeometry, type Material } from 'three'
import { Builder } from '../kaiserswerth/fabric'
import { fittingsMaterial, samples } from '../landwege/surfaces'
import { pathMaterial } from '../waldsaum/tracks'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { atlas, setUV } from './atlas'
import { mast, shelter } from './model'
import { footprint, masts, shelters, walks, type Ground } from './sites'
import { Apron } from './surface'

export { groundExclusions, stopExclusions } from './sites'

/** Shelters stand on level ground. The coarse fallback relief buries the
 * bank at Havelchaussee, there only the sign and the footpath remain. */
const level = 0.4

function finish(map: ReturnType<typeof samples>, labels: ReturnType<typeof atlas>) {
  const dusk = { value: 0 }
  const material = fittingsMaterial(map, labels)
  material.name = 'Linie 218 · Stahl und Schilder'
  material.roughness = 0.6
  material.userData.roadLight = 'figure'
  const base = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    base.call(this, shader, renderer)
    shader.uniforms.stopDusk = dusk
    // Reflective sheeting keeps the lettering readable, without a new lamp.
    shader.fragmentShader =
      'uniform float stopDusk;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n if(vSurface.z>15.5) totalEmissiveRadiance+=diffuseColor.rgb*stopDusk*.13;',
      )
  }
  return { material, dusk }
}

/** The two request stops of bus 218 at Havelchaussee and Lindwerder. */
export function createStops(course: Circuit, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Havelchaussee · Haltestellen'
  const grain = samples(),
    labels = atlas()
  const { material: solid, dusk } = finish(grain, labels)
  const pane = new MeshStandardMaterial({
    color: 0xa9bdb9,
    roughness: 0.12,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: DoubleSide,
  })
  pane.name = 'Linie 218 · Glas'
  const soil = pathMaterial(grain)
  const parts: { mesh: Mesh; limit: number; counts?: number[] }[] = []
  function add(
    name: string,
    geometry: BufferGeometry,
    material: Material,
    limit: number,
    counts?: number[],
  ) {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = material !== pane
    root.add(mesh)
    parts.push({ mesh, limit, counts })
  }
  for (const place of ['Havelchaussee', 'Lindwerder'] as const) {
    const body = new Builder(),
      glass = new Builder(),
      apron = new Apron()
    let sheltered = false
    for (const site of shelters) {
      if (site.place !== place) continue
      const { low, high } = footprint(site, ground)
      const road = course.position(course.project(site).distance).y
      if (!(high - low < level && Math.abs(high - road) < level)) continue
      sheltered = true
      const top = high + 0.012
      shelter(body, glass, top, low, site)
      apron.landing(ground, top, site, site.side < 0 ? 1.05 : 0.68)
    }
    for (const walk of walks) if (walk.place === place) apron.walk(course, ground, walk)
    for (const site of masts) {
      if (site.place !== place) continue
      mast(body, ground(site.x, site.z), site)
      const left = site.target === 'Pfaueninsel'
      apron.verge(ground, site, left ? -1 : 1, 6.2, left ? 1.9 : 1.2)
    }
    const { geometry, counts } = body.build()
    setUV(geometry)
    add(place + ' · Ausstattung', geometry, solid, 190, counts)
    if (sheltered) add(place + ' · Glas', glass.build().geometry, pane, 85)
    add(place + ' · Wege', apron.build(), soil, 120)
  }

  function update(x: number, z: number) {
    root.visible = false
    for (const { mesh, limit, counts } of parts) {
      const { center, radius } = mesh.geometry.boundingSphere!
      const d = Math.hypot(center.x - x, center.z - z) - radius
      mesh.visible = d < limit
      if (!mesh.visible) continue
      root.visible = true
      if (!counts) continue
      mesh.castShadow = d < 55
      mesh.geometry.setDrawRange(0, counts[d < 26 ? 2 : d < 90 ? 1 : 0])
    }
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk(enabled) {
      dusk.value = Number(enabled)
    },
    dispose() {
      if (!parts.length) return
      root.removeFromParent()
      root.clear()
      for (const { mesh } of parts) mesh.geometry.dispose()
      parts.length = 0
      for (const item of [solid, pane, soil, labels, grain]) item.dispose()
    },
  }
}
