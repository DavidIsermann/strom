import * as T from 'three'
import type { Checkpoint } from '../world/assembly'
import type { Stage } from '../world/renderer'
import { disposeGroup, Surface } from '../world/geometry'
import { mix, Path, seeded } from '../world/path'
import { covers } from './crossings'
import type { Field } from './field'
import { buildings } from './buildings.json'
import { streets } from './streets.json'
import { grain } from './terrain'

/** One shared window atlas. The night mask illuminates individual rooms. */
function facade(emission: boolean) {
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

const paint = [0xe8dcc8, 0xd3c2b1, 0xf5ebda, 0xc0ad95, 0xb8795b, 0xe6d7b8, 0xcdab93, 0xa98c7e, 0xeee7d9]
const clay = [0x97553b, 0xa05132, 0x774838]
const slates = [0x625958, 0x574e4c, 0x514f50]
type Point = T.Vector2
type Ground = Field['ground']
type Polygon = { vertices: number[]; colors: number[]; uv: number[] }
const empty = (): Polygon => ({ vertices: [], colors: [], uv: [] })

function vertex(mesh: Polygon, p: Point, y: number, color: T.Color, u: number, v: number) {
  mesh.vertices.push(p.x, y, p.y)
  mesh.colors.push(color.r, color.g, color.b)
  mesh.uv.push(u, v)
}

function mesh(root: T.Group, data: Polygon, material: T.Material, name: string) {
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

/** Furthest plot shown without the data package, from the edge of its cell in metres. */
export const LITE_SIGHT = 1300
const CELL = 420
const STOREY = 2.9

/** Height as a plane over x and z. */
type Slope = { x: number; z: number; y: number }
const heightAt = (s: Slope, p: Point) => s.y + s.x * p.x + s.z * p.y

/** Every roof is the lowest of a few planes. They start at the surveyed eaves and
 * meet at the surveyed ridge. The first edge of the outline runs along the ridge. */
function slopes(outline: Point[], eaves: number, ridge: number, shape: number): Slope[] {
  const rise = ridge - eaves
  if (shape === 0 || rise < 0.3) return [{ x: 0, z: 0, y: ridge }]
  const along = outline[1].clone().sub(outline[0]).normalize()
  const across = new T.Vector2(-along.y, along.x)
  const extent = (axis: Point) => {
    const values = outline.map((p) => axis.dot(p))
    const low = Math.min(...values),
      high = Math.max(...values)
    return { axis, mid: (low + high) / 2, half: Math.max(0.1, (high - low) / 2) }
  }
  type Side = ReturnType<typeof extent>
  // From `eaves` at the edge up to `peak` at a distance of `run` metres.
  const side = ({ axis, mid, half }: Side, sign: number, run: number, peak = rise): Slope => {
    const grade = (-sign * peak) / run
    return {
      x: axis.x * grade,
      z: axis.y * grade,
      y: eaves + (peak * half) / run - mid * grade,
    }
  }
  const c = extent(across),
    a = extent(along)
  // A lean-to is high along its first edge.
  if (shape === 4) return [side(c, across.dot(outline[0]) > c.mid ? -1 : 1, 2 * c.half)]
  const pitch = [side(c, -1, c.half), side(c, 1, c.half)]
  if (shape === 2)
    return [...pitch, side(a, -1, Math.min(c.half, a.half)), side(a, 1, Math.min(c.half, a.half))]
  if (shape === 3) return [...pitch, side(a, -1, a.half), side(a, 1, a.half)]
  return pitch
}

/** The part of a convex polygon where one plane lies below another. */
function below(face: Point[], a: Slope, b: Slope) {
  const result: Point[] = []
  for (let i = 0; i < face.length; i++) {
    const p = face[i],
      q = face[(i + 1) % face.length]
    const d = heightAt(a, p) - heightAt(b, p),
      e = heightAt(a, q) - heightAt(b, q)
    if (d <= 0) result.push(p)
    if (d * e < 0) result.push(p.clone().lerp(q, d / (d - e)))
  }
  return result
}

/** One surveyed building part: eaves and ridge in decimetres above the datum, then
 * a code of roof shape, use and roof colour, a seed and the outline. */
function house(row: number[], ground: Ground, walls: Polygon, roof: Polygon) {
  const [low, high, code, seed] = row
  const eaves = low / 10,
    ridge = high / 10
  const shape = code % 10,
    use = Math.floor(code / 10) % 10
  const church = use === 1,
    blank = use === 2,
    castle = use === 3
  const outline = footprint(row)
  const color = new T.Color(church ? 0xcbbfa4 : castle ? 0xb9ac98 : paint[seed % paint.length])
  const slate = new T.Color(
    church ? 0x495855 : castle ? 0x454954 : (code >= 100 ? clay : slates)[(seed >> 4) % 3],
  )
  const masonry = new T.Color(0x9b9180)
  const planes = slopes(outline, eaves, ridge, shape)
  const top = (p: Point) => Math.min(...planes.map((s) => heightAt(s, p)))

  for (const tri of T.ShapeUtils.triangulateShape(outline, [])) {
    for (const plane of planes) {
      let face = tri.map((i) => outline[i])
      for (const other of planes) if (other !== plane) face = below(face, plane, other)
      for (let k = 2; k < face.length; k++)
        for (const p of [face[0], face[k], face[k - 1]])
          vertex(roof, p, heightAt(plane, p), slate, p.x / 5, p.y / 5)
    }
  }

  const quad = (mesh: Polygon, p: Point, q: Point, heights: number[], paint: T.Color, uv: number[]) => {
    const corners = [p, p, q, q]
    for (const i of [0, 1, 2, 0, 2, 3])
      vertex(mesh, corners[i], heights[i], paint, uv[2 * i], uv[2 * i + 1])
  }
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    const len = a.distanceTo(b)
    if (len < 0.01) continue
    const ridges: number[] = []
    for (let j = 0; j < planes.length; j++)
      for (let k = 0; k < j; k++) {
        const d = heightAt(planes[j], a) - heightAt(planes[k], a),
          e = heightAt(planes[j], b) - heightAt(planes[k], b)
        if (d * e < 0) ridges.push(d / (d - e))
      }
    // Upper windows stay in line. The ground floor steps down a sloping street
    // bay by bay instead of standing on a high plinth.
    const bays = Math.max(1, Math.round(len / 3.15))
    const levels = Array.from({ length: bays + 1 }, (_, k) => {
      const p = a.clone().lerp(b, k / bays)
      return ground(p.x, p.y)
    })
    const foot = Math.max(...levels) + 0.21
    const fall = foot - Math.min(...levels)
    const groups = Math.min(bays, Math.max(1, Math.ceil(fall / 0.45)))
    const rows = Math.max(1, Math.round((eaves - foot) / STOREY))
    const storey = (eaves - foot) / rows
    const first = eaves - (rows - 1) * storey
    for (let g = 0; g < groups; g++) {
      const start = Math.round((g * bays) / groups),
        end = Math.round(((g + 1) * bays) / groups)
      const from = start / bays,
        to = end / bays
      const feet = levels.slice(start, end + 1)
      const base = Math.min(...feet) - 1.4
      const plinth = Math.max(...feet) + 0.21
      // A basement with windows appears where the ground drops by most of a storey.
      const lower = Math.max(1, Math.round((first - plinth) / STOREY))
      const height = eaves - plinth
      const plain = church || blank || storey < 1.7
      const stops = [from, ...ridges.filter((t) => t > from && t < to).sort((m, n) => m - n), to]
      for (let k = 1; k < stops.length; k++) {
        const [s, t] = [stops[k - 1], stops[k]]
        const p = a.clone().lerp(b, s),
          q = a.clone().lerp(b, t)
        const panel = (
          mesh: Polygon,
          heights: number[],
          paint: T.Color,
          w: number,
          v: (h: number) => number,
        ) =>
          quad(
            mesh,
            p,
            q,
            heights,
            paint,
            heights.flatMap((h, i) => [(i < 2 ? s : t) * w, v(h)]),
          )
        const rough = (h: number) => h / 4
        const high = [Math.max(plinth, top(p)), Math.max(plinth, top(q))]
        panel(roof, [base, plinth, plinth, base], masonry, len / 4, rough)
        if (plain) {
          panel(roof, [plinth, high[0], high[1], plinth], color, len / 4, rough)
          continue
        }
        const low = high.map((h) => Math.max(first, Math.min(eaves, h)))
        // The atlas has four storeys and four bays, each with its own window.
        panel(walls, [plinth, first, first, plinth], color, bays / 4, (h) => {
          return (1 - rows - (lower * (first - h)) / (first - plinth)) / 4
        })
        if (rows > 1)
          panel(
            walls,
            [first, low[0], low[1], first],
            color,
            bays / 4,
            (h) => (h - eaves) / (4 * storey),
          )
        if (high[0] > low[0] + 0.01 || high[1] > low[1] + 0.01)
          panel(roof, [low[0], high[0], high[1], low[1]], color, len / 4, rough)
      }
      const width = len * (to - from)
      if (church && height > 5 && width > 3) {
        // Tall narrow lights, not the casements of a house.
        const out = new T.Vector2(b.y - a.y, a.x - b.x).normalize().multiplyScalar(-0.04)
        const middle = (from + to) / 2
        const [m, n] = [-0.45, 0.45].map((d) =>
          a
            .clone()
            .lerp(b, middle + d / len)
            .add(out),
        )
        const sill = plinth + height * 0.3,
          head = plinth + height * 0.8
        quad(roof, m, n, [sill, head, head, sill], new T.Color(0x39424a), [0, 0, 0, 0, 0, 0, 0, 0])
      }
    }
  }
}

function footprint(row: number[]) {
  const outline: Point[] = []
  for (let i = 4; i < row.length; i += 2) outline.push(new T.Vector2(row[i] / 10, row[i + 1] / 10))
  return outline
}

/** Centre of the plot, as the circles around replaced buildings expect it. */
function centre(outline: Point[]) {
  let area = 0,
    x = 0,
    z = 0
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]
    const w = p.cross(q)
    area += w
    x += (p.x + q.x) * w
    z += (p.y + q.y) * w
  })
  return { x: x / (3 * area), z: z / (3 * area) }
}

/** True if a landmark stands in place of this house. */
export function replaced(row: number[], sites: readonly { x: number; z: number; radius: number }[]) {
  const { x, z } = centre(footprint(row))
  return sites.some((e) => (e.x - x) ** 2 + (e.z - z) ** 2 <= e.radius ** 2)
}

/** Houses for an installation without the data package. Same survey, simple facades. */
export async function fallback(
  ground: Ground,
  exclusions: readonly { x: number; z: number; radius: number }[],
  step: Checkpoint,
): Promise<Stage> {
  const root = new T.Group()
  root.name = 'Paderborn · Altstadt, Hamborn, Borchen und Wewer'
  const material = new T.MeshStandardMaterial({
    map: facade(false),
    emissiveMap: facade(true),
    emissive: 0xffe6c6,
    emissiveIntensity: 0,
    roughness: 0.82,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const slate = new T.MeshStandardMaterial({
    map: grain(238, 0.45),
    roughness: 0.94,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const lots = new Map<string, number[][]>()
  for (const row of buildings) {
    if (replaced(row, exclusions)) continue
    const cell = Math.floor(row[4] / 10 / CELL) + ',' + Math.floor(row[5] / 10 / CELL)
    const group = lots.get(cell)
    if (group) group.push(row)
    else lots.set(cell, [row])
  }
  try {
    let count = 0
    const cells: { group: T.Group; box: T.Box3 }[] = []
    for (const rows of lots.values()) {
      const wall = empty(),
        roof = empty()
      for (const row of rows) house(row, ground, wall, roof)
      const group = new T.Group()
      mesh(group, wall, material, 'Fassaden')
      mesh(group, roof, slate, 'Dächer')
      root.add(group)
      cells.push({ group, box: new T.Box3().setFromObject(group) })
      count += rows.length
      if (count >= 480) {
        count = 0
        await step()
      }
    }
    return {
      root,
      update(x, z) {
        for (const { group, box } of cells) {
          const dx = Math.max(0, box.min.x - x, x - box.max.x)
          const dz = Math.max(0, box.min.z - z, z - box.max.z)
          group.visible = dx * dx + dz * dz < LITE_SIGHT ** 2
        }
      },
      setDusk(enabled) {
        material.emissiveIntensity = enabled ? 0.74 : 0
      },
      dispose() {
        disposeGroup(root)
      },
    }
  } catch (e) {
    disposeGroup(root)
    // Nothing may refer to these yet, for example if the user leaves early.
    material.dispose()
    slate.dispose()
    throw e
  }
}

/** Clearance of the side streets above the drawn ground, and the least that may be left
 * between two of their points before a piece is divided again. */
const LIFT = 0.055
const COVER = 0.015
const DIVISIONS = 3

/** Side streets from OpenStreetMap, with and without the data package. */
export function sideStreets({ surface }: Field): Stage {
  const root = new T.Group()
  root.name = 'Paderborn · Nebenstraßen'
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
      if (covers((a.x + b.x) / 2, (a.z + b.z) / 2)) continue
      const at = (t: number, r: number) => {
        const x = mix(a.x - a.dz * r, b.x - b.dz * r, t),
          z = mix(a.z + a.dx * r, b.z + b.dx * r, t)
        return { x, z, y: surface(x, z) + LIFT }
      }
      // A flat piece may not dip into a bump of the ground. Halve it only where it would.
      const piece = (t0: number, t1: number, r0: number, r1: number, depth: number) => {
        const corners = [at(t0, r0), at(t0, r1), at(t1, r1), at(t1, r0)]
        const middle = (p: number, q: number, t: number, r: number) =>
          (corners[p].y + corners[q].y) / 2 - at(t, r).y + LIFT
        const t = (t0 + t1) / 2,
          r = (r0 + r1) / 2
        const least = Math.min(
          middle(0, 1, t0, r),
          middle(2, 3, t1, r),
          middle(0, 3, t, r0),
          middle(1, 2, t, r1),
          middle(0, 2, t, r),
        )
        if (least < COVER && depth < DIVISIONS) {
          for (const [from, to] of [
            [t0, t],
            [t, t1],
          ]) {
            piece(from, to, r0, r, depth + 1)
            piece(from, to, r, r1, depth + 1)
          }
          return
        }
        const long = b.distance - a.distance
        roads.quad(
          corners[0],
          corners[1],
          corners[2],
          corners[3],
          r0,
          a.distance + t0 * long,
          r1 - r0,
          (t1 - t0) * long,
        )
      }
      piece(0, 1, -w / 2, w / 2, 0)
    }
  }
  const material = new T.MeshStandardMaterial({
    color: 0x696963,
    roughness: 0.9,
    side: T.DoubleSide,
    map: grain(95, 0.45),
  })
  // Street lamps light these streets like the main road.
  material.userData.roadLight = true
  roads.build(root, material, 'Nebenstraßen')
  return {
    root,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
