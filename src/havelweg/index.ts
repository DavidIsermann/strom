import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three'
import { sections, spans } from '../havel-course'
import { offset, type Path, type Section } from '../world/path'
import type { Stage } from '../world/renderer'
import { roadWidth, type Width } from './profile'
import { forestAsphalt } from './material'

type Ground = (x: number, z: number) => number
const stride = 8

/**
 * One shared cross-section for both levels of detail. Draw the seamless
 * running surface, small granite gutter, verge and cut face together.
 * The shoulder folds to a two-millimetre reveal on a bridge. The deck,
 * parapets, abutments and approach walls belong to the bridge stage.
 */
function piece(path: Path, ground: Ground, measure: (s: number) => Width, first: number, last: number) {
  const pos: number[] = [],
    uv: number[] = [],
    layer: number[] = [],
    index: number[] = []
  function row(p: Section, w: Width) {
    const from = pos.length / 3
    function vertex(r: number, y: number) {
      const v = offset(p, r, y)
      pos.push(v.x, v.y, v.z)
      uv.push(r - w.centre, p.distance)
      layer.push(w.half, w.town, w.avenue, w.divider - w.bridge)
    }
    function edge(sign: number) {
      const base = sign === -1 ? w.left : w.right
      const outer = base + sign * w.shoulder
      const v = offset(p, outer)
      const foot = Math.min(-0.13, ground(v.x, v.z) - v.y - 0.055)
      const hem = w.town * 0.08 - 0.045
      const skirt = () => {
        // Where the ground drops away, keep the construction depth on
        // the raised decks. A deep curtain there would block the railway.
        vertex(outer + sign * 0.012, foot * (1 - w.bridge) - 0.09 * w.bridge)
      }
      const top = () => vertex(outer, hem * (1 - w.bridge))
      const lip = () => vertex(base + sign * w.shoulder * (0.18 / 0.83), 0.014 * (1 - w.bridge))
      if (sign === -1) {
        skirt()
        top()
        lip()
        vertex(base, 0)
      } else {
        vertex(base, 0)
        lip()
        top()
        skirt()
      }
    }
    edge(-1)
    edge(1)
    if (from)
      for (let i = from - stride; i < from - 1; i++)
        index.push(i, i + 1, i + stride, i + 1, i + stride + 1, i + stride)
  }
  // One extra row on each side keeps lighting continuous at the joint
  // even when the next draw call is culled. Share exact positions at s=0.
  for (let i = first - 1; i <= last + 1; i++) {
    const s =
      i < 0
        ? path.distances.at(-2)! - path.length
        : i > path.points.length
          ? path.length + path.distances[1]
          : path.distances[i]
    const axis = path.at(i === path.points.length ? 0 : s, 3.8)
    axis.distance = s
    row(axis, measure(s))
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setAttribute('paving', new Float32BufferAttribute(layer, 4))
  geo.setIndex(index)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  geo.setDrawRange((stride - 1) * 6, (last - first) * (stride - 1) * 6)
  return geo
}

export function createHavelweg(path: Path, ground: Ground): Stage {
  const root = new Group()
  root.name = 'Grunewald · Fahrbahn'
  const material = forestAsphalt()
  const profile = roadWidth(sections, spans)
  const blocks: { mesh: Mesh; x: number; z: number; r2: number }[] = []
  for (let first = 0; first < path.points.length; first += 84) {
    const geo = piece(path, ground, profile, first, Math.min(first + 84, path.points.length))
    const mesh = new Mesh(geo, material)
    const { center, radius } = geo.boundingSphere!
    mesh.receiveShadow = true
    mesh.castShadow = false
    mesh.name = 'Kursmeter ' + Math.round(path.distances[first])
    root.add(mesh)
    blocks.push({ mesh, x: center.x, z: center.z, r2: (radius + 930) ** 2 })
  }
  return {
    root,
    update(x, z) {
      for (const b of blocks) b.mesh.visible = (b.x - x) ** 2 + (b.z - z) ** 2 < b.r2
    },
    dispose() {
      root.removeFromParent()
      for (const { mesh } of blocks) mesh.geometry.dispose()
      root.clear()
      material.dispose()
    },
  }
}
