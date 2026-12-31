import * as T from 'three'
import { createTrees, type Plant } from '../trees'
import type { Checkpoint } from '../world/assembly'
import { disposeGroup, Surface } from '../world/geometry'
import { Path } from '../world/path'
import type { Field } from './lakeField'
import { grain } from './terrainTile'

type Sites = { streets: number[][]; trees: number[][] }

export async function district(field: Field, step: Checkpoint, { streets }: Sites) {
  const root = new T.Group()
  root.name = 'Paderborn · Nebenstraßen'
  try {
    await step()
    const roads = new Surface(6)
    for (const [w, ...coords] of streets) {
      const nodes = []
      for (let i = 0; i < coords.length; i += 2)
        nodes.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
      const axis = new Path(nodes, false)
      const sections = axis.sections(4)
      for (let i = 1; i < sections.length; i++) {
        const a = sections[i - 1],
          b = sections[i]
        const vertices = [a, b].flatMap((p) =>
          [-w / 2, w / 2].map((r) => {
            const x = p.x - p.dz * r,
              z = p.z + p.dx * r
            return { x, z, y: field.ground(x, z) + 0.042 }
          }),
        )
        roads.quad(
          vertices[0],
          vertices[1],
          vertices[3],
          vertices[2],
          0,
          a.distance,
          w,
          b.distance - a.distance,
        )
      }
    }
    roads.build(
      root,
      new T.MeshStandardMaterial({
        color: 0x696963,
        roughness: 0.9,
        side: T.DoubleSide,
        map: grain(95, 0.45),
      }),
      'Nebenstraßen',
    )
    return {
      root,
      update() {},
      dispose() {
        disposeGroup(root)
      },
    }
  } catch (e) {
    disposeGroup(root)
    throw e
  }
}

export function woodland({ ground }: Field, { trees }: Sites) {
  const forest = createTrees(
    trees.map(([a, b, h]): Plant => {
      const x = a / 10,
        z = b / 10
      return {
        x,
        z,
        y: ground(x, z) - 0.23,
        height: h / 10,
        kind: h < 40 ? 'bush' : h > 158 && (Math.abs(a % 7) === 0 || h > 237) ? 'poplar' : 'plane',
      }
    }),
  )
  forest.root.name = 'Paderborn · Alleen, Hecken und Talwald'
  return forest
}
