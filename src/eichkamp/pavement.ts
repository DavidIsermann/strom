import * as T from 'three'
import { lampKerbs, type Post } from './kerbs'
import { treeWells, type Well } from './tree-wells'
import { clamp, mix, offset, Path, seeded, type XYZ } from '../world/path'
import survey from './paving.json?raw'

export type Ground = (x: number, z: number) => number
type Parcel = [number[][], number[]]
// Keep the large integer arrays out of TypeScript's literal inference.
export const data = JSON.parse(survey) as {
  asphalt: Parcel[]
  sidewalk: Parcel[]
  mosaic: Parcel[]
  motorway: Parcel[]
  markings: [number, boolean, ...number[]][]
}
type Node = XYZ & { tile?: Tile; id?: number }
const cell = (x: number, z: number, size: number) => Math.floor(x / size) * 65536 + Math.floor(z / size)

/** The granite edge is y + 35 mm. Fit the overlap to the same segment as
 * the rider, then follow the 1 m terrain outside the cross section. */
export function streetLevel(course: Path, ground: Ground): Ground {
  const bins = new Map<number, number[]>()
  const points = course.points
  for (let i = 0; i < points.length; i++) {
    if (course.distances[i] > 420 && course.distances[i] < 16100) continue
    const a = points[i],
      b = points[(i + 1) % points.length]
    for (let u = Math.floor((Math.min(a.x, b.x) - 9) / 12); u <= (Math.max(a.x, b.x) + 9) / 12; u++)
      for (let v = Math.floor((Math.min(a.z, b.z) - 9) / 12); v <= (Math.max(a.z, b.z) + 9) / 12; v++) {
        const key = u * 65536 + v
        let bucket = bins.get(key)
        if (!bucket) bins.set(key, (bucket = []))
        bucket.push(i)
      }
  }
  return (x, z) => {
    const lot = bins.get(cell(x, z, 12))
    const natural = ground(x, z) + 0.135
    if (!lot) return natural
    let best = 81,
      y = natural,
      edge = 9
    for (const i of lot) {
      const a = points[i],
        b = points[(i + 1) % points.length]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        u = x - a.x,
        v = z - a.z
      const t = clamp((dx * u + dz * v) / (dx * dx + dz * dz || 1), 0, 1)
      const d = (u - dx * t) ** 2 + (v - dz * t) ** 2
      if (d >= best) continue
      best = d
      y = mix(a.y, b.y, t) - 0.005
      edge = Math.sqrt(d) - (dx * v - dz * u > 0 ? 2.33 : 3.83)
    }
    const t = clamp((edge - 0.48) / 3.3, 0, 1)
    return t === 0 ? y : Math.max(natural - 0.044, mix(y, natural, t * t * (3 - 2 * t)))
  }
}

// One repeating 4 m tile. The three channels carry different finishes
// so a road, a slab walk and cobbles can share a single draw.
function surface() {
  const rand = seeded(1935)
  const n = 512
  const pixels = new Uint8Array(4 * n * n)
  const stones = Array.from({ length: 32 * 32 }, () => rand())
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (y * n + x)
      const grain = rand() * 42 + rand() * 16
      const u = (x + 32 * Math.floor(y / 64)) % 512
      const v = (x + 8 * Math.floor(y / 16)) % 512
      const joint = u % 64 < 2 || y % 64 < 2
      const cobble = Math.min(v % 16, y % 16, 15 - (v % 16), 15 - (y % 16))
      pixels[i] = 179 + grain + stones[(y >> 5) * 16 + (x >> 5)] * 14
      pixels[i + 1] = (joint ? 89 : 161) + grain * 0.7 + stones[(y >> 6) * 8 + (u >> 6)] * 38
      pixels[i + 2] = (cobble ? 126 : 76) + grain + stones[(y >> 4) * 32 + (v >> 4)] * 64
      pixels[i + 3] = 255
    }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  const mat = new T.MeshLambertMaterial({ vertexColors: true, map, side: T.DoubleSide })
  mat.userData.roadLight = true
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float finish; varying float streetFinish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nstreetFinish=finish;',
      )
    shader.fragmentShader =
      'varying float streetFinish;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 stone=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb *= streetFinish < 0.5 ? stone.r : (streetFinish < 1.5 ? stone.g : stone.b);
      `,
      )
  }
  return mat
}

const paints = [
  0x656567, 0xaaa79e, 0x918b81, 0xdedbc8, 0x706f69, 0xb7b2a5, 0x646467, 0x857f73, 0xbfb8a4, 0xa59f94,
  0x524229, 0x778236, 0x5c7738, 0x93a044,
]
const swatches = paints.map((value) => new T.Color(value))
class Tile {
  positions: number[] = []
  colors: number[] = []
  uv: number[] = []
  finish: number[] = []
  indices: number[] = []
  close: number[] = []
  add(p: Node, kind: number) {
    if (p.tile === this) return p.id!
    const id = this.positions.length / 3
    const c = swatches[kind]
    this.positions.push(p.x, p.y, p.z)
    this.colors.push(c.r, c.g, c.b)
    const angle = p.z > -825 ? -0.91 : -0.1
    const sin = Math.sin(angle) * 0.25,
      cos = Math.cos(angle) * 0.25
    this.uv.push(cos * p.x + sin * p.z, cos * p.z - sin * p.x)
    this.finish.push(kind > 2 ? 0 : kind)
    p.tile = this
    p.id = id
    return id
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('finish', new T.Uint8BufferAttribute(this.finish, 1))
    g.setIndex(this.indices.concat(this.close))
    g.userData.distantCount = this.indices.length
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

const limit = 3.45 ** 2
const dist = (a: XYZ, b: XYZ) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2

export function buildPavement(
  root: T.Group,
  level: Ground,
  ground: Ground,
  motorway: Ground,
  course: Path,
  spaces: readonly number[][],
  wells: readonly Well[] = [],
  posts: readonly Post[] = [],
) {
  const tiles = new Map<number, Tile>()
  function tile(p: XYZ) {
    const key = cell(p.x, p.z, 152)
    let t = tiles.get(key)
    if (!t) tiles.set(key, (t = new Tile()))
    return t
  }
  function quad(a: Node, b: Node, c: Node, d: Node, kind: number) {
    const t = tile(a)
    const i = t.add(a, kind),
      j = t.add(b, kind),
      k = t.add(c, kind),
      l = t.add(d, kind)
    const indices = kind === 5 || kind === 3 || kind >= 11 ? t.close : t.indices
    indices.push(i, j, k, i, k, l)
  }
  function parcel([rings, indices]: Parcel, kind: number) {
    const height = kind === 6 ? motorway : level
    const nodes: Node[] = []
    const cache = new Map<number, Node>()
    function point(x: number, z: number) {
      // All input coordinates are on a 5 cm grid. Midpoints are shared
      // between triangles, even across a material or visibility boundary.
      const key = Math.round(x * 2048) * 16777216 + Math.round(z * 2048)
      let p = cache.get(key)
      if (!p) cache.set(key, (p = { x, z, y: height(x, z) + (kind === 1 ? 0.092 : 0) }))
      return p
    }
    const mid = (a: Node, b: Node) => point((a.x + b.x) * 0.5, (a.z + b.z) * 0.5)
    function kerb(a: Node, b: Node) {
      if (dist(a, b) > limit) {
        const m = mid(a, b)
        kerb(a, m)
        kerb(m, b)
        return
      }
      const dx = b.x - a.x,
        dz = b.z - a.z
      const length = Math.hypot(dx, dz)
      if (length < 0.01) return
      const cap = (p: Node, u: number) => ({
        x: p.x + (dz / length) * u,
        y: p.y + 0.009,
        z: p.z - (dx / length) * u,
      })
      // Clockwise exteriors and counter-clockwise islands in x/z.
      quad({ x: a.x, y: a.y - 0.35, z: a.z }, { x: b.x, y: b.y - 0.35, z: b.z }, cap(b, 0), cap(a, 0), 4)
      quad(cap(a, 0), cap(b, 0), cap(b, 0.14), cap(a, 0.14), 5)
    }
    let x = 0,
      z = 0
    for (const ring of rings) {
      const base = nodes.length
      for (let i = 0; i < ring.length; i += 2) {
        x += ring[i]
        z += ring[i + 1]
        nodes.push(point(x * 0.05, z * 0.05))
      }
      if (kind === 1)
        for (let i = base; i < nodes.length; i++) kerb(nodes[i], nodes[i + 1] ?? nodes[base])
    }
    // Longest-edge bisection ensures both sides bisect the same edges.
    function triangle(a: Node, b: Node, c: Node) {
      const ab = dist(a, b),
        bc = dist(b, c),
        ca = dist(c, a)
      if (Math.max(ab, bc, ca) > limit) {
        if (bc > ab && bc >= ca) [a, b, c] = [b, c, a]
        else if (ca > ab && ca > bc) [a, b, c] = [c, a, b]
        const m = mid(a, b)
        triangle(a, m, c)
        triangle(m, b, c)
        return
      }
      const t = tile(a)
      const i = t.add(a, kind),
        j = t.add(b, kind),
        k = t.add(c, kind)
      // A sharp bank can poke through a coarse chord. Raise just its centre
      // without changing a shared edge or the height of the granite joint.
      const x = (a.x + b.x + c.x) / 3,
        z = (a.z + b.z + c.z) / 3
      const floor = ground(x, z)
      if ((a.y + b.y + c.y) / 3 < floor + 0.045) {
        const m = t.add({ x, z, y: floor + (kind === 1 ? 0.218 : 0.126) }, kind)
        t.indices.push(i, j, m, j, k, m, k, i, m)
      } else t.indices.push(i, j, k)
    }
    for (let i = 0; i < indices.length; i += 3)
      triangle(nodes[indices[i]], nodes[indices[i + 1]], nodes[indices[i + 2]])
  }
  for (const [key, kind] of [
    ['asphalt', 0],
    ['sidewalk', 1],
    ['mosaic', 2],
    ['motorway', 6],
  ] as const) {
    for (const entry of data[key]) parcel(entry, kind)
  }
  const paint = (path: Path, from: number, to: number, r: number, w: number, height = level) => {
    const at = (d: number, s: number) => {
      const p = offset(path.at(d), s)
      p.y = height(p.x, p.z) + 0.029
      return p
    }
    quad(at(from, r - w), at(from, r + w), at(to, r + w), at(to, r - w), 3)
  }
  for (const [count, autobahn, ...points] of data.markings) {
    const path = track(points)
    const step = autobahn ? 16 : 9
    const width = autobahn ? 3.52 : 3.17
    for (let k = 1; k < count; k++) {
      const lateral = (k - count * 0.5) * width
      for (let m = 0.35; m < path.length - 1; m += step)
        paint(path, m, Math.min(m + step / 3, path.length), lateral, 0.076, autobahn ? motorway : level)
    }
  }
  for (const [s, r] of spaces) {
    const line = r > 0 ? 3.58 : -4.05
    for (const f of [-2.88, 2.88])
      paint(course, s + f - 0.055, s + f + 0.055, line + Math.sign(r) * 0.37, 0.42)
  }
  treeWells(wells, course, level, quad)
  lampKerbs(posts, course, level, quad)
  const mat = surface()
  const meshes = Array.from(tiles.values(), (t) => {
    const mesh = new T.Mesh(t.geometry(), mat)
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.name = 'Eichkamp · Straßenraum'
    root.add(mesh)
    return mesh
  })
  return meshes
}

export function track(coords: number[]) {
  const points: XYZ[] = []
  for (let i = 0; i < coords.length; i += 2)
    points.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
  return new Path(points, false)
}
