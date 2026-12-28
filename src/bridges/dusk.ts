import {
  type BufferGeometry,
  DataTexture,
  type Group,
  LinearFilter,
  Mesh,
  type MeshStandardMaterial,
  SRGBColorSpace,
  Uint16BufferAttribute,
  type Vector3,
} from 'three'
import type { Stage } from '../world/renderer'
import { glints, suspensionLines, type Glint, type Strand } from './glints'
import type { Frame, Point } from './alignment'

export type BridgeStage = Stage & {
  root: Group
  readonly lampPositions: readonly Point[]
  setDusk(enabled: boolean): void
}

// One linear-filtered emissive atlas per stage. The first rows hold fixtures and
// vertical washes. Each road gets a strip in plan, aligned with its own chord.
const width = 768
const rows = 96
const firstRoad = 48
const radiance = 4
type UV = [u: number, v: number]
type Field = (x: number, y: number, z: number) => UV
type RGB = [number, number, number]

const swatches = {
  head: [3.7, 1.95, 0.66],
  signal: [3.3, 0.065, 0.014],
  front: [2.4, 1.95, 1.37],
  tail: [1.32, 0.043, 0.014],
  cabin: [0.26, 0.17, 0.09],
  display: [1.56, 0.64, 0.135],
} satisfies Record<string, RGB>

type Light = keyof typeof swatches | Field
const names = Object.keys(swatches) as (keyof typeof swatches)[]

// Flag the vertices of the actual component as it is built. No second shell,
// depth bias or dependency on a paint colour shared with unrelated details.
type Span = { start: number; end: number; light: Light; upward: boolean }
const pending = new WeakMap<BufferGeometry, Span[]>()

export class LightCoordinates {
  private readonly spans: Span[] = []
  constructor(private readonly positions: number[]) {}

  use(light: Light, build: () => void, upward = false) {
    const start = this.positions.length / 3
    build()
    this.spans.push({ start, end: this.positions.length / 3, light, upward })
  }

  finish(geo: BufferGeometry) {
    if (this.spans.length) pending.set(geo, this.spans)
  }
}

// Only build/upload the additional UV channel on first use. The pending
// ranges retain neither a mesh nor a Batch's temporary vertex arrays.
function applyLightCoordinates(geo: BufferGeometry, height: number) {
  const spans = pending.get(geo)
  if (!spans) return false
  const { position: p, normal } = geo.attributes
  const uv = new Uint16BufferAttribute(2 * p.count, 2, true)
  for (const { start, end, light, upward } of spans) {
    const row = typeof light === 'string' ? names.indexOf(light) + 1 : 0
    for (let i = start; i < end; i++) {
      if (upward && normal.getY(i) < 0.6) continue
      const [u, v] = typeof light === 'string' ? [1, row] : light(p.getX(i), p.getY(i), p.getZ(i))
      uv.setXY(i, (u + 0.5) / width, (v + 0.5) / height)
    }
  }
  geo.setAttribute('uv2', uv)
  pending.delete(geo)
  return true
}

// Vertical falloff from a support or a light above a portal.
export function wash(base: number, height: number, cool = false): Field {
  return (_, y) => [1 + 250 * Math.max(0, Math.min(1, (y - base) / height)), cool ? 10 : 9]
}

// A separate strip for the amber row on the T and the Oberkassel stem.
// U advances by one period between pins. V measures distance along the flange.
const deckRow = 96,
  period = 24,
  centre = 29,
  scale = 5
export function pinWash(f: Frame, spacing: number): Field {
  const { center, dx, dz } = f
  return (x, y, z) => [
    deckRow + ((y - center.y) * period) / spacing,
    centre + ((x - center.x) * dx + (z - center.z) * dz) * scale,
  ]
}

export class Fixtures {
  readonly lamps: Vector3[] = []
  readonly strands: Strand[] = []
  readonly points: Glint[] = []
  readonly road: Field
  private readonly step: number
  private readonly across: number

  constructor(
    readonly group: Group,
    axis: Point[],
    readonly row: number,
  ) {
    const a = axis[0],
      b = axis.at(-1)!
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const dx = (b.x - a.x) / length,
      dz = (b.z - a.z) / length
    const offsets = axis.map((p) => (p.z - a.z) * dx - (p.x - a.x) * dz)
    const left = Math.min(...offsets) - 25
    this.step = (length + 50) / width
    this.across = (Math.max(...offsets) + 25 - left) / rows
    const { step, across } = this
    this.road = (x, _, z) => [
      ((x - a.x) * dx + (z - a.z) * dz + 25) / step,
      row + ((z - a.z) * dx - (x - a.x) * dz - left) / across,
    ]
  }

  lamp(p: Vector3) {
    this.lamps.push(p)
    this.points.push({ p, kind: 'lamp' })
  }

  // Project each head onto the road, including the curved spans on the Knie.
  bake(pixel: (x: number, y: number, rgb: RGB) => void) {
    if (!this.lamps.length) return
    const energy = new Float32Array(width * rows)
    for (const p of this.lamps) {
      const [u, v] = this.road(p.x, p.y, p.z)
      const x0 = Math.max(0, Math.floor(u - 23 / this.step))
      const x1 = Math.min(width - 1, Math.ceil(u + 23 / this.step))
      for (let y = 0; y < rows; y++) {
        const dz = ((y + this.row - v) * this.across) / 13
        if (Math.abs(dz) >= 1) continue
        for (let x = x0; x <= x1; x++) {
          const dx = ((x - u) * this.step) / 23
          const t = Math.max(0, 1 - dx * dx - dz * dz)
          energy[y * width + x] += t ** 4
        }
      }
    }
    for (let i = 0; i < energy.length; i++) {
      const value = energy[i]
      if (!value) continue
      const k = Math.min(1.25, value)
      pixel(i % width, this.row + Math.floor(i / width), [0.073 * k, 0.039 * k, 0.014 * k])
    }
  }
}

function atlas(bridges: Fixtures[]) {
  const height = firstRoad + rows * bridges.length
  const data = new Uint8Array(width * height * 4)
  // sRGB encoding preserves very low irradiance alongside HDR lenses.
  const srgb = new Uint8Array(16385)
  for (let i = 0; i < srgb.length; i++) {
    const x = i / (srgb.length - 1)
    srgb[i] = Math.round(255 * (x < 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
  }
  const encode = (n: number) => srgb[Math.round((n * (srgb.length - 1)) / radiance)]
  function pixel(x: number, y: number, [r, g, b]: RGB) {
    const i = 4 * (width * y + x)
    data[i] = encode(r)
    data[i + 1] = encode(g)
    data[i + 2] = encode(b)
    data[i + 3] = 255
  }
  for (const [i, name] of names.entries()) pixel(1, i + 1, swatches[name])
  for (let i = 0; i <= 250; i++) {
    const t = i / 250
    const k = 0.22 + 0.78 * Math.exp(-4.2 * t)
    pixel(1 + i, 9, [0.23 * k, 0.112 * k, 0.043 * k])
    pixel(1 + i, 10, [0.049 * k, 0.061 * k, 0.079 * k])
  }
  for (let x = 0; x < width; x++) {
    const level = (x - deckRow) / period
    const n = Math.round(level)
    const k = 0.052 + 0.102 * Math.exp(-0.32 * Math.max(0, level))
    for (let y = -16; y <= 16; y++) {
      const spot = n > 0 ? Math.exp(-37 * (level - n) ** 2 - 1.5 * (y / scale) ** 2) : 0
      const value = k + spot * 0.42
      pixel(x, centre + y, [value, value * 0.43, value * 0.125])
    }
  }
  for (const bridge of bridges) bridge.bake(pixel)
  const map = new DataTexture(data, width, height)
  map.channel = 2
  map.colorSpace = SRGBColorSpace
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}

export function bridgeDusk(root: Group, day: MeshStandardMaterial) {
  const bridges: Fixtures[] = []
  const meshes: Mesh[] = []
  const accents: ReturnType<typeof glints | typeof suspensionLines>[] = []
  let night: MeshStandardMaterial | undefined
  let disposed = false
  let active = false
  return {
    add(group: Group, axis: Point[]) {
      const fixtures = new Fixtures(group, axis, firstRoad + bridges.length * rows)
      bridges.push(fixtures)
      return fixtures
    },
    lampPositions: (): readonly Point[] =>
      bridges.flatMap((b) => b.lamps.map(({ x, y, z }) => ({ x, y, z }))),
    // The full-size street heads enter the mirror with lampPositions.
    // Only the pylon and navigation lights are additional sources.
    beacons: () =>
      new Float32Array(
        bridges.flatMap((bridge) =>
          bridge.points.flatMap(({ p, kind }) => {
            if (kind === 'lamp') return []
            if (kind === 'pin') return [p.x, p.y, p.z, 1.8, 0.62, 0.12]
            return [p.x, p.y, p.z, kind === 'twin' ? 0.93 : 1.86, 0.027, 0.012]
          }),
        ),
      ),
    setDusk(enabled: boolean) {
      if (disposed || enabled === active || !bridges.length) return
      active = enabled
      if (!night) {
        night = day.clone()
        // Three does not clone callbacks. Keep the vehicle shader in place
        // before the renderer precompiles the lit bridge, even far away.
        night.onBeforeCompile = day.onBeforeCompile
        night.emissive.setScalar(radiance)
        const map = atlas(bridges)
        night.emissiveMap = map
        root.traverse((m) => {
          if (
            m instanceof Mesh &&
            m.material === day &&
            applyLightCoordinates(m.geometry, map.image.height)
          )
            meshes.push(m)
        })
        // The three urban silhouettes are always present together. On the
        // long loop keep each batch under its distance-culled bridge group.
        const strands = bridges.flatMap((b) => b.strands)
        if (strands.length) {
          accents.push(suspensionLines(strands), glints(bridges.flatMap((b) => b.points)))
          root.add(...accents)
        } else {
          for (const { group, points } of bridges) {
            if (!points.length) continue
            const lights = glints(points)
            group.add(lights)
            accents.push(lights)
          }
        }
      }
      for (const mesh of meshes) mesh.material = enabled ? night : day
      for (const lights of accents) lights.visible = enabled
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const lights of accents) {
        lights.removeFromParent()
        lights.geometry.dispose()
        lights.material.dispose()
      }
      night?.emissiveMap?.dispose()
      night?.dispose()
      bridges.length = accents.length = meshes.length = 0
    },
  }
}
