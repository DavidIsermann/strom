import {
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three'
import { Batch, type P } from './geometry'

// 05L, displaced threshold and heading derived from the projected runway centreline.
// 35.36 m NHN at threshold, local water datum 26.4 m. The aircraft flies along -Z.
const yaw = -Math.atan2(1675.46, 1273.7)
const sin = Math.sin(yaw),
  cos = Math.cos(yaw)
export const threshold = { x: -1248.75, z: -6151.56, dx: sin, dz: cos }
const paint = 0xe9e9e5,
  underside = 0xa2acb0,
  stripe = 0x126e7a,
  dark = 0x222931

function airframe() {
  const b = new Batch()
  // Stations are (longitudinal position, centre height, radius) in metres.
  function shell(x: number, stations: P[], count: number, color: number) {
    function ring([z, y, r]: P, i: number): P {
      const t = (i * 2 * Math.PI) / count
      return [x + r * Math.cos(t), y + r * Math.sin(t), z]
    }
    for (let j = 1; j < stations.length; j++)
      for (let i = 0; i < count; i++) {
        const lo = stations[j - 1],
          hi = stations[j]
        const tint =
          x !== 0
            ? j === 1
              ? 0x6a747d
              : j === 2
                ? paint
                : j > 5
                  ? dark
                  : color
            : i >= count * 0.62 && i < count * 0.9
              ? underside
              : color
        b.face(ring(lo, i), ring(lo, i + 1), ring(hi, i + 1), ring(hi, i), tint)
      }
    // Close the fuselage and the recessed inlet and exhaust of each nacelle.
    for (const end of [stations[0], stations[stations.length - 1]]) {
      const centre: P = [x, end[1], end[0]]
      for (let i = 0; i < count; i++)
        b.face(ring(end, i), ring(end, i + 1), centre, null, x === 0 ? color : dark)
    }
  }
  shell(
    0,
    [
      [-18.8, -0.52, 0.11],
      [-18.5, -0.51, 0.7],
      [-17.85, -0.45, 1.14],
      [-16.9, -0.35, 1.48],
      [-15.5, -0.16, 1.78],
      [-14, 0, 1.94],
      [-11, 0, 1.98],
      [9.6, 0, 1.98],
      [12, 0.24, 1.74],
      [15, 0.7, 1.21],
      [18.6, 1.15, 0.22],
    ],
    16,
    paint,
  )
  for (const s of [-1, 1]) {
    // Swept wing, deployed trailing edge flaps, winglet and horizontal stabiliser.
    const tip: P = [s * 17.65, 0.78, 5.75],
      end: P = [s * 17.65, 0.8, 7.2]
    const nose: P = [s * 1.35, -0.73, -4.5],
      heel: P = [s * 1.35, -0.76, 3.8]
    const kink: P = [s * 6.7, -0.34, 3.67]
    b.face(nose, tip, end, kink, 0xc3cace)
    b.face(nose, kink, heel, null, 0xb7bdc3)
    b.face(nose, tip, [s * 17.65, 0.61, 6.17], [s * 1.35, -1.23, -3.3], 0x8e989e)
    b.face([s * 1.35, -1.23, -3.3], [s * 17.65, 0.61, 6.17], end, heel, underside)
    b.face(tip, end, [s * 17.94, 3.05, 8], [s * 17.94, 3.05, 7.31], stripe)
    b.face(heel, kink, [s * 6.7, -0.92, 4.84], [s * 1.35, -1.44, 5.13], paint)
    b.face(kink, [s * 13.4, 0.39, 5.81], [s * 13.4, 0.05, 6.47], [s * 6.7, -0.92, 4.84], 0x909ca4)
    b.face([0, 1, 11.4], [s * 6.3, 1.94, 16.9], [s * 6.3, 1.94, 18.1], [0, 1, 16.5], paint)
    b.face(
      [s * 0.14, 1.3, 9.2],
      [s * 0.07, 8.15, 15.77],
      [s * 0.07, 8.15, 18.23],
      [s * 0.14, 1.3, 17.6],
      stripe,
    )
    b.face(
      [s * 0.16, 3.2, 11],
      [s * 0.16, 4.41, 12.15],
      [s * 0.16, 6.48, 18.1],
      [s * 0.16, 5.36, 18],
      0x88cede,
    )
    b.face(
      [s * 0.06, 0.53, -17.97],
      [s * 1.32, 0.42, -17.1],
      [s * 1.25, 1.02, -15.86],
      [s * 0.09, 1, -17.06],
      dark,
    )
    b.face(
      [s * 1.32, 0.42, -17.1],
      [s * 1.69, 0.36, -15.86],
      [s * 1.54, 0.99, -15.25],
      [s * 1.25, 1.02, -15.86],
      dark,
    )
    b.level = 1
    for (let i = 0; i < 32; i++) {
      const z = -12.1 + 0.702 * i
      b.face(
        [s * 1.99, 0.16, z],
        [s * 1.99, 0.16, z + 0.25],
        [s * 1.94, 0.52, z + 0.25],
        [s * 1.94, 0.52, z],
        dark,
      )
    }
    b.level = 0
    const x = s * 5.87
    b.box(x, -1.45, 0.42, 3.7, -2.16, -0.39, underside)
    shell(
      x,
      [
        [-4.76, -1.96, 0.82],
        [-5.12, -1.96, 1.04],
        [-4.92, -1.96, 1.21],
        [-3.97, -1.96, 1.34],
        [-2.4, -1.96, 1.24],
        [-1.39, -1.96, 0.97],
        [-1.35, -1.96, 0.76],
        [-0.65, -1.96, 0.52],
      ],
      10,
      stripe,
    )
    b.beam([s * 2.35, -0.91, 1.3], [s * 3.71, -3.54, 1.68], 0.25, 0x849198)
    b.beam([s * 3.71, -0.8, 1.51], [s * 3.71, -3.54, 1.68], 0.34, 0xabb2b7)
  }
  b.beam([0, -1.85, -12.1], [0, -3.64, -12.32], 0.22, underside)
  for (const x of [-3.71, 0, 3.71]) {
    const z = x ? 1.68 : -12.32
    for (const s of [-1, 1]) {
      const r = x ? 0.57 : 0.43
      const rim = (i: number, side: number): P => [
        x + s * 0.32 + side,
        -4.1 + r + r * Math.cos((i * Math.PI) / 4),
        z + r * Math.sin((i * Math.PI) / 4),
      ]
      b.level = 1
      for (let i = 0; i < 8; i++) {
        b.face(rim(i, -0.18), rim(i + 1, -0.18), rim(i + 1, 0.18), rim(i, 0.18), dark)
        b.face(rim(i, s * 0.18), rim(i + 1, s * 0.18), [x + s * 0.5, -4.1 + r, z], null, 0x44484a)
      }
    }
  }
  return b.build()
}

// A faint penumbra follows the terrain close to the camera. The renderer's
// moving shadow camera only covers the immediate surroundings of the rider.
function projection() {
  const shape = new PlaneGeometry(48, 48, 24, 24).rotateX(-Math.PI / 2)
  const pos = shape.getAttribute('position')
  const rgba: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const u = Math.abs(pos.getX(i)),
      v = pos.getZ(i)
    const body = Math.max(u - 1.95, Math.abs(v) - 17.65)
    const wing = Math.max(u - 17.5, Math.abs(v - 0.43 * u) - 3.4 + 0.12 * u)
    const tail = Math.max(u - 6.2, Math.abs(v - 14 - 0.53 * u) - 1.9)
    rgba.push(0.012, 0.017, 0.025, Math.max(0, Math.min(1, 0.5 - Math.min(body, wing, tail) / 4)))
  }
  shape.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  const shadow = new Mesh(
    shape,
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  )
  shadow.rotation.y = yaw
  shadow.name = 'Anflug · Bodenschatten'
  shadow.visible = false
  return shadow
}

export function approach(ground: (x: number, z: number) => number) {
  const { geometry, counts } = airframe()
  const jet = new Mesh(
    geometry,
    new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.48 }),
  )
  jet.name = 'Düsseldorf · Anflug 05L'
  jet.visible = false
  const shadow = projection()
  const sun = new Vector3()
  function update(x: number, z: number, time: number, dusk: boolean) {
    shadow.visible = false
    jet.visible = false
    // One fly-by per 233 seconds. The touchdown and roll-out are far inland.
    const d = (97 - (time % 233)) * 70
    if (d < -1250) return
    const px = threshold.x + d * sin,
      pz = threshold.z + d * cos
    const distance = (px - x) ** 2 + (pz - z) ** 2
    if (distance > 3100 ** 2) return
    // Smoothly round the three-degree glide into a level roll, gear 4.1 m below centre.
    const h = d > -210 ? d + 291 : Math.max(0, d + 372) ** 2 / 324
    const y = 9 + 4.1 + Math.tan(Math.PI / 60) * h
    jet.position.set(px, y, pz)
    jet.rotation.set(0.046 * Math.min(1, Math.max(0, (d + 540) / 200)), yaw, 0, 'YXZ')
    jet.geometry.setDrawRange(0, counts[distance < 720 ** 2 ? 1 : 0])
    jet.visible = true
    if (dusk || distance > 920 ** 2 || d < 0) return
    const light = jet.parent?.parent?.children.find((obj) => obj instanceof DirectionalLight)
    if (!(light instanceof DirectionalLight)) return
    sun.subVectors(light.position, light.target.position).normalize()
    if (sun.y < 0.19) return
    const offset = (y - ground(x, z)) / sun.y
    const sx = px - offset * sun.x,
      sz = pz - offset * sun.z
    const distanceToShadow = Math.hypot(sx - x, sz - z)
    if (distanceToShadow > 215 || ground(sx, sz) < 0.2) return
    shadow.position.set(sx, 0, sz)
    const pos = shadow.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        v = pos.getZ(i)
      pos.setY(i, ground(sx + u * cos + v * sin, sz + v * cos - u * sin) + 0.045)
    }
    pos.needsUpdate = true
    shadow.geometry.computeBoundingSphere()
    shadow.material.opacity = 0.23 * Math.min(1, (215 - distanceToShadow) / 80)
    shadow.visible = true
  }
  function dispose() {
    geometry.dispose()
    jet.material.dispose()
    shadow.geometry.dispose()
    shadow.material.dispose()
  }
  return { jet, shadow, update, dispose }
}
