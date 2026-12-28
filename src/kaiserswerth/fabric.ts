import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  Uint8BufferAttribute,
  Vector3,
} from 'three'

// The low 24 bits are sRGB. The finish byte keeps the surface in its low
// three bits and a dusk treatment in the other five. No extra vertex stream.
const channel = 0x1000000
export const brick = (rgb: number) => rgb + channel
export const slate = (rgb: number) => rgb + 2 * channel
export const stone = (rgb: number) => rgb + 3 * channel
export const glass = (rgb: number) => rgb + 4 * channel
/** Kaiserpfalz only: broken basalt in lime mortar and dressed trachyte.
 * Both need the shader extension from bond.ts. */
export const drums = (rgb: number) => rgb + 5 * channel
export const ashlar = (rgb: number) => rgb + 6 * channel
export const iron = 0x30393a
export const lead = 0x536061
export const lime = 0xe7dfca
export const tile = slate(0xb46542)
export const blue = slate(0x48515a)
export const basalt = stone(0x645f59)
export const tuff = stone(0xbba98a)
export const clinker = brick(0x95513e)
export const oak = 0x624434
export const pane = glass(0x45535b)
export const evening = {
  remigius: 1,
  basilica: 2,
  palace: 3,
  mill: 4,
  room: 5,
  inn: 6,
  archGlass: 7,
  lantern: 8,
  reflector: 9,
  canopy: 10,
  table: 11,
  clerestory: 12,
  quatrefoil: 13,
} as const
export type Accent = keyof typeof evening
export const accent = (paint: number, style: Accent) => paint + evening[style] * 8 * channel
export const room = accent(pane, 'room')
export const dining = accent(pane, 'inn')
export const pi = Math.PI
export type P = [number, number, number]

/** A single tile with independent brick, shingle, rough stone and weathering channels.
 * Mipmaps filter the fine joints even at a grazing angle along the river wall. */
function masonry() {
  const size = 256
  const pixels = new Uint8Array(4 * size * size)
  let seed = 1184
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const noise = Float32Array.from({ length: 65536 }, () => random() - 0.5)
  function sample(x: number, y: number, n: number) {
    return noise[(x & (n - 1)) + ((y & (n - 1)) << 8)]
  }
  function clouds(x: number, y: number, period: number) {
    const n = size / period
    const a = Math.floor(x / period),
      b = Math.floor(y / period)
    const s = x / period - a,
      t = y / period - b
    return (
      (1 - t) * ((1 - s) * sample(a, b, n) + s * sample(a + 1, b, n)) +
      t * ((1 - s) * sample(a, b + 1, n) + s * sample(a + 1, b + 1, n))
    )
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const grit = noise[i >> 2]
      const stain = clouds(x, y, 32) + 0.65 * clouds(x, y, 8)
      const base = 152 + 40 * stain + 35 * grit
      const u = x + (y & 8)
      const joint = (u & 15) === 0 || (y & 7) === 0
      pixels[i] = joint ? base + 44 : base - 12 + 74 * sample(u >> 4, y >> 3, 16)
      const v = x + ((y & 16) >> 1)
      pixels[i + 1] =
        base +
        38 * sample(v >> 4, y >> 4, 16) -
        ((y & 15) === 0 ? 59 : (v & 15) === 0 ? 35 : 0) +
        (y & 15) * 1.4 -
        7
      // Stagger the courses, warp the bed joints, chamfer the broken corners.
      const sy = Math.floor(y + 3 * clouds(x, y, 16) + 1.4 * grit)
      const sx = Math.floor(x + (sy & 16) + 6 * clouds(x, y, 8) + 2 * grit)
      const a = Math.abs((sx & 31) - 15.5),
        b = Math.abs((sy & 15) - 7.5)
      const edge = Math.max(a - 14, b - 6, (a + b - 18) * 0.72)
      pixels[i + 2] = Math.min(
        255,
        base + 15 * grit + (edge > 0.9 ? 37 : edge > 0 ? -42 : 77 * sample(sx >> 5, sy >> 4, 8) - 8),
      )
      pixels[i + 3] = 123 + 98 * stain + 54 * grit
    }
  }
  const map = new DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}

export function fabric() {
  const map = masonry()
  const material = new MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    side: DoubleSide,
    roughness: 0.86,
  })
  material.name = 'Niederrhein · Tuff, Backstein, Schiefer und Glas'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.courses = { value: map }
    const varying = 'varying vec4 vMasonry;\n'
    shader.vertexShader =
      varying +
      'attribute float finish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vMasonry = vec4(uv,mod(finish,8.),floor(finish/8.));',
      )
    shader.fragmentShader =
      varying +
      'uniform sampler2D courses;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      float kind = vMasonry.z;
      if (kind > .5 && kind < 3.5) {
        vec2 uv = vMasonry.xy;
        // Dark basalt is laid as broken rubble, with moss in the recessed joints.
        bool rubble = kind > 2.5 && diffuseColor.g < .19;
        vec4 grain = texture2D(courses, uv * vec2(.43, .22));
        if (rubble) uv = uv * 1.24 + (grain.aa - vec2(.46,.51)) * vec2(.042,.027);
        vec4 tile = texture2D(courses, uv);
        float relief = kind < 1.5 ? tile.r : kind < 2.5 ? tile.g : tile.b;
        vec2 wash = grain.ra;
        diffuseColor.rgb *= max(.19, relief * 1.70 + (wash.y - .48)*.60);
        if (kind > 2.5) {
          diffuseColor.rgb *= mix(vec3(1.), vec3(.71,.81,.41), smoothstep(.55,.79,wash.y));
          if (rubble) {
            float lichen = smoothstep(.59,.79,grain.a*.56+tile.a*.64);
            diffuseColor.rgb *= vec3(.87,.86,.89) + (.36*tile.a + .5*(tile.b-.5));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.18,.16,.061),lichen*.72);
          }
        }
      }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if (vMasonry.z > 3.5) {
        vec3 ray = reflect(-normalize(vViewPosition), normal);
        float sky = transformDirectionByInverseViewMatrix(ray, viewMatrix).y;
        outgoingLight = outgoingLight*.55 + mix(vec3(.016,.023,.02),vec3(.113,.17,.22),
          smoothstep(-.04,.22,sky));
      }
      #include <opaque_fragment>`,
        )
  }
  return { material, map }
}

/** Local X follows a wall, +Z faces the viewer. Bearings run east to south.
 * Each batch has one index buffer ordered silhouette → façade → fittings. */
export class Builder {
  readonly lamps: { x: number; y: number; z: number }[] = []
  wash = 0
  /** A single dressed block up to 60 cm wide. Its UVs stay between two mortar
   * joints of the masonry texture, leaving only grain and rain streaks. */
  monolith = false
  private positions: number[] = []
  private uv: number[] = []
  private colors: number[] = []
  private finishes: number[] = []
  private ids: number[][] = [[], [], []]
  private tier = 0
  private color = new Color()
  private origin: P = [0, 0, 0]
  private c = 1
  private s = 0

  private point(x: number, y: number, z: number): P {
    const [a, b, d] = this.origin
    return [a + x * this.c - z * this.s, b + y, d + x * this.s + z * this.c]
  }

  lamp(height: number) {
    const [x, y, z] = this.point(0, height, 0)
    this.lamps.push({ x, y, z })
  }

  at(x: number, y: number, z: number, angle: number, build: () => void) {
    const { origin, c, s } = this
    this.origin = this.point(x, y, z)
    this.c = c * Math.cos(angle) - s * Math.sin(angle)
    this.s = s * Math.cos(angle) + c * Math.sin(angle)
    build()
    this.origin = origin
    this.c = c
    this.s = s
  }

  detail(level: 1 | 2, build: () => void) {
    const old = this.tier
    this.tier = Math.max(old, level)
    build()
    this.tier = old
  }

  face(paint: number, a: P, b: P, c: P, d?: P) {
    const start = this.finishes.length
    const finish = Math.floor(paint / channel)
    const kind = finish % 8
    const color = this.color.setHex(paint % channel)
    const palace = finish === 5 || finish === 6
    const scale = palace ? 1 : kind === 1 ? 0.225 : kind === 2 ? 0.29 : 0.21
    const ex = b[0] - a[0],
      ey = b[1] - a[1],
      ez = b[2] - a[2]
    const fx = c[0] - a[0],
      fy = c[1] - a[1],
      fz = c[2] - a[2]
    const nx = Math.abs(ey * fz - ez * fy),
      ny = Math.abs(ez * fx - ex * fz),
      nz = Math.abs(ex * fy - ey * fx)
    const axis = nx > nz ? 2 : 0
    const up = ny > Math.max(nx, nz) ? 2 : 1
    for (const p of d ? [a, b, c, d] : [a, b, c]) {
      this.positions.push(
        this.origin[0] + p[0] * this.c - p[2] * this.s,
        this.origin[1] + p[1],
        this.origin[2] + p[0] * this.s + p[2] * this.c,
      )
      this.colors.push(Math.round(color.r * 255), Math.round(color.g * 255), Math.round(color.b * 255))
      this.finishes.push(finish === 1 || finish === 3 || palace ? finish + 8 * this.wash : finish)
      const u = up === 2 ? p[0] : p[axis]
      if (this.monolith) this.uv.push(0.0625 + u * 0.141, 0.0332 + (p[up] - 0.35) * 0.023)
      else this.uv.push(u * scale, p[up] * scale)
    }
    const index = this.ids[this.tier]
    index.push(start, start + 1, start + 2)
    if (d) index.push(start, start + 2, start + 3)
  }

  /** A raised stone whose corners are shared by its faces. The flat shader needs
   * no separate normals. Palace UVs stay projected along the wall by default. */
  shell(paint: number, points: P[], triangles: number[], uv: number[][] = points) {
    const start = this.finishes.length
    const finish = Math.floor(paint / channel) + 8 * this.wash
    const color = this.color.setHex(paint % channel)
    points.forEach(([x, y, z], i) => {
      this.positions.push(...this.point(x, y, z))
      this.colors.push(Math.round(color.r * 255), Math.round(color.g * 255), Math.round(color.b * 255))
      this.finishes.push(finish)
      this.uv.push(uv[i][0], uv[i][1])
    })
    for (const i of triangles) this.ids[this.tier].push(start + i)
  }

  /** Boxes and panels use their bottom centre as origin. */
  panel(x: number, y: number, z: number, w: number, h: number, paint: number) {
    const r = w / 2
    this.face(paint, [x - r, y, z], [x + r, y, z], [x + r, y + h, z], [x - r, y + h, z])
    if (paint === room || paint === dining) {
      // Reuse the otherwise idle UVs of the glass for the reveal and curtains.
      this.uv.length -= 8
      this.uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    }
  }

  box(x: number, y: number, z: number, w: number, h: number, depth: number, paint: number) {
    const l = x - w / 2,
      r = x + w / 2,
      n = z - depth / 2,
      f = z + depth / 2,
      t = y + h
    this.panel(x, y, f, w, h, paint)
    this.panel(x, y, n, w, h, paint)
    for (const k of [l, r]) this.face(paint, [k, y, n], [k, y, f], [k, t, f], [k, t, n])
    for (const k of [y, t]) this.face(paint, [l, k, n], [l, k, f], [r, k, f], [r, k, n])
  }

  beam(a: P, b: P, width: number, paint: number, depth = width) {
    const dir = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const v = new Vector3(Math.abs(dir.y) > 0.98 ? 1 : 0, Math.abs(dir.y) > 0.98 ? 0 : 1, 0)
    const u = new Vector3()
      .crossVectors(dir, v)
      .normalize()
      .multiplyScalar(width / 2)
    v.crossVectors(dir, u)
      .normalize()
      .multiplyScalar(depth / 2)
    const ends = (p: P) =>
      [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([i, j]) => new Vector3(...p).addScaledVector(u, i).addScaledVector(v, j).toArray())
    const p = ends(a),
      q = ends(b)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(paint, p[i], q[i], q[j], p[j])
    }
    for (const r of [p, q]) this.face(paint, r[0], r[1], r[2], r[3])
  }

  round(
    x: number,
    z: number,
    y: number,
    top: number,
    r: number,
    end: number,
    paint: number,
    n = 12,
    phase = 0,
  ) {
    const rim = (i: number, h: number, radius: number): P => {
      const a = phase + (2 * pi * i) / n
      return [x + Math.cos(a) * radius, h, z + Math.sin(a) * radius]
    }
    for (let i = 0; i < n; i++) {
      const a = rim(i, y, r),
        b = rim(i + 1, y, r),
        c = rim(i + 1, top, end),
        d = rim(i, top, end)
      this.face(paint, a, b, c, end ? d : undefined)
      if (end) this.face(paint, [x, top, z], c, d)
    }
  }

  /** Pitched or hipped roof, with the ridge along X. */
  roof(
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    rise: number,
    paint: number,
    hip = 0,
    gable = paint,
  ) {
    const r = w / 2,
      h = d / 2,
      t = y + rise
    const a: P = [x - r + hip, t, z],
      b: P = [x + r - hip, t, z]
    for (const s of [-1, 1]) {
      this.face(paint, [x - r, y, z + s * h], [x + r, y, z + s * h], b, a)
      this.face(hip ? paint : gable, [x + s * r, y, z - h], [x + s * r, y, z + h], s === 1 ? b : a)
    }
    this.detail(1, () => this.box(x, y - 0.16, z, w, 0.16, d, iron))
  }

  build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.colors, 3, true))
    geometry.setAttribute('finish', new Uint8BufferAttribute(this.finishes, 1))
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2))
    const [a, b, c] = this.ids.map((ids) => ids.length)
    const indices =
      this.finishes.length < 65535 ? new Uint16Array(a + b + c) : new Uint32Array(a + b + c)
    indices.set(this.ids[0])
    indices.set(this.ids[1], a)
    indices.set(this.ids[2], a + b)
    geometry.setIndex(new BufferAttribute(indices, 1))
    geometry.computeBoundingSphere()
    return { geometry, counts: [a, a + b, a + b + c] }
  }
}
