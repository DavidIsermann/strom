import { Group, Mesh, MeshStandardMaterial } from 'three'
import { sections, spans, underpasses } from '../havel-course'
import { azimuth, Batch, type P } from '../messe/geometry'
import type { Circuit } from '../world/course'
import { offset, type Path, type XYZ } from '../world/path'
import type { Stage } from '../world/renderer'
import { roadWidth } from './profile'
import { sites } from './sites'

type Disc = { x: number; z: number; radius: number }
type Ground = (x: number, z: number) => number
type Road = { path: Path; clearance: number }
type Pole = XYZ & { station: number; kind: number; yaw: number; height: number }

export function lightsAlong(
  course: Circuit,
  ground: Ground,
  blocked: readonly Disc[],
  traffic: readonly Road[],
) {
  const section = roadWidth(sections, spans)
  const poles: Pole[] = []
  for (const [dm, x10, z10, kind] of sites) {
    const s = dm / 10
    if (
      spans.some((b) => s >= b.from - 16 && s <= b.to + 16) ||
      underpasses.some((b) => s >= b.from - 18 && s <= b.to + 18)
    )
      continue
    const p = course.at(s, 4)
    const lateral = (z10 * 0.1 - p.z) * p.dx - (x10 * 0.1 - p.x) * p.dz
    const side = lateral < 0 ? -1 : 1
    const w = section(s)
    const edge = side < 0 ? -w.left : w.right
    // Preserve the longitudinal spacing of the survey. Shift the few
    // lights inside our wider cycle lane onto the outside of its kerb.
    const bays = side > 0 && ((s > 16425 && s < 19190) || (s > 20870 && s < 22038))
    const distance = Math.max(Math.abs(lateral), edge + 1.04, side > 0 ? 3.37 : 4.15, bays ? 6.24 : 0)
    const { x, z } = offset(p, distance * side)
    if (blocked.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (b.radius + 0.22) ** 2)) continue
    if (traffic.some((r) => r.path.project({ x, z }).separation < r.clearance)) continue
    if (poles.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 6.5 ** 2)) continue
    const y = ground(x, z)
    if (y < 0.3 || !Number.isFinite(y) || Math.abs(y - p.y) > 3.75) continue
    const height =
      kind === 2 || kind === 3
        ? 4.08
        : kind === 1
          ? 6.15
          : kind >= 4
            ? 9.38
            : w.avenue > 0.5
              ? 7.53
              : 8.17
    poles.push({
      x,
      y,
      z,
      station: s,
      kind,
      height,
      yaw: Math.atan2(p.dx, p.dz) + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5),
    })
  }
  return poles
}

function lamp(b: Batch, p: Pole, lights: XYZ[]) {
  const { x, y, z, height, kind, yaw } = p
  const transform = azimuth(yaw, x, z)
  const point = (h: number, r = 0) => transform(0, y + h, r)
  const cap = kind === 2 || kind === 3
  const lacquer = kind === 3 ? 0x32443f : kind === 2 ? 0x515557 : 0x858681
  const dark = kind === 3 ? 0x282e2e : 0x656763
  const crown = kind === 3 ? 0x303c37 : 0x838981
  const mast = cap ? height - 0.27 : height - 0.43
  const plain = kind === 1
  const foot = (r: number, h: number, n: number): P =>
    transform(r * Math.cos((n * Math.PI) / 3), y + h, r * Math.sin((n * Math.PI) / 3))
  // Taper the shaft and mount the inspection collar at the real foot.
  b.level = 0
  for (let i = 0; i < 6; i++)
    b.face(
      foot(0.084, -0.56, i),
      foot(0.084, -0.56, i - 1),
      foot(0.044, mast, i - 1),
      foot(0.044, mast, i),
      lacquer,
    )
  if (cap) {
    for (let i = 0; i < 6; i++) {
      b.face(
        foot(0.126, mast - 0.03, i),
        foot(0.126, mast - 0.03, i - 1),
        foot(0.21, mast + 0.33, i - 1),
        foot(0.21, mast + 0.33, i),
        0xe2dfd3,
        1,
      )
      b.face(
        foot(0.279, mast + 0.33, i),
        foot(0.279, mast + 0.33, i - 1),
        foot(0.12, mast + 0.46, i - 1),
        foot(0.12, mast + 0.46, i),
        crown,
      )
    }
    b.box(x, z, 0.19, 0.19, y + mast + 0.43, y + mast + 0.51, crown)
    lights.push({ x, y: y + mast + 0.08, z })
  } else {
    const n = kind === 4 ? 2 : kind === 5 ? 3 : 1
    for (let arm = 0; arm < n; arm++) {
      const angle = yaw + (arm * 2 * Math.PI) / n
      const axis = azimuth(angle, x, z)
      const reach = plain ? 0.73 : kind >= 4 ? 2.16 : 1.82
      let start = point(mast - 0.04)
      for (const [r, h] of [
        [0.06, -0.2],
        [0.24, 0],
        [0.48, 0.06],
        [reach, 0.12],
      ]) {
        const end = axis(0, y + height + h, r)
        b.beam(start, end, 0.083, arm === 0 ? lacquer : dark)
        start = end
      }
      const [u, h, v] = start
      b.box(u, v, 0.313, 0.78, h - 0.119, h + 0.019, crown, 0, angle)
      b.box(u, v, 0.248, 0.635, h - 0.157, h - 0.116, 0xf2eee3, 1, angle)
      lights.push({ x: u, y: h - 0.176, z: v })
      b.level = 1
      b.box(u, v, 0.236, 0.51, h + 0.017, h + 0.049, 0xb0b3b0, 0, angle)
      b.level = 0
    }
  }
  b.level = 2
  for (let i = 0; i < 6; i++)
    b.face(
      foot(0.125, -0.31, i),
      foot(0.125, -0.31, i - 1),
      foot(0.093, 0.52, i - 1),
      foot(0.093, 0.52, i),
      dark,
    )
  b.box(x, z, 0.136, 0.178, y + 0.65, y + 1.02, 0x555952, 0, yaw)
  b.box(x, z, 0.173, 0.181, y + 1.07, y + 1.14, 0xddd8c9, 0, yaw)
  b.box(x, z, 0.164, 0.165, y + 1.15, y + 1.181, 0xab4435, 0, yaw)
}

export function createHavelLights(poles: Pole[]): Stage {
  const root = new Group()
  root.name = 'Berlin · Öffentliche Beleuchtung'
  const lamps: XYZ[] = []
  const batches = new Map<number, Batch>()
  for (const p of poles) {
    const section = Math.floor(p.station / 233)
    let batch = batches.get(section)
    if (!batch) batches.set(section, (batch = new Batch()))
    lamp(batch, p, lamps)
  }
  const material = new MeshStandardMaterial({ vertexColors: true, metalness: 0.26, roughness: 0.65 })
  const dusk = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.streetDusk = dusk
    shader.vertexShader =
      'attribute vec3 surface;varying float fixture;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n fixture=surface.z;',
      )
    shader.fragmentShader =
      'varying float fixture;uniform float streetDusk;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance+=vec3(3.2,1.97,.78)*fixture*streetDusk;',
      )
  }
  const cells = Array.from(batches, ([at, b]) => {
    const { geometry, counts } = b.build()
    const { center, radius } = geometry.boundingSphere!
    const mesh = new Mesh(geometry, material)
    mesh.name = 'Straßenleuchten · ' + at
    root.add(mesh)
    return { mesh, center, radius, counts }
  })
  return {
    root,
    lamps,
    setDusk(active) {
      dusk.value = Number(active)
    },
    update(x, z) {
      for (const { mesh, center, radius, counts } of cells) {
        const distance = Math.hypot(center.x - x, center.z - z) - radius
        mesh.visible = distance < 345
        mesh.castShadow = distance < 62
        mesh.receiveShadow = distance < 84
        mesh.geometry.setDrawRange(0, counts[distance < 68 ? 2 : distance < 133 ? 1 : 0])
      }
    },
    dispose() {
      root.removeFromParent()
      for (const { mesh } of cells) mesh.geometry.dispose()
      root.clear()
      material.dispose()
    },
  }
}
