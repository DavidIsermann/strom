import type { BufferGeometry } from 'three'
import { expect, it } from 'vitest'
import { geometry as berlin } from '../grunewald/geometry'
import { model, species } from '../grunewald/growth'
import { forms, grow } from './forms'
import { geometry as rhine } from './geometry'
import { progressiveTrees } from './progression'

// Compare the entire triangle soup up to cyclic permutation of the three
// corners. Count duplicates, retain winding, ignore only collapsed faces.
function triangles(mesh: BufferGeometry, forest: boolean, folded: boolean) {
  const { position, normal, color, uv, detail, endPosition, endNormal, endColor, endSurface } =
    mesh.attributes
  const v: string[] = []
  const p: string[] = []
  for (let i = 0; i < position.count; i++) {
    const xyz = folded ? endPosition : position
    const n = folded ? endNormal : normal
    const c = folded ? endColor : color
    const tex = folded ? endSurface : uv
    const vertex = [xyz.getX(i), xyz.getY(i), xyz.getZ(i)]
    p.push(vertex.join(','))
    vertex.push(
      n.getX(i),
      n.getY(i),
      n.getZ(i),
      c.getX(i),
      c.getY(i),
      c.getZ(i),
      tex.getX(i),
      tex.getY(i),
      folded ? endSurface.getZ(i) : detail.getX(i),
    )
    if (!forest) vertex.push(folded ? endSurface.getW(i) : detail.getY(i))
    v.push(vertex.map((a) => Math.round(a * 1e5)).join(','))
  }
  const indices = mesh.index!.array
  const signatures: string[] = []
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    if (p[a] === p[b] || p[a] === p[c] || p[b] === p[c]) continue
    const tri = [v[a], v[b], v[c]]
    const first = tri.indexOf([...tri].sort()[0])
    signatures.push([...tri.slice(first), ...tri.slice(0, first)].join('|'))
  }
  return signatures.sort()
}

it.each([false, true])(
  'fully folded close trees are identical to the next mesh (forest=%s)',
  (forest) => {
    const shapes = forest ? species.map((_, i) => model(i)) : forms.map((_, i) => grow(i))
    const build = progressiveTrees((i, level, layout) =>
      forest
        ? berlin(shapes[i] as ReturnType<typeof model>, i, level, layout)
        : rhine(shapes[i], i, level, layout),
    )
    for (let i = 0; i < shapes.length; i++) {
      const high = build(i, 'near')
      const low = build(i, 'middle')
      const far = build(i, 'far')
      for (const mesh of [high, low, far]) {
        for (const a of Object.values(mesh.attributes)) {
          expect(a.count).toBe(mesh.attributes.position.count)
          expect(a.array.every(Number.isFinite)).toBe(true)
        }
      }
      const a = triangles(high, forest, true)
      const b = triangles(low, forest, false)
      expect(a.length, 'variant ' + i).toBe(b.length)
      const unmatched = a.filter((t, j) => t !== b[j])
      expect(unmatched.slice(0, 1), 'variant ' + i + ' unmatched ' + unmatched.length).toEqual([])
      for (const mesh of [high, low, far]) mesh.dispose()
    }
  },
)
