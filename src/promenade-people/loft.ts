import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

// Horizontal cross section, in metres. d is positive toward the face (-Z).
export type Ring = [
  y: number,
  halfWidth: number,
  halfDepth: number,
  d?: number,
  x?: number,
  light?: number,
  blend?: number,
]
export type Shape = (
  point: {
    joint: number
    x: number
    y: number
    d: number
    blend: number
    pigment: number
    light: number
  },
  cos: number,
  sin: number,
  row: number,
) => void
type Caps = 'both' | 'top' | 'base' | 'none'
export type Print = (around: number, y: number, x?: number) => [number, number]
type PanelPoint = [x: number, y: number, z: number, u: number, v: number, blend?: number, light?: number]

/** Indexed sections keep fabric edges crisp and adjoining skin continuous. */
export function createLoft(textured = false) {
  const pos: number[] = []
  const tint: number[] = []
  const skin: number[] = []
  const indices: number[] = []
  const uv: number[] = []
  const seams: [number, number][] = []

  // A fan triangulation must not bend sleeve/sole normals toward the first
  // vertex on the rim. Give each end its own flat-shaded edge.
  function cap(start: number, sides: number, top: boolean) {
    const base = pos.length / 3
    for (let k = start; k < start + sides; k++) {
      pos.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])
      tint.push(tint[k * 3], tint[k * 3 + 1], tint[k * 3 + 2])
      skin.push(skin[k * 4], skin[k * 4 + 1], skin[k * 4 + 2], skin[k * 4 + 3])
      if (textured) uv.push(uv[k * 2], uv[k * 2 + 1])
    }
    for (let i = 1; i < sides - 1; i++) {
      if (top) indices.push(base, base + i + 1, base + i)
      else indices.push(base, base + i, base + i + 1)
    }
  }

  function loft(
    joint: number,
    pigment: number,
    sides: number,
    rings: Ring[],
    caps: Caps = 'both',
    other = joint,
    shape?: Shape,
    omitFace?: (row: number, section: number) => boolean,
    print?: Print,
  ) {
    const start = pos.length / 3
    // Unwrap a printed garment at its side seam. Only UVs differ on the two edges.
    const stride = print ? sides + 1 : sides
    for (let r = 0; r < rings.length; r++) {
      if (print) seams.push([start + r * stride, start + r * stride + sides])
      const [y, w, depth, d = 0, x = 0, light = 1, blend = 0] = rings[r]
      for (let j = 0; j < stride; j++) {
        const angle = ((j % sides) * 2 * Math.PI) / sides - (print ? Math.PI / 2 : 0)
        const sn = Math.sin(angle)
        const cs = Math.cos(angle)
        const point = { joint, x: x + w * sn, y, d: d + depth * cs, blend, pigment, light }
        shape?.(point, cs, sn, r)
        pos.push(point.x, point.y, -point.d)
        tint.push(point.light, point.light, point.light)
        skin.push(point.joint, other, point.blend, point.pigment)
        if (print) uv.push(...print(j / sides, point.y, point.x))
        else if (textured) uv.push(0, 0)
        if (r > 0 && j < sides && !omitFace?.(r, j)) {
          const a = start + (r - 1) * stride + j
          const b = start + (r - 1) * stride + ((j + 1) % stride)
          indices.push(a, a + stride, b, b, a + stride, b + stride)
        }
      }
    }
    const last = start + (rings.length - 1) * stride
    if (caps === 'both' || caps === 'base') cap(start, sides, false)
    if (caps === 'both' || caps === 'top') cap(last, sides, true)
  }

  /** Open cloth surface. The two sides can have independent normals and prints. */
  function panel(
    joint: number,
    other: number,
    pigment: number,
    columns: number,
    rows: number,
    sample: (s: number, t: number) => PanelPoint,
  ) {
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= columns; col++) {
        const [x, y, z, u, v, blend = 0, light = 1] = sample(col / columns, row / rows)
        const i = pos.length / 3
        pos.push(x, y, z)
        uv.push(u, v)
        tint.push(light, light, light)
        skin.push(joint, other, blend, pigment)
        if (row && col) {
          const a = i - columns - 2
          indices.push(a, a + 1, i, a, i, i - 1)
        }
      }
    }
  }

  function build() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(tint, 3))
    geometry.setAttribute('figureJoints', new Float32BufferAttribute(skin, 4))
    if (textured) geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const normals = geometry.getAttribute('normal')
    const left = new Vector3(),
      right = new Vector3()
    for (const [a, b] of seams) {
      left.fromBufferAttribute(normals, a).add(right.fromBufferAttribute(normals, b)).normalize()
      normals.setXYZ(a, left.x, left.y, left.z)
      normals.setXYZ(b, left.x, left.y, left.z)
    }
    return geometry
  }
  return { loft, panel, build }
}

export type Loft = ReturnType<typeof createLoft>['loft']
