import { Group, InstancedMesh, Mesh, type MeshStandardMaterial, type Vector3 } from 'three'
import type { Fixtures } from '../bridges/dusk'
import { Batch, pos } from '../nordbruecken/geometry'
import { offset, type Section } from '../world/path'

export { Batch, pos }
export type Span = { name: string; from: number; to: number }
export type Ground = (x: number, z: number) => number
export const sides = [-1, 1] as const

export function shift(f: Section, along: number, right = 0, up = 0): Section {
  return { ...f, ...offset(f, right, up, along), distance: f.distance + along }
}

export function line(x: number, y: number, z: number, dx = 1, dz = 0): Section {
  return { x, y, z, dx, dz, distance: 0 }
}

export function cross(f: Section): Section {
  return { ...f, dx: -f.dz, dz: f.dx }
}

/** A local structural core, secondary details and fine fittings. The largest
 * silhouettes cast the shadows. Tiny lattice members only receive them. */
export class Site {
  core = new Batch()
  detail = new Batch()
  fine = new Batch()
  private readonly levels: { mesh: Mesh; limit: number }[] = []
  animate?: (t: number) => void

  constructor(
    readonly group: Group,
    readonly light: Fixtures,
    readonly center: Section,
    readonly material: MeshStandardMaterial,
    readonly reach: number,
  ) {}

  add(mesh: Mesh, name: string, range: number, cast = false) {
    mesh.name = name
    mesh.castShadow = cast
    mesh.receiveShadow = true
    this.group.add(mesh)
    this.levels.push({ mesh, limit: range ** 2 })
  }

  finish(reflect: boolean) {
    // The existing water pass selects this exact name for structural bridge meshes.
    const name = reflect ? 'Überbau, Pfeiler und Seiltragwerk' : 'Tragwerk und Brüstung'
    for (const [batch, title, range] of [
      [this.core, name, this.reach],
      [this.detail, 'Querverbände und Ausstattung', 225],
      [this.fine, 'Beschläge und Stäbe', 100],
    ] as const) {
      if (!batch.empty)
        this.add(new Mesh(batch.build(), this.material), title, range, batch === this.core)
    }
    // Release construction arrays after uploading their compact typed copies.
    this.core = new Batch()
    this.detail = new Batch()
    this.fine = new Batch()
    this.group.visible = false
  }

  update(x: number, z: number, time: number) {
    const d2 = (x - this.center.x) ** 2 + (z - this.center.z) ** 2
    this.group.visible = d2 < this.reach ** 2
    if (!this.group.visible) return
    for (const { mesh, limit } of this.levels) mesh.visible = d2 < limit
    if (this.animate && d2 < 300 ** 2) this.animate(time)
  }

  dispose() {
    for (const { mesh } of this.levels) {
      if (mesh instanceof InstancedMesh) mesh.dispose()
      mesh.geometry.dispose()
    }
    this.levels.length = 0
    this.group.clear()
    this.animate = undefined
  }
}

/** Warm luminaires use the shared emissive atlas and the world's light pools. */
export function lamp(site: Site, f: Section, d: number, arm: number, h = 8.6) {
  const g = site.core
  const head = pos(f, d + arm, h)
  g.tube(pos(f, d, 0), pos(f, d, h - 0.34), 0.105, 0x626e70, 8, 0.065)
  g.tube(pos(f, d, h - 0.4), head, 0.057, 0x707e80, 6)
  g.block(f, d + arm, h + 0.03, 0.39, 1.06, 0.13, 0x535f64)
  lens(site, f, d + arm, h - 0.072, 0.32, 0.91)
}

export function lens(site: Site, f: Section, d: number, h: number, length: number, width: number) {
  site.light.lamp(pos(f, d, h))
  site.core.light.use('head', () => site.core.block(f, d, h, length, width, 0.08, 0xfff0d7))
}

/** A straight prism with a softly chamfered handhold. */
export function handrail(g: Batch, a: Vector3, b: Vector3, paint: number, radius = 0.048) {
  g.tube(a, b, radius, paint, 6, radius, false)
}
