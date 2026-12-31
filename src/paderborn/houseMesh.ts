import * as T from 'three'
import { seeded } from '../world/path'

/** One shared window atlas. The night mask illuminates individual rooms. */
export function facade(emission: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  const random = seeded(153)
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  rect(emission ? '#000' : '#f7f5ef', 0, 0, 512, 512)
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      g.save()
      g.translate(i * 128, j * 128)
      const lit = random() > 0.52
      const blind = Math.round(random() ** 3 * 56)
      const curtains = random() > 0.58
      if (!emission) {
        rect('#e6e3dd', 0, 1, 128, 3)
        rect('#d5cfc4', 29, 25, 74, 79)
        rect('#9e9688', 28, 23, 71, 77)
        rect('#eae8db', 30, 26, 67, 73)
        rect('#666056', 33, 28, 61, 68)
      }
      const glass = g.createLinearGradient(0, 29, 0, 97)
      glass.addColorStop(0, emission ? (lit ? '#fcaa65' : '#000') : '#697b8a')
      glass.addColorStop(1, emission ? (lit ? '#ffdc92' : '#000') : '#262d32')
      g.fillStyle = glass
      g.fillRect(35, 30, 57, 65)
      const trim = emission ? '#000' : '#e4dfd1'
      if (curtains) {
        rect('#e5dfcb73', 35, 30, 8, 65)
        rect('#e5dfcb73', 85, 30, 7, 65)
      }
      rect(trim, 62, 29, 3, 68)
      rect(trim, 33, 49, 61, 3)
      rect(emission ? '#000' : '#c3baae', 34, 29, 59, blind)
      if (!emission) {
        for (let y = 31; y < 29 + blind; y += 4) rect('#746e665e', 34, y, 59, 1)
        rect('#978d7e', 26, 99, 75, 4)
        rect('#fffefa', 25, 97, 76, 3)
      }
      g.restore()
    }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return map
}

export const paint = [
  0xe8dcc8, 0xd3c2b1, 0xf5ebda, 0xc0ad95, 0xb8795b, 0xe6d7b8, 0xcdab93, 0xa98c7e, 0xeee7d9,
]
export type Point = T.Vector2

export type Polygon = { vertices: number[]; colors: number[]; uv: number[] }
export const empty = (): Polygon => ({ vertices: [], colors: [], uv: [] })

export function vertex(mesh: Polygon, p: Point, y: number, color: T.Color, u: number, v: number) {
  mesh.vertices.push(p.x, y, p.y)
  mesh.colors.push(color.r, color.g, color.b)
  mesh.uv.push(u, v)
}

export function mesh(root: T.Group, data: Polygon, material: T.Material, name: string) {
  if (!data.vertices.length) return
  const geometry = new T.BufferGeometry()
  for (const [key, values, n] of [
    ['position', data.vertices, 3],
    ['color', data.colors, 3],
    ['uv', data.uv, 2],
  ] as const)
    geometry.setAttribute(key, new T.Float32BufferAttribute(values, n))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const part = new T.Mesh(geometry, material)
  part.name = name
  part.receiveShadow = part.castShadow = true
  root.add(part)
}
