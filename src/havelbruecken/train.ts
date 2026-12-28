import { DynamicDrawUsage, InstancedMesh, Matrix4 } from 'three'
import { wrap, type Path } from '../world/path'
import { Batch, line, pos, shift, sides, type Ground, type Site } from './model'

const red = 0xad302c,
  cream = 0xf6cb77,
  rubber = 0x293034,
  glass = 0x374a53
const pitch = 18.35

// One short Berlin electric multiple unit. Four cars follow the curve
// independently. The wheels and shoe gear are below the sill.
function car() {
  const g = new Batch()
  const f = line(0, 0, 0)
  const a = shift(f, -8.99),
    b = shift(f, 8.99)
  g.box(a, b, 0, 0.89, 2.77, 0.57, red, true)
  g.box(a, b, 0, 1.52, 2.92, 0.76, red, true)
  g.box(a, b, 0, 2.51, 2.936, 1.25, cream, true)
  g.box(a, b, 0, 3.151, 2.941, 0.108, red, true)
  g.profile(
    a,
    b,
    [
      [-1.464, 3.195],
      [-1.387, 3.44],
      [-1.045, 3.582],
      [1.045, 3.582],
      [1.387, 3.44],
      [1.464, 3.195],
    ],
    0xa6a59f,
    true,
  )
  g.block(f, 0, 0.61, 10.32, 2.14, 0.531, rubber)
  for (const k of sides) {
    const truck = shift(f, k * 6.11)
    g.block(truck, 0, 0.54, 3.45, 2.39, 0.54, rubber)
    for (const j of sides) {
      const axle = shift(truck, j * 1.075)
      g.tube(pos(axle, -1.03, 0.389), pos(axle, 1.03, 0.389), 0.389, 0x444442, 10)
    }
    const vent = shift(f, k * 5.2)
    g.block(vent, 0, 3.626, 3.5, 1.83, 0.135, 0x777e7a)
    for (let i = 0; i < 6; i++)
      g.block(shift(vent, i * 0.285 - 0.74), 0, 3.71, 0.123, 1.29, 0.047, 0x4e5659)
    for (const x of [-7.64, -3.15, -1.96, 1.96, 3.15, 7.64]) {
      const frame = shift(f, x)
      const width = Math.abs(x) > 7 ? 1.32 : 1.04
      g.block(frame, 1.474 * k, 2.49, width, 0.043, 1.062, rubber)
      g.light.use('cabin', () => g.block(frame, 1.508 * k, 2.49, width - 0.116, 0.044, 0.951, glass))
    }
    for (const x of [-5.52, 0, 5.52]) {
      const door = shift(f, x)
      g.block(door, k * 1.48, 2.042, 1.494, 0.045, 2.24, 0xc0b897)
      for (const j of sides) {
        const panel = shift(door, j * 0.364)
        g.block(panel, k * 1.507, 2.48, 0.61, 0.038, 0.99, rubber)
        g.light.use('cabin', () => g.block(panel, k * 1.528, 2.48, 0.514, 0.036, 0.89, glass))
      }
      g.block(door, k * 1.511, 2.04, 0.037, 0.021, 2.21, rubber)
    }
    const end = shift(f, k * 8.985)
    g.block(end, 0, 2.523, 0.084, 2.654, 1.371, rubber)
    g.block(end, 0, 1.38, 0.13, 2.67, 0.221, 0x9e2624)
    for (const j of sides) {
      g.block(shift(end, k * 0.055), j * 0.602, 2.415, 0.047, 1.13, 0.913, glass)
      g.light.use(k > 0 ? 'front' : 'tail', () =>
        g.block(
          shift(end, k * 0.092),
          j * 1.032,
          1.509,
          0.083,
          0.32,
          0.172,
          k > 0 ? 0xffefe3 : 0xf24127,
        ),
      )
    }
    g.light.use('display', () => g.block(shift(end, k * 0.086), 0, 3.041, 0.062, 1.16, 0.093, 0xd18d37))
  }
  return g.build()
}

export function service(site: Site, track: Path, railhead: number, ground: Ground) {
  const mesh = new InstancedMesh(car(), site.material, 4)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  site.add(mesh, 'S-Bahn · Messe Süd', 300, true)
  const matrix = new Matrix4()
  const stop = track.project({ x: 1415, z: -941 }).distance
  // The simplified terrain can fill the cutting west of the station.
  // In that case the first visible cars emerge below the glazed concourse.
  const west = track.project({ x: 1348, z: -966 }).distance
  let entry = pitch / 2
  for (let s = 0; s < west; s += 4) {
    const f = track.position(s)
    if (ground(f.x, f.z) > f.y + railhead + 0.18) {
      entry = west
      break
    }
  }
  const speed = 14,
    brake = 14,
    dwell = 12,
    arrival = stop / speed + brake / 2
  site.animate = (time) => {
    const t = wrap(time + arrival + dwell + 7.5, 112) - arrival
    // Continuous position and velocity at arrival, departure and cruise.
    const dt = t < 0 ? t : Math.max(0, t - dwell)
    const run = Math.abs(dt)
    const head =
      stop + Math.sign(dt) * speed * (run < brake ? (run * run) / (2 * brake) : run - brake / 2)
    mesh.visible = head >= entry && head <= track.length + pitch * 2.5
    if (!mesh.visible) return
    mesh.count = 0
    for (let j = 0; j < 4; j++) {
      const s = head - pitch * j
      if (s < entry || s > track.length - pitch / 2) continue
      const f = track.at(s, 6)
      const p = pos(f, 0, railhead)
      const slope = (track.position(s + 6).y - track.position(s - 6).y) / 12
      matrix.makeRotationY(-Math.atan2(f.dz, f.dx))
      matrix.multiply(incline.makeRotationZ(slope)).setPosition(p)
      mesh.setMatrixAt(mesh.count++, matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  const incline = new Matrix4()
}
