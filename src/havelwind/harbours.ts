import { Matrix4, Mesh, type BufferGeometry, type Material } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glass, rubber, sides, spar, steel, teak, white } from '../marina/geometry'
import { amber, white as mastLight, type Plot } from '../riverlife/beacons'
import { Builder, type Plan, type Vec } from '../riverlife/geometry'
import { seeded } from '../world/path'
import { buildBootshaus, enclose } from './bootshaus'
import { harbours } from './layout'
import type { Ground } from './navigation'

const cloth = [0x476489, 0x274157, 0xa45548, 0x526b6e, 0xc3b794, 0x3e6680]
export const harbourRange = 183
const topside = [white, 0xc7d7de, 0xfff8ec, 0x284557, white, 0xe7e6dd]

/** Shared by the club boats and the two-sail day cruiser under way. */
export function shell(b: Builder, length: number, beam: number, height: number, colour: number) {
  const shape: Plan = [
    [-0.48, 0.63, 0.065],
    [-0.36, 0.86, 0],
    [-0.08, 1, 0],
    [0.18, 0.92, 0.05],
    [0.36, 0.62, 0.13],
    [0.5, 0.012, 0.26],
  ]
  const plan: Plan = shape.map(([z, w, rise]) => [length * z, w * beam * 0.5, rise! * height])
  b.band(plan, -0.34, 0.12, 0.61, 0.83, 0x2a424c, 0, 0.2, -0.15, -0.075)
  b.band(plan, 0.12, height, 0.83, 1, colour, 0.2, 1, -0.075)
  b.band(plan, height, height + 0.065, 1.014, 1.015, 0x515158, 1, 1)
  b.deck(plan, height + 0.065, 0xdedbc8, 1, 1)
}

function moored(type: string, style: number, reverse: boolean) {
  const b = new Builder(0),
    fine = new Builder(2)
  const dinghy = type === 'j',
    motor = type === 'm'
  const length = (dinghy ? 4.65 : motor ? 6.7 : 8.45) + 0.27 * style
  const beam = length * (dinghy ? 0.34 : 0.308)
  const h = dinghy ? 0.39 : 0.75
  const canvas = cloth[style]
  shell(b, length, beam, h, topside[style])
  const w = beam * 0.5
  if (dinghy) {
    // Tent cover, sewn in two slopes over the centreline.
    for (const s of sides) {
      b.quad(
        [s * w * 0.84, h + 0.07, -0.32 * length],
        [s * w * 0.88, h + 0.07, 0.18 * length],
        [0, h + 0.5, 0.2 * length],
        [0, h + 0.32, -0.32 * length],
        canvas,
        0.65,
        1,
      )
      fine.box(s * w * 0.95, h + 0.11, 0, 0.065, 0.09, 0.43 * length, teak)
    }
    b.quad(
      [-w * 0.84, h + 0.07, -0.32 * length],
      [w * 0.84, h + 0.07, -0.32 * length],
      [0.01, h + 0.32, -0.32 * length],
      [-0.01, h + 0.32, -0.32 * length],
      canvas,
    )
  } else {
    const roof = h + (motor ? 1.48 : 0.78)
    const cabin: Plan = [
      [-0.21 * length, w * 0.64],
      [0.08 * length, w * 0.66],
      [0.28 * length, w * 0.32],
    ]
    b.band(cabin, h, h + 0.31, 1, 1, white)
    b.band(cabin, h + 0.31, roof, 1, 0.84, glass, 0, 0, 0, -0.18)
    const top: Plan = cabin.map(([z, x]) => [z - 0.18, x * 0.91])
    b.deck(top, roof, white)
    b.band(top, roof - 0.093, roof, 1, 1, white)
    b.box(0, h + 0.12, -0.32 * length, beam * 0.57, 0.12, length * 0.2, teak)
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        const z = (-0.2 + j * 0.095) * length
        const pane = (x: number, y: number, v: number): Vec => [s * x * w, y, v]
        fine.pane(
          pane(0.665, h + 0.32, z),
          pane(0.675, h + 0.32, z + 0.078 * length),
          pane(0.568, roof - 0.11, z + 0.078 * length - 0.18),
          pane(0.565, roof - 0.11, z - 0.18),
          glass,
          style === 1 || style === 4 || style === 5 ? 0.68 : 0,
        )
      }
      fine.box(s * w * 0.57, h + 0.21, -0.325 * length, 0.23, 0.27, length * 0.18, white)
      // Tied fenders just above the waterline.
      for (const z of [-0.18 * length, 0.1 * length]) {
        spar(
          fine,
          [s * w * 0.95, h + 0.08, z],
          [s * w * 1.04, 0.22, z],
          0.085,
          style === 3 ? 0x244870 : white,
          0.099,
          5,
        )
      }
    }
    // Companionway, foredeck hatch, pushpit.
    fine.box(0, h + 0.37, -0.221 * length, 0.66, 0.57, 0.19, teak)
    fine.box(0, roof + 0.025, 0.04 * length, 0.62, 0.05, 0.48, glass)
    for (const s of sides) {
      const rail: Vec[] = [
        [s * w * 0.61, h + 0.1, -0.46 * length],
        [s * w * 0.6, h + 0.56, -0.46 * length],
        [s * w * 0.8, h + 0.51, -0.34 * length],
        [s * w * 0.81, h + 0.08, -0.32 * length],
      ]
      for (let j = 1; j < rail.length; j++) spar(fine, rail[j - 1], rail[j], 0.031, steel)
    }
    if (motor) {
      b.box(0, roof + 0.07, -0.035 * length, w * 1.1, 0.14, length * 0.29, canvas)
      spar(fine, [0, roof, 0], [0.09, roof + 0.96, -0.24], 0.035, steel)
    }
  }

  if (!motor) {
    const foot: Vec = [0, h + 0.1, 0.071 * length]
    const height = length * (dinghy ? 1.12 : 1.28) + h
    const head: Vec = [0, height, 0.04 * length]
    const gooseneck: Vec = [0, h + length * 0.205, foot[2]]
    const clew: Vec = [0, gooseneck[1] + 0.17, -0.354 * length]
    spar(b, foot, head, dinghy ? 0.077 : 0.11, steel, 0.062, 5)
    spar(b, gooseneck, clew, 0.12, canvas, 0.072, 4)
    spar(b, [0, h + 0.22, 0.47 * length], head, dinghy ? 0.028 : 0.052, white)
    const spreader: Vec = [0, height * 0.59, 0.055 * length]
    for (const s of sides) {
      const tip: Vec = [s * w * 0.7, spreader[1], spreader[2] - 0.1]
      spar(fine, spreader, tip, 0.042, steel)
      spar(fine, tip, head, 0.02, 0x697478)
      spar(fine, [s * w * 0.93, h + 0.1, -0.38], tip, 0.025, 0x697478)
      if (!dinghy) {
        const [x, y, z] = gooseneck
        b.quad(
          [x + s * 0.15, y, z],
          [s * 0.085, clew[1], clew[2]],
          [s * 0.085, clew[1] + 0.15, clew[2]],
          [s * 0.15, y + 0.43, z],
          canvas,
          0.6,
          1,
        )
      }
    }
    spar(fine, head, [0, h + 0.15, -0.45 * length], 0.022, rubber)
    if (!dinghy && (style % 3 === 0 || style === 5)) {
      b.lenses.push(head)
      fine.box(...head, 0.14, 0.16, 0.14, white)
    }
    fine.quad(
      [0, height - 0.15, head[2]],
      [0.43, height - 0.22, head[2] - 0.34],
      [0.43, height - 0.33, head[2] - 0.34],
      [0, height - 0.54, head[2]],
      style % 2 ? 0xb74436 : 0xe0b449,
    )
  }
  // Moor bow or stern to two separate cleats. Outer posts stand off the hull.
  const facing = reverse ? -1 : 1
  const reach = length * 0.5 + 1.86
  for (const s of sides) {
    const near: Vec = [
      s * w * (reverse ? 0.34 : 0.58),
      h + 0.16,
      -facing * length * (reverse ? 0.435 : 0.46),
    ]
    const eye: Vec = [s * w * 0.75, 0.65, -facing * (reach - 0.6)]
    const sag: Vec = [
      (eye[0] + near[0]) * 0.5,
      (eye[1] + near[1]) * 0.5 - 0.16,
      (eye[2] + near[2]) * 0.5,
    ]
    spar(fine, near, sag, 0.025, 0x83684f)
    spar(fine, sag, eye, 0.025, 0x83684f)
    fine.box(...eye, 0.24, 0.082, 0.1, steel)
    const post: Vec = [s * (w + 0.15), 1.16, facing * length * 0.53]
    spar(fine, [post[0], -0.15, post[2]], post, 0.075, 0x61534b, 0.072, 5)
    spar(fine, post, [s * w * 0.5, h + 0.13, facing * length * 0.43], 0.024, 0x735e50)
  }
  return { core: b.finish(), fine: fine.finish(), reach, w, bulbs: b.lenses }
}

function pontoon(length: number, lit: boolean) {
  const b = new Builder(0),
    fine = new Builder(2)
  const mid = length * 0.5
  b.box(0, 0.23, mid, 1.42, 0.53, length, 0x5d5549)
  b.box(0, 0.533, mid, 1.61, 0.086, length, 0xb39975)
  const n = Math.max(1, Math.ceil(length / 8))
  for (let j = 0; j <= n; j++) {
    const sign = j % 2 ? 1 : -1
    const z = 0.31 + ((length - 0.62) * j) / n
    b.box(0.74 * sign, 0.56, z, 0.21, 1.52, 0.21, 0x625e55)
    b.box(0.74 * sign, 1.32, z, 0.23, 0.09, 0.23, white)
    if (j < n) {
      const x = -sign * 0.51
      fine.box(x, 0.95, z, 0.27, 0.76, 0.32, 0xdddfd8)
      fine.box(x, 1.32, z, 0.31, 0.095, 0.35, 0x38698a)
      fine.box(x, 1.216, z, 0.292, 0.076, 0.336, white, lit ? 0.66 : 0)
      if (lit && j % 3 === 0) b.lenses.push([x, 1.24, z])
    }
  }
  for (const s of sides) fine.box(s * 0.749, 0.295, mid, 0.13, 0.168, length, rubber)
  // Wide alternating planks only up close. Metal ladder at the outer end.
  for (let z = 0.14; z < length - 0.12; z += 0.52) {
    fine.quad(
      [-0.78, 0.581, z],
      [0.78, 0.581, z],
      [0.78, 0.581, z + 0.24],
      [-0.78, 0.581, z + 0.24],
      0xa48b70,
    )
  }
  if (length > 12) {
    for (const x of [-0.31, 0.31]) {
      spar(fine, [x, 0.52, 0.57], [x, 1.17, 0.23], 0.042, steel)
      spar(fine, [x, 1.17, 0.23], [x, 1.14, -0.2], 0.042, steel)
      spar(fine, [x, 1.14, -0.2], [x, -0.21, -0.2], 0.042, steel)
    }
    for (const y of [0.12, 0.42]) fine.box(0, y, -0.2, 0.69, 0.07, 0.08, steel)
  }
  return { core: b.finish(), fine: fine.finish(), bulbs: b.lenses }
}

type Model = { core: BufferGeometry; fine: BufferGeometry; bulbs: Vec[] }

/** Sort the index by detail so each group needs just one draw at any LOD. */
export function buildHarbours(material: Material, ground: Ground) {
  const models = new Map<string, ReturnType<typeof moored>>()
  const random = seeded(9925)
  const groups = []
  const transform = new Matrix4()
  for (const [name, axes] of harbours) {
    const core: BufferGeometry[] = [],
      detail: BufferGeometry[] = []
    const bulbs: Vec[] = []
    function place(model: Model, x: number, z: number, dx: number, dz: number) {
      transform.makeRotationY(Math.atan2(dx, dz)).setPosition(x, 0, z)
      core.push(model.core.clone().applyMatrix4(transform))
      detail.push(model.fine.clone().applyMatrix4(transform))
      for (const [u, h, v] of model.bulbs) bulbs.push([x + u * dz + v * dx, h, z - u * dx + v * dz])
    }
    // The one harbour in plain view of the road follows its survey instead.
    const surveyed = name === 'Am Bootshaus'
    if (surveyed) {
      const site = buildBootshaus(ground)
      core.push(...site.core)
      detail.push(...site.fine)
      bulbs.push(...site.bulbs)
    }
    for (const [x, z, endX, endZ, left, right] of surveyed ? [] : axes) {
      const len = Math.hypot(endX - x, endZ - z)
      const dx = (endX - x) / len,
        dz = (endZ - z) / len
      const wet = (u: number, v: number) => ground(x + u * dx - v * dz, z + u * dz + v * dx) <= 0
      if (!wet(0.5 * len, 0) && !wet(0.1 * len, 0) && !wet(0.9 * len, 0)) continue
      const pier = pontoon(len, len > 17 && random() < 0.79)
      place(pier, x, z, dx, dz)
      pier.core.dispose()
      pier.fine.dispose()
      for (const side of sides) {
        const slots = side > 0 ? right : left
        for (let i = 0; i < slots.length; i++) {
          const type = slots[i]
          if (type === '-') continue
          const style = Math.floor(random() * 6)
          const reverse = random() < 0.32
          const key = type + style + reverse
          let model = models.get(key)
          if (!model) {
            model = moored(type, style, reverse)
            models.set(key, model)
          }
          const u = (len * (i + 0.5)) / slots.length
          const { reach, w } = model
          let clear = true
          for (let v = 1.6; v < 2 * reach - 1; v += 0.9) {
            if (!wet(u, side * v) || !wet(u - w, side * v) || !wet(u + w, side * v)) {
              clear = false
              break
            }
          }
          if (!clear) continue
          const heading = reverse ? -side : side
          place(
            model,
            x + u * dx - reach * side * dz,
            z + u * dz + reach * side * dx,
            -dz * heading,
            dx * heading,
          )
        }
      }
    }
    if (!core.length) continue
    const coarse = core.reduce((n, g) => n + g.index!.count, 0)
    const parts = core.concat(detail)
    const geo = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    geo.computeBoundingSphere()
    if (surveyed) enclose(geo)
    const { center, radius } = geo.boundingSphere!
    const mesh = new Mesh(geo, material)
    mesh.name = name
    mesh.receiveShadow = true
    groups.push({
      mesh,
      update(x: number, z: number) {
        const d = Math.hypot(center.x - x, center.z - z) - radius
        mesh.visible = d < harbourRange
        geo.setDrawRange(0, d < 96 ? geo.index!.count : coarse)
      },
      light(plot: Plot) {
        if (!mesh.visible) return
        for (const [x, y, z] of bulbs) {
          if (y > 3) plot(x, y, z, mastLight, 255, 0.56)
          else if (geo.drawRange.count > coarse) plot(x, y, z, amber, 136, 0.72)
        }
      },
      capacity: bulbs.length,
    })
  }
  for (const m of models.values()) {
    m.core.dispose()
    m.fine.dispose()
  }
  return groups
}
