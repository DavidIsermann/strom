import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from 'three'

export type P = [number, number, number]
type Light = number | ((position: P) => number)
export type Finish = number | {
  color: number
  kind: number
  light?: Light
  /** Baked contact shade, multiplied into the vertex colour. */
  shade?: (position: P) => number
  /** Metres along a curved wall. Flat faces find their own direction. */
  along?: (position: P) => number
}

// Evaluate gradients only once while building the existing facade vertices.
// Positive values light openings, negative ones tint the underlying masonry.
export function warm(finish: Finish, light: Light): Finish {
  const base = typeof finish === 'number' ? { color: finish, kind: 0 } : finish
  return { ...base, light }
}

export const TAU = Math.PI * 2
export const glass = (color = 0x426279) => ({ color, kind: 1 })
export const steel = { color: 0xc6c7c9, kind: 2 }
export const brick = (color: number) => ({ color, kind: 3 })
export const lit = (color: number) => ({ color, kind: 4 })
export const framed = (color: number) => ({ color, kind: 5 })
export const offices = { color: 0x42738a, kind: 6 }
export const shaft = { color: 0xbfb9ad, kind: 7 }
export const ashlar = (color: number) => ({ color, kind: 8 })
export const pane = (color: number) => ({ color, kind: 9 })
export const patina = (color: number) => ({ color, kind: 10 })

/** Dressed stone, shared with the shader. Heights are relative to the site and
 * continue the courses of the cladding in am-strom/parliament.ts. */
export const bond = { length: .99, height: .49571, datum: -2.86 }
// Stone faces store their position on the wall in half centimetres instead of
// panel corners. The shift keeps all sites positive in 16 bits.
export const wall = { shift: 100, scale: 200 }

// Angles run from east toward south. The local tangent is (-sin a, 0, cos a).
export function radial(x: number, y: number, z: number, a: number, r: number, t = 0): P {
  return [x + Math.cos(a) * r - Math.sin(a) * t, y, z + Math.sin(a) * r + Math.cos(a) * t]
}

/** One indexed mesh per site. The three index prefixes share the same vertex buffers. */
export class Masonry {
  private positions: number[] = []
  private colors: number[] = []
  private kinds: number[] = []
  private uv: number[] = []
  private normals: number[] = []
  private indices: number[][] = [[], [], []]
  private tint = new Color()
  private u = new Vector3()
  private v = new Vector3()
  private origin = new Vector3()
  // 0 silhouette, 1 facade, 2 small fittings
  tier: 0 | 1 | 2 = 0

  private vertex(p: P, finish: Finish, n: P, u = 0, v = 0, arc?: number) {
    this.positions.push(...p)
    this.normals.push(...n)
    if (typeof finish !== 'number' && finish.kind === 8) {
      const flat = Math.abs(n[1]) > .7
      const along = flat ? p[0] : arc ?? finish.along?.(p) ?? p[2] * n[0] - p[0] * n[2]
      u = Math.round((along + wall.shift) * wall.scale)
      v = Math.round(((flat ? p[2] : p[1]) + wall.shift) * wall.scale)
    }
    this.uv.push(u, v)
    const rgb = this.tint.setHex(typeof finish === 'number' ? finish : finish.color)
    if (typeof finish !== 'number' && finish.shade) rgb.multiplyScalar(finish.shade(p))
    this.colors.push(rgb.r, rgb.g, rgb.b)
    // Keep the integer finish readable in the vertex shader. Four times the
    // signed fractional offset is the linear dusk intensity (range -2 to 2).
    if (typeof finish === 'number') this.kinds.push(0)
    else {
      const { light = 0 } = finish
      this.kinds.push(finish.kind + (typeof light === 'number' ? light : light(p)) * .25)
    }
  }

  private face(a: P, b: P, c: P, d: P | undefined, finish: Finish, normal?: P) {
    const i = this.kinds.length
    this.origin.set(...a)
    this.u.set(...b).sub(this.origin)
    this.v.set(...(d ?? c)).sub(this.origin)
    const n = normal ?? this.u.cross(this.v).normalize().toArray()
    this.vertex(a, finish, n)
    this.vertex(b, finish, n, 0, 1)
    this.vertex(c, finish, n, 1, 1)
    this.indices[this.tier].push(i, i + 1, i + 2)
    if (d) {
      this.vertex(d, finish, n, 1, 0)
      this.indices[this.tier].push(i, i + 2, i + 3)
    }
  }

  /** A supplied normal lets individual panes sit slightly out of true. */
  quad(a: P, b: P, c: P, d: P, finish: Finish, normal?: P) {
    this.face(a, b, c, d, finish, normal)
  }

  tri(a: P, b: P, c: P, finish: Finish) {
    this.face(a, b, c, undefined, finish)
  }

  panel([x, y, z]: P, angle: number, width: number, height: number, finish: Finish) {
    const corner = (s: number, t: number) => radial(x, y + height * t, z, angle, 0, width * s)
    this.quad(corner(-.5, -.5), corner(-.5, .5), corner(.5, .5), corner(.5, -.5), finish)
  }

  roundel(center: P, angle: number, r: number, finish: Finish, count = 12) {
    const [x, y, z] = center
    const rim = (t: number) => radial(x, y + r * Math.cos(t), z, angle, 0, r * Math.sin(t))
    for (let j = 0; j < count; j++)
      this.tri(center, rim(j * TAU / count), rim((j + 1) * TAU / count), finish)
  }

  /** Bottom and top in metres. A partial ring leaves its end faces open. */
  ring(x: number, z: number, y: number, r: number, top: number, rt: number,
       finish: Finish, count = 32, start = 0, sweep = TAU, smooth = true) {
    const slope = Math.atan2(r - rt, top - y)
    for (let j = 0; j <= count; j++) {
      const a = start + j * sweep / count
      const p = radial(x, y, z, a, r)
      const q = radial(x, top, z, a, rt)
      if (!smooth) {
        const next = a + sweep / count
        if (j < count) this.quad(p, q, radial(x, top, z, next, rt), radial(x, y, z, next, r), finish)
        continue
      }
      const n: P = [Math.cos(a) * Math.cos(slope), Math.sin(slope), Math.sin(a) * Math.cos(slope)]
      const i = this.kinds.length
      this.vertex(p, finish, n, 0, 0, r * a)
      this.vertex(q, finish, n, 0, 0, r * a)
      if (j < count) this.indices[this.tier].push(i, i + 1, i + 3, i, i + 3, i + 2)
    }
  }

  disk(x: number, z: number, y: number, r: number, finish: Finish, count = 32, start = 0, down = false) {
    const i = this.kinds.length
    const n: P = [0, down ? -1 : 1, 0]
    this.vertex([x, y, z], finish, n)
    for (let j = 0; j < count; j++) {
      this.vertex(radial(x, y, z, start + (down ? -1 : 1) * TAU * j / count, r), finish, n)
      this.indices[this.tier].push(i, i + 1 + (j + 1) % count, i + j + 1)
    }
  }

  drum(x: number, z: number, y: number, top: number, r: number, finish: Finish, count = 32) {
    this.ring(x, z, y, r, top, r, finish, count)
    this.disk(x, z, top, r, finish, count)
    this.disk(x, z, y, r, finish, count, 0, true)
  }

  // The four corners of each footprint run clockwise on the map.
  loft(lower: P[], upper: P[], finish: Finish, cap = true) {
    for (let j = 0; j < lower.length; j++) {
      const k = (j + 1) % lower.length
      this.quad(lower[j], upper[j], upper[k], lower[k], finish)
      if (cap && j > 0 && k > 0) {
        this.tri(upper[0], upper[k], upper[j], finish)
        this.tri(lower[0], lower[j], lower[k], finish)
      }
    }
  }

  /** Smooth both around and up a warped facade, but keep the roof edge sharp. */
  skin(courses: P[][], finish: Finish) {
    const n = courses[0].length
    const vertical = new Vector3(), tangent = new Vector3(), temp = new Vector3()
    const indices = this.indices[this.tier]
    for (let k = 0; k < courses.length; k++) {
      const row = courses[k]
      const lower = courses[Math.max(0, k - 1)]
      const upper = courses[Math.min(courses.length - 1, k + 1)]
      const base = this.kinds.length
      for (let j = 0; j < n; j++) {
        const next = (j + 1) % n
        vertical.set(...upper[j]).sub(temp.set(...lower[j]))
        tangent.set(...row[next]).sub(temp.set(...row[(j + n - 1) % n]))
        this.vertex(row[j], finish, vertical.cross(tangent).normalize().toArray())
        if (k === courses.length - 1) continue
        const i = base + j, m = base + next
        indices.push(i, i + n, m + n, i, m + n, m)
      }
    }
  }

  box(x: number, y: number, z: number, width: number, height: number, depth: number, finish: Finish, angle = 0) {
    const corners = (h: number) => [
      radial(x, h, z, angle, -width / 2, -depth / 2), radial(x, h, z, angle, width / 2, -depth / 2),
      radial(x, h, z, angle, width / 2, depth / 2), radial(x, h, z, angle, -width / 2, depth / 2),
    ]
    this.loft(corners(y), corners(y + height), finish)
  }

  beam(a: P, b: P, width: number, finish: Finish) {
    const axis = new Vector3(...b).sub(new Vector3(...a)).normalize()
    const ref = Math.abs(axis.y) > .95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
    const u = ref.cross(axis).normalize().multiplyScalar(width / 2)
    const v = u.clone().cross(axis)
    const square = (p: P) => [[-1,-1], [1,-1], [1,1], [-1,1]].map(([i, j]) =>
      new Vector3(...p).addScaledVector(u, i).addScaledVector(v, j).toArray())
    this.loft(square(a), square(b), finish, false)
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new Uint16BufferAttribute(this.uv, 2))
    geometry.setAttribute('surface', new Float32BufferAttribute(this.kinds, 1))
    geometry.setIndex(this.indices.flat())
    geometry.computeBoundingSphere()
    const [main, windows] = this.indices
    const counts = [main.length, main.length + windows.length, geometry.index!.count]
    return { geometry, counts }
  }
}
