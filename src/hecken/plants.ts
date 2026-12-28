import { Color, Vector3 } from 'three'
import { clamp, mix, offset, Path, seeded } from '../world/path'
import { wittlaer759 } from '../world/course'
import type { Ground } from '../deichweg/profile'
import { Layer, type Frame } from './batch'
import { twigs } from './atlas'
import { gardenReach, gardenSpan, plantGardens } from './gardens'

// Open farmland first, then the continuous, taller garden edge below Wittlaer.
// Positive offsets are on the river side, at the toes of the groynes.
type Run = [from: number, to: number, edge: number, height: number]
const runs: Run[] = [
  [21108, 21133, -4.7, 1.97],
  [21146, 21155, -4.2, 1.64],
  [23098, 23112, -4.1, 1.65],
  [23143, 23163, -4.4, 2.1],
  [24371, 24375, 5.6, 1.15],
  [24454, 24458, 5.8, 1.04],
  [24450, 24660, -2.37, 3.8],
  [24534, 24540, 5.2, 1.14],
  [24619, 24623, 5.5, 0.93],
  [24700, 24703, 5.4, 1.22],
]
const wood = new Color(0x685748),
  pale = new Color(0x9b8e79)
const foliage = [0x6a8040, 0x627b3b, 0x526d3e, 0x77865a].map((c) => new Color(c))
const meadow = [0x727d45, 0x556932, 0x8d8a52].map((c) => new Color(c))
const forward = new Vector3(0, 0.35, -0.94)

function smooth(t: number) {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

function sites(path: Path, ground: Ground) {
  const frames: Frame[] = []
  for (const [from, to, offsetMetres, max] of runs) {
    const random = seeded(from)
    const side = Math.sign(offsetMetres)
    const main = from < wittlaer759 && to > wittlaer759
    for (let s = from + 0.51; s < to; s += (0.98 + random() * 0.83) * (side > 0 ? 0.72 : 1)) {
      const at = path.at(s)
      // Broaden the recess ahead of the parallel board. Its whole face
      // should be visible while still approaching from the north.
      const relative = s - wittlaer759
      const recess = smooth((relative + 13) / 7) * smooth((8.7 - relative) / 3.2)
      const edge =
        Math.abs(offsetMetres) + random() * 0.12 + 0.04 * (1 + Math.sin(0.57 * s)) + 0.81 * recess
      const scale = main ? 1 : 0.72
      const foot = offset(at, side * (edge + scale))
      const floor = ground(foot.x, foot.z)
      const dip = smooth(Math.min(s - from, to - s) / 4)
      let height = max * (0.64 + 0.27 * dip + 0.089 * random())
      if (main) {
        const heightField =
          3.04 + 0.42 * Math.sin(s * 0.287) + 0.32 * Math.cos(s * 0.71) + 0.23 * Math.cos(s * 0.115)
        height = mix(
          clamp(heightField + 0.48 * (random() - 0.5), 2, 3.8),
          3.49 + 0.08 * random(),
          recess,
        )
        height *= 0.76 + 0.24 * dip
      }
      // Between the gardens a willow in view for longer would keep all of them in the draw range.
      const reach = s > gardenSpan.from && s < gardenSpan.to ? gardenReach : undefined
      frames.push({ at, floor, edge, side, height, reach })
    }
  }
  return frames.sort((a, b) => a.at.distance - b.at.distance)
}

/** A stool has several crooked upright rods. Heavy branches fill the
 * interior. Lighter laterals grow beyond these into the sunny field edge. */
export function grow(path: Path, ground: Ground) {
  const crown = new Layer('Kronen', 157, true),
    branches = new Layer('Zweige', 37, true),
    shoots = new Layer('Triebspitzen', 19, false),
    skirt = new Layer('Saum', 16, false)
  const layers = [crown, branches, shoots, skirt]
  const gardens = plantGardens(path, ground, { crown, branches, shoots, skirt })
  for (const frame of sites(path, ground)) {
    const { at, side, edge, height: h } = frame
    const s = at.distance,
      willow = side > 0
    // Strictly in course order, so that one short draw range covers both.
    while (gardens.length && gardens[0].s < s) gardens.shift()!.draw()
    const random = seeded(Math.round(s * 21367))
    const jitter = (n: number) => (2 * random() - 1) * n
    const scale = willow ? 0.65 : clamp(h * 0.34, 0.77, 1.12)
    const center = edge + scale * (1.15 + jitter(0.11))
    const family = willow ? 3 : Math.floor(s * 0.138) % 3
    const tint = foliage[family].clone().multiplyScalar((willow ? 1.14 : 0.9) + jitter(0.22))
    const light = (value: number) => tint.clone().multiplyScalar(value * (1 + jitter(0.22)))
    const tile = (tier: number) => 4 * tier + (random() < 0.76 ? family : Math.floor(4 * random()))
    const open = !willow && Math.sin(0.374 * s) + 0.6 * Math.cos(0.14 * s) > 0.38
    const hem = open ? 0.23 + random() * 0.12 : -0.03 + random() * 0.095
    const place = (x: number, y: number, z: number) => new Vector3(scale * x, h * y, center + scale * z)

    // Interleaving boughs, sloping to different heights. No closed hull
    // remains when looking into the interior or up through the crown.
    for (let j = 0; j < 12; j++) {
      const phi = j * 2.4 + jitter(0.55)
      const a = Math.cos(phi),
        b = Math.sin(phi)
      const low = j < 5
      const y = low ? hem + 0.35 + jitter(0.09) : 0.91 + jitter(0.08)
      const base = place(jitter(0.31), low ? -0.08 : 0.28 + jitter(0.11), jitter(0.19))
      const tip = place(0.99 * a, y, 0.84 * b)
      const normal = new Vector3(a, 0.46 + y * 0.62, b).normalize()
      crown.spray(
        frame,
        base,
        tip,
        scale * (1.64 + jitter(0.2)),
        phi + 1.57 + jitter(0.68),
        normal,
        light(0.36 + 0.34 * y),
        tile(0),
        0.34,
        random(),
      )
    }

    for (let j = 0; j < 4; j++) {
      const a = (j - 1.5) * 0.43
      const base = place(jitter(0.33), -0.1, -0.38 + jitter(0.31))
      const knee = place(a * 0.51 + jitter(0.16), 0.21, -0.37 + jitter(0.24))
      const fork = place(a + jitter(0.21), 0.47, -0.28 + jitter(0.22))
      const top = place(a + jitter(0.18), 0.84 + jitter(0.09), jitter(0.32))
      branches.cane(frame, [base, knee, fork, top], (0.026 + random() * 0.027) * scale, wood, random())
      for (let k = 0; k < 6; k++) {
        const back = k === 0
        const rise = k === 5
        const t = back ? 0.71 : mix(hem + 0.12, 0.9, (k - 1) / 4)
        const y = t + jitter(rise ? 0.04 : 0.081)
        const reach = rise ? -0.32 + jitter(0.38) : back ? 0.94 : -0.8 - jitter(0.29)
        const joint = place(a + jitter(0.17), y - (rise ? 0.25 : 0.14 + jitter(0.16)), reach * 0.4)
        if (rise) joint.lerp(fork, 0.42)
        const tip = place(a + jitter(0.44), y, reach)
        const normal = new Vector3(
          a + jitter(0.57),
          0.24 + Math.max(0, y - 0.57) * 2.1 + jitter(0.3),
          reach,
        ).normalize()
        const angle = jitter(1.37)
        branches.spray(
          frame,
          joint,
          tip,
          scale * (0.95 + jitter(0.26)),
          angle,
          normal,
          light(0.38 + 0.55 * y),
          tile(1),
          0.59,
          random(),
        )
        if (back) continue
        if (k === 1 || k === 3 || rise) {
          const start = k === 1 ? knee : rise ? top : fork
          shoots.cane(frame, [start, joint, tip], 0.016 * scale, pale, random())
        }
        // Three finer, splayed tips per bough. Some droop or cross their
        // neighbour. Longer silvery leaves at the river bend down furthest.
        for (let m = 0; m < 3; m++) {
          const root = joint.clone().lerp(tip, 0.49 + 0.43 * random())
          const incline = rise ? 0.28 : willow ? -0.04 : 0.055
          const end = root
            .clone()
            .add(
              new Vector3(
                (m - 1) * 0.29 + jitter(0.15),
                incline + jitter(rise ? 0.14 : 0.28),
                jitter(0.13) - 0.23,
              ).multiplyScalar(scale),
            )
          const facing = normal
            .clone()
            .add(new Vector3(jitter(0.53), jitter(0.61), jitter(0.38)))
            .normalize()
          shoots.spray(
            frame,
            root,
            end,
            scale * (0.42 + jitter(0.12)),
            angle + jitter(1.3),
            facing,
            light(0.52 + 0.72 * y),
            tile(2),
            0.73 + random() * 0.26,
            random(),
          )
        }
      }
    }

    if (!willow) {
      // A laid, woody base. Old rods lean across the new upright growth,
      // threading in front and behind it. Leave sections exposed between briars.
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 0.24 + jitter(0.1),
          z = -0.77 + jitter(0.18)
        const foot = place(x, -0.06, z)
        const mid = place(x + jitter(0.09), 0.21, z + jitter(0.09))
        const end = place(x + jitter(0.19), 0.44 + jitter(0.12), z + jitter(0.18))
        skirt.cane(
          frame,
          [foot, mid, end],
          0.014 + random() * 0.023,
          random() > 0.5 ? pale : wood,
          random(),
        )
        branches.spray(
          frame,
          foot,
          end,
          0.64 + random() * 0.23,
          jitter(0.79),
          forward,
          wood,
          twigs,
          0.08,
          random(),
        )
        if (open || i < 1) {
          const rod = Array.from({ length: 6 }, (_, k) =>
            place(
              x + (k - 2) * 0.38,
              0.05 + 0.034 * k + jitter(0.042),
              -0.79 + 0.13 * Math.cos(k * 2.7 + i),
            ),
          )
          skirt.cane(frame, rod, 0.013 + random() * 0.015, wood, random())
        }
        if (!open || random() < 0.36) {
          const briar = place(x + jitter(0.35), 0.12 + jitter(0.082), -1.11)
          skirt.spray(
            frame,
            foot,
            briar,
            0.57,
            jitter(1.5),
            forward,
            light(0.63),
            tile(2),
            0.33,
            random(),
          )
        }
      }
      // Grasses occupy the narrow strip between cut edge and shoulder.
      // Keep even the grass layer behind the sign in the reserved interval.
      const distance = Math.abs(s - wittlaer759)
      branches.bed(frame, distance < 5 ? edge : edge - 0.53, ground, random)
      if (distance > 4.6) {
        const apron = { ...frame, edge: edge - 0.45 }
        for (let k = 0; k < 18; k++) {
          const root = new Vector3(jitter(0.84), -0.041, edge - 0.07 + jitter(0.28))
          const tip = root.clone().add(new Vector3(jitter(0.21), 0.31 + random() * 0.3, jitter(0.18)))
          skirt.spray(
            apron,
            root,
            tip,
            0.48 + random() * 0.32,
            jitter(1.57),
            forward,
            meadow[k % 3],
            12,
            0.42,
            random(),
          )
          if (k % 3 === 0) {
            tip.y *= 0.71
            skirt.spray(
              apron,
              root,
              tip,
              0.39,
              jitter(1.47),
              forward,
              light(0.77),
              tile(2),
              0.34,
              random(),
            )
          }
        }
      }
    }
    for (const layer of layers) layer.finishPlant(frame)
  }
  return layers.map((layer) => layer.build())
}
