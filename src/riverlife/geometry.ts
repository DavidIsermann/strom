import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Uint8BufferAttribute,
  Vector3,
} from 'three'

export type Vec = [x: number, y: number, z: number]
export type Plan = [z: number, halfBeam: number, sheer?: number][]
export type Detail = 0 | 1 | 2

/** A single indexed mesh per object. +Z points towards the bow. */
export class Builder {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private panes: number[] = []
  private lit: [start: number, faces: number, level: number][] = []
  private palette = new Map<number, Color>()

  constructor(
    readonly detail: Detail,
    readonly lenses: Vec[] = [],
  ) {}

  private vertex(p: Vec, paint: number, shade: number) {
    let c = this.palette.get(paint)
    if (!c) {
      c = new Color(paint)
      this.palette.set(paint, c)
    }
    this.positions.push(...p)
    this.colors.push(c.r * shade, c.g * shade, c.b * shade)
  }

  /** The optional gradient runs from edge AB to edge DC. */
  quad(a: Vec, b: Vec, c: Vec, d: Vec, paint: number, low = 1, high = low) {
    const n = this.positions.length / 3
    this.vertex(a, paint, low)
    this.vertex(b, paint, low)
    this.vertex(c, paint, high)
    this.vertex(d, paint, high)
    this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }

  pane(a: Vec, b: Vec, c: Vec, d: Vec, paint: number, level = 0) {
    if (level) this.lit.push([this.positions.length / 3, 1, level])
    this.panes.push(this.positions.length / 3)
    this.quad(a, b, c, d, paint, 0.51, 1.86)
  }

  box(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    length: number,
    paint: number,
    level = 0,
  ) {
    if (level) this.lit.push([this.positions.length / 3, 4, level])
    const l = x - width / 2,
      r = x + width / 2
    const a = z - length / 2,
      b = z + length / 2
    const u = y + height / 2,
      v = y - height / 2
    this.quad([l, v, b], [r, v, b], [r, u, b], [l, u, b], paint, 0.78, 1)
    this.quad([r, v, a], [l, v, a], [l, u, a], [r, u, a], paint, 0.78, 1)
    this.quad([r, v, b], [r, v, a], [r, u, a], [r, u, b], paint, 0.78, 1)
    this.quad([l, v, a], [l, v, b], [l, u, b], [l, u, a], paint, 0.78, 1)
    this.quad([l, u, b], [r, u, b], [r, u, a], [l, u, a], paint)
    this.quad([l, v, a], [r, v, a], [r, v, b], [l, v, b], paint, 0.55)
  }

  /** A closed straight run of pipe or timber in any orientation. */
  beam(a: Vec, b: Vec, radius: number, paint: number, sides = 4) {
    const axis = new Vector3().subVectors(new Vector3(...b), new Vector3(...a)).normalize()
    const u = Math.abs(axis.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
    u.cross(axis).normalize()
    const v = new Vector3().crossVectors(axis, u)
    const start: Vec[] = [],
      end: Vec[] = []
    for (let i = 0; i < sides; i++) {
      const t = ((i + 0.5) * 2 * Math.PI) / sides
      const p = Math.cos(t) * radius,
        q = Math.sin(t) * radius
      const x = u.x * p + v.x * q,
        y = u.y * p + v.y * q,
        z = u.z * p + v.z * q
      start.push([a[0] + x, a[1] + y, a[2] + z])
      end.push([b[0] + x, b[1] + y, b[2] + z])
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      this.quad(start[i], start[j], end[j], end[i], paint)
    }
    for (const ring of [start.reverse(), end]) {
      const n = this.positions.length / 3
      for (const point of ring) this.vertex(point, paint, 1)
      for (let i = 2; i < sides; i++) this.indices.push(n, n + i - 1, n + i)
    }
  }

  /** Loft between two waterlines, including rise towards the stem. */
  band(
    plan: Plan,
    y0: number,
    y1: number,
    w0: number,
    w1: number,
    paint: number,
    rise0 = 0,
    rise1 = 0,
    shift0 = 0,
    shift1 = 0,
  ) {
    const loop = (y: number, w: number, rise: number, shift: number) => outline(plan, y, w, rise, shift)
    const low = loop(y0, w0, rise0, shift0)
    const high = loop(y1, w1, rise1, shift1)
    for (let i = 0; i < low.length; i++) {
      const j = (i + 1) % low.length
      this.quad(low[j], low[i], high[i], high[j], paint, 0.76, 1)
    }
  }

  deck(plan: Plan, y: number, paint: number, scale = 1, rise = 0, underside = false) {
    for (let i = 1; i < plan.length; i++) {
      const [a, l, u = 0] = plan[i - 1]
      const [b, r, v = 0] = plan[i]
      const h = y + rise * u,
        k = y + rise * v
      const x = scale * (underside ? -1 : 1)
      this.quad([-l * x, h, a], [-r * x, k, b], [r * x, k, b], [l * x, h, a], paint)
    }
  }

  finish() {
    const geo = new BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3))
    const glass = new Uint8Array(this.positions.length / 3)
    for (const first of this.panes) glass.fill(1, first, first + 4)
    geo.setAttribute('glazing', new Uint8BufferAttribute(glass, 1))
    // Pack the quad corner and six bits of lamp power in a single byte.
    // The cabin shader uses the corners as window UVs, even on raked glass.
    const warm = new Uint8Array(glass.length)
    for (const [first, faces, level] of this.lit) {
      const power = Math.round(level * 63)
      for (let i = 0; i < faces * 4; i++) warm[first + i] = (i % 4) * 64 + power
    }
    geo.setAttribute('warm', new Uint8BufferAttribute(warm, 1))
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}

export function outline(plan: Plan, y: number, scale = 1, rise = 0, shift = 0): Vec[] {
  const rim = plan.map<Vec>(([z, w, h = 0]) => [w * scale, y + h * rise, z + shift])
  return rim.concat(
    rim
      .slice()
      .reverse()
      .map(([x, h, z]) => [-x, h, z]),
  )
}

export function rounded(stern: number, bow: number, width: number, r: number): Plan {
  return [
    [stern, width - r],
    [stern + r * 0.28, width - r * 0.3],
    [stern + r, width],
    [bow - r, width],
    [bow - r * 0.28, width - r * 0.3],
    [bow, width - r],
  ]
}

/** View-dependent reflection of sky and river on the raked windows.
 * Keep the glass in the opaque ship batch and the standard lighting path. */
export function marinePaint(dusk = { value: false }) {
  const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.67, metalness: 0.055 })
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.marineDusk = dusk
    shader.vertexShader =
      'attribute float glazing; attribute float warm; varying vec3 cabin; uniform bool marineDusk;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
      cabin = vec3(0.);
      if (marineDusk && warm > 0.) {
        float corner = floor(warm / 64.);
        cabin = vec3(float(corner == 1. || corner == 2.), step(2.,corner), mod(warm,64.) / 63.);
      }
      if (glazing > 0.5) {
        vec3 ray = normalize(mvPosition.xyz);
        vec3 n = normalize(transformedNormal);
        vec3 reflected = inverseTransformDirection(reflect(ray,n),viewMatrix);
        float edge = 1.0 - clamp(dot(-ray,n),0.0,1.0);
        cabin.z *= 1. - .82 * edge * edge;
        vec3 horizon = mix(vec3(0.13,0.27,0.31),vec3(0.72,0.84,0.94),
                           smoothstep(-0.2,0.06,reflected.y));
        vColor.rgb = mix(vColor.rgb, horizon, 0.06 + 0.47*edge*edge*edge);
      }`,
      )
    shader.fragmentShader =
      'varying vec3 cabin;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /*glsl*/ `if (cabin.z > 0.) {
        // Recessed sides, a darker sill and a soft strip under the headliner.
        float side = abs(cabin.x - .5) * 2.;
        float edge = 1. - .66 * smoothstep(.72, 1., side);
        float fill = .13 + .63 * smoothstep(.16, .63, cabin.y);
        float strip = 1. - smoothstep(.02, .16, abs(cabin.y - .77));
        vec3 inside = vec3(1.,.395,.102) * fill + vec3(.6,.358,.16) * strip;
        outgoingLight += cabin.z * edge * inside;
      }
      #include <opaque_fragment>`,
      )
  }
  return paint
}
