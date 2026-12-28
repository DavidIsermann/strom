import { Color, Vector3 } from 'three'
import { Batch } from '../ackerbogen/batch'
import { spray } from '../ackerbogen/crops'
import { post } from '../landwege/surfaces'
import { mix, seeded } from '../world/path'
import type { Places } from './places'

// DOP canopy islands checked against DOM1 − DGM1 and the Nordgrün sites.
// North of the motorway the landward row is broken. Across the fork keep
// the whole outer shoulder clear, so the deck and pylons stay in view.
const poplars = [
  [29109, 10.2, 22.4],
  [29170, 10.1, 19.5],
  [29223, 10.3, 23.1],
  [30724, -10.6, 22],
  [30742, -9.6, 24.5],
  [30851, -11.2, 21.5],
  [30932, -12.1, 23.7],
  [31095, -12, 21],
  [31158, -11.7, 22.8],
  [31195, -10, 24.2],
  [31211, -9.1, 25.9],
  [31260, -11, 21.5],
  [31319, -12, 23.5],
  [31551, -12.4, 19],
  [31591, -13, 23.4],
  [31712, -13.6, 21.1],
  [31759, -12.1, 24.5],
  [31808, -11.8, 20.4],
  [31889, -12.4, 22.6],
  [31931, -12.3, 21.1],
  [31983, -12.7, 22.7],
  [32892, -12.2, 21.3],
  [32941, -11.9, 23.4],
]
const willows = [
  [29015, 11.8, 8.2],
  [29060, 13.5, 7.5],
  [29448, 106, 7.3],
  [29519, 122, 6.1],
  [29626, 153, 7.5],
  [30067, 145, 5.1],
  [30312, 141, 7.6],
  [30326, 148, 5.4],
  [30459, 129, 6.7],
  [30471, 132, 5.8],
  [30495, 127, 7.3],
  [30696, -15, 8.5],
  [30783, -17.2, 9.6],
  [30803, -18.5, 6.2],
  [30963, -29, 7.6],
  [30974, -30, 8.8],
  [31013, -11.2, 6.9],
  [31074, -16.5, 9.3],
  [31140, -22, 7.5],
  [31243, -21, 8.9],
  [31343, 64, 6.4],
  [31349, 58, 7.5],
  [31503, 207, 9.5],
  [31499, 159, 7.3],
  [31511, 146, 8.2],
  [31584, -31, 6.9],
  [31615, -13.8, 7.5],
  [31788, -18.4, 6.8],
  [31826, -26, 7.1],
  [31851, -15, 8.7],
  [32273, 176, 7.2],
  [32412, 128, 8],
  [32459, 108, 7.6],
  [32470, 112, 5.8],
  [33081, 64, 7.2],
]
const willowLeaves = [0x829153, 0x829358, 0x7f905c, 0x899964].map((c) => new Color(c))
const poplarLeaves = [0x6a8145, 0x778944, 0x718445, 0x617c43].map((c) => new Color(c))

export function groves(site: Places) {
  const blocks = new Map<number, Batch>()
  function block(s: number) {
    const key = Math.floor(s / 450) * 450
    let leaves = blocks.get(key)
    if (!leaves) blocks.set(key, (leaves = new Batch(true, 5200)))
    return leaves
  }
  for (const rows of [poplars, willows]) {
    const tall = rows === poplars
    for (const [s, right, h] of rows) {
      const leaves = block(s)
      const rand = seeded(s * 2351)
      const m = site.builder(s),
        p = site.at(s, right)
      const tint = (tall ? poplarLeaves : willowLeaves)[Math.floor(rand() * 4)]
      const bark = post(tall ? 0x756954 : 0x67513a)
      const fork = h * (tall ? 0.255 : 0.28)
      const r = h * (tall ? 0.018 : 0.052)
      const base = new Vector3(p.x, p.y, p.z)
      m.at(p.x, p.y, p.z, 0, () => {
        m.round(0, 0, -0.55, 0.37, r * 1.59, r * 1.08, bark, 8)
        m.round(0, 0, 0.35, fork + 0.09, r * 1.09, r * (tall ? 0.75 : 0.92), bark, 8)
        if (tall) m.round(0, 0, fork, h * 0.91, r * 0.75, 0.053, bark, 7)
        else {
          m.round(0, 0, fork - 0.42, fork, r * 0.93, r * 1.44, bark, 7)
          m.round(0, 0, fork, fork + 0.24, r * 1.44, r, post(0x756147), 7)
        }
        m.detail(1, () => {
          for (let j = 0; j < 5; j++) {
            const angle = j * 1.256
            m.beam(
              [0, 0.8, 0],
              [r * 1.91 * Math.sin(angle), -0.18, r * 1.91 * Math.cos(angle)],
              r * 0.47,
              bark,
            )
          }
        })
      })
      // Poplars have one long leader and narrow, upswept laterals.
      // Pollards grow from a short knuckle, with a skirt of drooping sprays.
      const branches = tall ? 19 : 12
      for (let j = 0; j < branches; j++) {
        const angle = j * 2.39996 + rand() * 0.41
        const dx = Math.cos(angle),
          dz = Math.sin(angle)
        const f = j / branches
        const start = fork + (tall ? h * 0.54 * f : 0)
        const spread =
          h * (0.85 + rand() * 0.32) * (tall ? 0.116 * (1 - 0.46 * f ** 3) : 0.43 * Math.sqrt(1 - f))
        const end = tall
          ? start + h * (0.182 + 0.071 * rand() - 0.081 * f)
          : h * (0.59 + 0.32 * f + 0.077 * rand())
        const knee = base
          .clone()
          .add(new Vector3(dx * spread * 0.46, mix(start, end, 0.4), dz * spread * 0.46))
        const tip = base.clone().add(new Vector3(dx * spread, end, dz * spread))
        const w = tall ? 0.147 : 0.176
        const branch = () => m.beam([p.x, p.y + start, p.z], knee.toArray(), w, bark)
        if (tall) m.detail(1, branch)
        else branch()
        // The small upper shoot tapers into the leaves. Two crossed faces
        // keep it visible through the gaps without rendering box ends.
        m.detail(2, () => {
          for (const [x, z] of [
            [0.043, 0],
            [0, 0.043],
          ])
            m.face(
              bark,
              [knee.x - x, knee.y, knee.z - z],
              [knee.x + x, knee.y, knee.z + z],
              [tip.x + x * 0.24, tip.y, tip.z + z * 0.24],
              [tip.x - x * 0.24, tip.y, tip.z - z * 0.24],
            )
        })
        for (let k = 0; k < (tall ? 8 : 9); k++) {
          const a = k * 2.4 + angle
          const t = rand()
          const scale = (tall ? h * 0.067 : h * 0.163) * (0.72 + rand() * 0.62)
          const b = knee.clone().lerp(tip, t)
          const turn = rand() * 6.28
          const width = scale * (tall ? 0.78 : 0.93)
          const drop = !tall && t > 0.47
          const reach = scale * (drop ? 0.83 : 0.35)
          spray(
            leaves,
            2,
            b.x + Math.sin(turn) * scale * 0.52,
            b.y - scale * (drop ? 1.66 : 0.73),
            b.z + Math.cos(turn) * scale * 0.52,
            Math.cos(a) * width,
            Math.sin(a) * width,
            scale * (tall ? 2.16 : 1.82),
            tint,
            (0.88 + rand() * 0.53) * (0.8 + 0.41 * f),
            0.69,
            dx * reach,
            dz * reach,
            0.83,
          )
        }
      }
      site.tracks(s).contact(site.ground, p, p.angle, 3.8, 3.1)
    }
  }
  // Short, unequal segments of garden hedge, the scrub on the bank by
  // Bergerhof and thickets at the two motorway abutments (DOP).
  for (const [s, end, d, other, h] of [
    [30244, 30257, -16, -15, 2.1],
    [30270, 30281, -15, -14, 2.4],
    [30281, 30284, -23, -42, 1.7],
    [30297, 30298, -23, -42, 1.5],
    [30299, 30322, -16, -15.8, 1.9],
    [30334, 30345, -16, -15, 1.7],
    [30400, 30409, -14, -13, 1.7],
    [30420, 30444, -15, -24, 2.3],
    [30468, 30507, -29, -52, 1.6],
    [30970, 30989, -20, -16, 1.8],
    [31354, 31370, -13, -15, 2.7],
    [31398, 31404, -17, -18, 2.1],
    [31521, 31538, -18, -13, 3.8],
    [31541, 31570, -21, -15, 3.1],
    [31784, 31805, -15, -11, 2.4],
  ]) {
    const rand = seeded(s)
    const leaves = block(s)
    const step = (0.57 * (end - s)) / Math.hypot(end - s, other - d)
    for (let i = s; i < end; i += step) {
      const centre = mix(d, other, (i - s) / (end - s))
      const rise = h * (0.85 + 0.22 * Math.sin(i * 0.48) + rand() * 0.16)
      const tint = poplarLeaves[Math.floor(4 * rand())]
      for (let j = 0; j < 4; j++) {
        const a = rand() * Math.PI
        const p = site.at(i, centre + rand() * 1.34 - 0.67)
        const span = 0.58 + rand() * 0.53
        spray(
          leaves,
          2,
          p.x,
          p.y - 0.15,
          p.z,
          Math.cos(a) * span,
          Math.sin(a) * span,
          rise * (0.65 + 0.46 * rand()),
          tint,
          0.94 + rand() * 0.27,
          0.33,
          0.15,
          -0.09,
          0.93,
        )
      }
    }
  }
  return blocks
}
