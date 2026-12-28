import { Group, Mesh } from 'three'
import { materials } from '../havelstadt/material'
import { clearance, type Exclusion } from '../nordstadt/clearance'
import { addRise, riseLevels, riseVertex } from '../nordstadt/rise'
import { readTiles } from '../nordstadt/tiles'
import { assembly } from '../world/assembly'
import type { Circuit } from '../world/course'
import type { Stage } from '../world/renderer'
import { fallback } from './town'

type Ground = (x: number, z: number) => number
export type { Exclusion }

/** Distance from the rider to a 256 m tile in metres. A level is complete at the
 * first value and still below the ground at the second. The bands must not overlap.
 * A stronger picture quality can raise them, the bundle holds everything within
 * 130 m of the road, larger houses up to 400 m and tall ones up to 900 m. */
export const SIGHT = {
  silhouette: [1100, 1190],
  houses: [560, 640],
  annexes: [230, 275],
  relief: [85, 105],
} as const
/** Live shadows. Further away the baked light has to do. */
export const SHADOW_SIGHT = 70
/** Buried corners end this far below the terrain, even if it changes after the bake. */
const FOOTING = 0.5

const bands = Object.values(SIGHT)

/** Completed levels plus the eased share of the one that is rising, 0 to 4. */
export function levelAt(d2: number) {
  for (const [level, [near, far]] of bands.entries()) {
    if (d2 >= far * far) return level
    if (d2 <= near * near) continue
    const t = (far - Math.sqrt(d2)) / (far - near)
    return level + t * t * (3 - 2 * t)
  }
  return bands.length
}

function surfaces(data: ReturnType<typeof readTiles>, levels: Float32Array) {
  const shared = materials(data)
  const { material } = shared
  material.name = 'Paderborn · Putz, Fachwerk und Klinker'
  const finish = material.onBeforeCompile
  // Same windows, rooms and evening light as in Berlin. Add the rise from the ground.
  material.onBeforeCompile = (program, renderer) => {
    finish.call(material, program, renderer)
    program.uniforms.riseLevels = { value: levels }
    program.vertexShader =
      riseVertex(levels.length) +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n      riseFromGround(transformed);',
      )
    // Shops keep their windows lit in the evening, unlike flats.
    program.fragmentShader = program.fragmentShader.replace(
      'float occupied=',
      'float occupied=style==10. && bay.y<1. ? step(.22,flatId) : ',
    )
  }
  material.customProgramCacheKey = () => 'paderborn-city-' + levels.length
  return shared
}

/** The survey stands on its real heights. Only close a gap below a wall. */
function settle(data: ReturnType<typeof readTiles>, ground: Ground) {
  for (const { geometry, parts } of data.tiles) {
    const xyz = geometry.getAttribute('position')
    const faces = geometry.getAttribute('northFace')
    let changed = false
    for (const part of parts) {
      part.ground = ground(xyz.getX(part.first), xyz.getZ(part.first))
      for (let i = part.first; i < part.end; i++) {
        if (faces.getX(i) < 128) continue
        const low = ground(xyz.getX(i), xyz.getZ(i)) - FOOTING
        if (low < xyz.getY(i)) {
          xyz.setY(i, low)
          changed = true
        }
      }
    }
    if (changed) {
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
    }
  }
}

/** Houses from the official LoD2 model, or simple ones without the data package.
 * `exclusions` are circles around the centres of building parts that a landmark replaces. */
export async function createPaderbornCity(
  course: Pick<Circuit, 'points' | 'geography'>,
  ground: Ground,
  exclusions: readonly Exclusion[],
  signal?: AbortSignal,
): Promise<Stage> {
  signal?.throwIfAborted()
  const step = assembly(signal)
  let data: ReturnType<typeof readTiles>
  try {
    const response = await fetch('/paderborn/stadt.bin', { mode: 'same-origin', signal })
    if (!response.ok || !response.body) throw new Error('Missing Paderborn LoD2')
    const bytes = await new Response(
      response.body.pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer()
    await step()
    const { eastBank, westBank, basins } = course.geography
    // The Alme has its own level far above y = 0, so its banks count as they are.
    // The small bridges carry the riding line itself, which already keeps 3 m free.
    // A wide strip below them, as at the Rhine, would tear holes into the old town.
    const allowed = clearance({ route: [...course.points], eastBank, westBank, basins, bridges: [] }, [
      ...exclusions,
    ])
    data = readTiles(bytes, () => 0, allowed)
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof Error && error.name === 'AbortError') throw error
    return fallback(ground, exclusions, step)
  }
  try {
    await step()
    settle(data, ground)
    await step()
  } catch (error) {
    for (const { geometry } of data.tiles) geometry.dispose()
    throw error
  }

  const root = new Group()
  root.name = 'Paderborn · Altstadt, Hamborn, Borchen und Wewer'
  const levels = riseLevels(data.tiles.length)
  const paint = surfaces(data, levels)
  const cells = data.tiles.map((tile, i) => {
    addRise(tile, i)
    const mesh = new Mesh(tile.geometry, paint.material)
    mesh.matrixAutoUpdate = false
    mesh.name = 'Paderborn ' + i
    root.add(mesh)
    return { mesh, box: tile.geometry.boundingBox!, counts: tile.counts }
  })
  function update(x: number, z: number) {
    for (const [i, { mesh, box, counts }] of cells.entries()) {
      const dx = Math.max(0, box.min.x - x, x - box.max.x)
      const dz = Math.max(0, box.min.z - z, z - box.max.z)
      const d2 = dx * dx + dz * dz
      const level = (levels[i] = levelAt(d2))
      const count = level > 0 ? counts[Math.ceil(level) - 1] : 0
      mesh.visible = count > 0
      mesh.castShadow = mesh.receiveShadow = mesh.visible && d2 < SHADOW_SIGHT ** 2
      mesh.geometry.setDrawRange(0, count)
    }
  }
  const start = course.points[0]
  update(start?.x ?? 0, start?.z ?? 0)
  let disposed = false
  return {
    root,
    update,
    setDusk(enabled) {
      paint.dusk.value = enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const { mesh } of cells) mesh.geometry.dispose()
      cells.length = 0
      root.removeFromParent()
      root.clear()
      paint.dispose()
    },
  }
}
