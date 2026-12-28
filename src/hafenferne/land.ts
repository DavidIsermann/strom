import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
  ShapeUtils,
  SRGBColorSpace,
  Vector2,
} from 'three'
import { buildings, relief, type Ground } from './data'

type RGB = readonly [number, number, number]

/** Relief of the river bend and the tall buildings on it, in a single opaque batch. */
export function land(ground: Ground, terrainEnds: boolean) {
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const tint = new Color()

  function vertex(x: number, y: number, z: number, [r, g, b]: RGB, shade = 1) {
    tint.setRGB(r, g, b, SRGBColorSpace).multiplyScalar(shade)
    colors.push(tint.r, tint.g, tint.b)
    return positions.push(x, y, z) / 3 - 1
  }

  if (terrainEnds) {
    const { columns, rows, nodes } = relief
    for (const { x, y, z, rgb } of nodes) vertex(x, y, z, rgb)
    const triangle = (a: number, b: number, c: number) => {
      if (Math.max(nodes[a].y, nodes[b].y, nodes[c].y) > 0) indices.push(a, b, c)
    }
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < columns - 1; i++) {
        const a = j * columns + i
        const b = a + columns
        triangle(a, b, a + 1)
        triangle(a + 1, b, b + 1)
      }
    }
  }

  for (const { foot, top, rgb, ring } of buildings) {
    const heights = ring.map(([x, z]) => ground(x, z))
    // The fallback river can cross the site. Leave out what would stand in it.
    if (heights.some((y) => !(y > 0.5))) continue
    const bottom = Math.min(foot, ...heights) - 1
    const outline = ring.map(([x, z]) => new Vector2(x, z))
    if (ShapeUtils.isClockWise(outline)) outline.reverse()
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]
      // Own vertices per wall keep the edges hard. The photo shows only roofs, so
      // walls take the roof colour, slightly darker towards the ground.
      const a = vertex(p.x, bottom, p.y, rgb, 0.62)
      vertex(p.x, top, p.y, rgb, 0.86)
      vertex(q.x, top, q.y, rgb, 0.86)
      vertex(q.x, bottom, q.y, rgb, 0.62)
      indices.push(a, a + 1, a + 2, a, a + 2, a + 3)
    })
    const roof = outline.map((p) => vertex(p.x, top, p.y, rgb))
    for (const [a, b, c] of ShapeUtils.triangulateShape(outline, []))
      indices.push(roof[a], roof[c], roof[b])
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const material = new MeshLambertMaterial({ name: 'Hafenferne · Ufer', vertexColors: true })
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Hafenferne · Lausward und Kraftwerk'
  mesh.matrixAutoUpdate = false
  mesh.visible = indices.length > 0
  return {
    mesh,
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
