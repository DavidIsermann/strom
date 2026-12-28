import type { Mesh } from 'three'
import { clamp, mix } from '../world/path'
import { ramp, tau } from './flight'
import { Loft, type Vec } from './loft'

const pearl = 0xf3f1e9,
  mantle = 0xa2adb7,
  primary = 0x292d34
const poses = 8

// The shoulder, elbow, carpus and manus describe a shallow W in plan.
// Each bone keeps its length when the elbow folds back on the recovery.
// The distant primaries trail the upper arm by nearly a quarter stroke.
function wing(b: Loft, side: number, beat: number | null, lift: number) {
  const phase = beat ?? 0
  const stroke = (offset: number) => (beat === null ? 0 : Math.sin(phase - offset))
  const fold = beat === null ? 0 : ((1 + Math.cos(phase - 0.3)) / 2) ** 2
  const bend = [
    0.16 + 0.69 * stroke(0) + 0.14 * lift,
    0.065 + 0.89 * stroke(0.43) + 0.1 * lift,
    -0.164 + 0.92 * stroke(1.13) - 0.42 * fold + 0.1 * lift,
  ]
  const sweep = [-0.38 * fold, 0.31 * fold, -0.34 * fold - 0.07 * lift]
  const bones = [
    [0.033, 0.046],
    [0.171, -0.016],
    [0.34, 0.075],
    [0.702, -0.13],
  ]
  const joints: Vec[] = [[0.033, 0.031, 0.046]]
  for (let j = 0; j < 3; j++) {
    const [x, y, z] = joints[j]
    const dx = bones[j + 1][0] - bones[j][0],
      dz = bones[j + 1][1] - bones[j][1]
    const span = dx * Math.cos(sweep[j]) - dz * Math.sin(sweep[j])
    joints.push([
      x + span * Math.cos(bend[j]),
      y + span * Math.sin(bend[j]),
      z + dx * Math.sin(sweep[j]) + dz * Math.cos(sweep[j]),
    ])
  }
  function skin(j: number, x: number, dy: number, z: number): Vec {
    const a = joints[j],
      c = joints[j + 1]
    const t = (x - bones[j][0]) / (bones[j + 1][0] - bones[j][0])
    const chord = z - mix(bones[j][1], bones[j + 1][1], t)
    const twist = (0.32 * stroke(-0.88) + 0.1 * lift) * clamp((x - 0.12) / 0.41, 0, 1)
    const flex = j === 2 ? t * (1 - t) * (0.074 * stroke(0.25) - 0.019) : 0
    return [
      side * (mix(a[0], c[0], t) - dy * Math.sin(bend[j])),
      mix(a[1], c[1], t) + dy * Math.cos(bend[j]) + chord * Math.sin(twist) + flex,
      mix(a[2], c[2], t) + chord * Math.cos(twist),
    ]
  }
  function point(x: number, dy: number, z: number): Vec {
    // Let the coverts span the hinge. Average the two adjacent bone
    // transforms over a narrow strip instead of creasing the leading edge.
    const j = x < 0.254 ? 0 : 1
    const d = x - bones[j + 1][0]
    if (Math.abs(d) > 0.045) return skin(d < 0 ? j : j + 1, x, dy, z)
    const a = skin(j, x, dy, z),
      c = skin(j + 1, x, dy, z)
    const weight = ramp((d + 0.045) / 0.09)
    return [mix(a[0], c[0], weight), mix(a[1], c[1], weight), mix(a[2], c[2], weight)]
  }

  // Span, leading/trailing edges and profile depth. Shallow notches on the
  // swept hand separate the vanes without turning the wing into fingers.
  const stations = [
    [0.033, 0.083, -0.106, 0.038],
    [0.071, 0.082, -0.136, 0.04],
    [0.108, 0.076, -0.15, 0.037],
    [0.154, 0.072, -0.154, 0.033],
    [0.195, 0.075, -0.149, 0.031],
    [0.254, 0.091, -0.132, 0.028],
    [0.313, 0.111, -0.109, 0.024],
    [0.332, 0.115, -0.106, 0.023],
    [0.353, 0.116, -0.105, 0.022],
    [0.386, 0.109, -0.11, 0.021],
    [0.461, 0.082, -0.125, 0.017],
    [0.511, 0.05, -0.14, 0.014],
    [0.529, 0.036, -0.135, 0.013],
    [0.546, 0.022, -0.149, 0.012],
    [0.557, 0.012, -0.151, 0.011],
    [0.565, 0.004, -0.144, 0.01],
    [0.596, -0.028, -0.161, 0.009],
    [0.606, -0.039, -0.154, 0.008],
    [0.636, -0.075, -0.167, 0.007],
    [0.644, -0.085, -0.158, 0.006],
    [0.657, -0.099, -0.162, 0.005],
    [0.679, -0.124, -0.164, 0.004],
    [0.695, -0.144, -0.16, 0.003],
    [0.702, -0.156, -0.158, 0.001],
  ]
  // Fraction aft and thickness above the chord, round nose to thin edge.
  const profile = [
    [0, 0],
    [0.037, 0.39],
    [0.22, 0.66],
    [0.49, 0.58],
    [0.74, 0.32],
    [0.92, 0.09],
    [1, -0.025],
    [0.91, -0.065],
    [0.66, -0.094],
    [0.31, -0.24],
    [0.06, -0.31],
  ]
  let last: number[] | undefined
  for (const [x, nose, edge, depth] of stations) {
    const row = profile.map(([chord, height], i) => {
      const dark = x > 0.581 - 0.062 * chord
      let color = i > 6 ? 0xe7e8e4 : i > 3 ? 0x88939f : mantle
      if (dark) color = i > 6 ? 0x4c5158 : primary
      if (i === 6 || (x === 0.657 && chord >= 0.22 && chord < 0.74) || x >= 0.695) color = pearl
      return b.vertex(point(x, height * depth, mix(nose, edge, chord)), color)
    })
    if (side > 0) row.reverse()
    if (last) b.strip(last, row, true)
    last = row
  }

  // Alula: a short group of feathers hinged on the leading edge, raised
  // into the airflow for a slower, banked glide.
  for (let i = 0; i < 3; i++) {
    const z = 0.11 - i * 0.006
    const x = 0.383 + i * 0.011
    const h = 0.006 + 0.021 * lift
    b.strip(
      [b.vertex(point(0.337, 0, z), mantle), b.vertex(point(x, h, z - 0.006 + lift * 0.014), 0x717e8b)],
      [
        b.vertex(point(0.346, 0.008, z - 0.01), mantle),
        b.vertex(point(x + 0.006, h, z - 0.014 + lift * 0.014), 0x9aa6b2),
      ],
    )
  }
}

function gull(beat: number | null, turn: number) {
  const b = new Loft()
  const lift = Math.abs(turn)
  // Look into the turn while keeping the eye line closer to level.
  b.transform = ([x, y, z]) => {
    const amount = turn * ramp((z - 0.1) / 0.075)
    return [x - amount * 0.18 * (z - 0.12), y - amount * 0.28 * x, z + amount * 0.18 * x]
  }
  // Continuous keel, shoulders, throat and crown. Nearly level mantle.
  b.body(
    [
      [-0.211, 0.017, 0.025, 0.003, pearl],
      [-0.167, 0.013, 0.041, 0.026, pearl],
      [-0.115, 0.005, 0.047, 0.041, pearl],
      [-0.038, -0.004, 0.062, 0.059, pearl],
      [0.023, -0.005, 0.067, 0.063, pearl],
      [0.078, -0.002, 0.059, 0.056, pearl],
      [0.118, 0.01, 0.042, 0.041, pearl],
      [0.144, 0.021, 0.034, 0.034, pearl],
      [0.17, 0.027, 0.037, 0.038, pearl],
      [0.19, 0.028, 0.039, 0.039, pearl],
      [0.211, 0.026, 0.033, 0.033, pearl],
      [0.228, 0.019, 0.018, 0.017, pearl],
      [0.234, 0.016, 0, 0, pearl],
    ],
    14,
    (base, up, row) => (up > 0.39 && row >= 2 && row <= 5 ? mantle : base),
  )
  b.eye(0.0355, 0.032, 0.201, 0.005, 0xc8923c)
  b.body(
    [
      [0.215, 0.017, 0.014, 0.015, 0xe8a632],
      [0.239, 0.016, 0.011, 0.009, 0xeab239],
      [0.26, 0.013, 0.009, 0.01, 0xf5c246],
      [0.274, 0.009, 0.006, 0.009, 0xefb53e],
      [0.28, 0.003, 0, 0, 0xa66b32],
    ],
    10,
    (base, up, i) => (up < -0.55 && i === 2 ? 0xc34622 : base),
  )
  b.transform = undefined
  for (const side of [-1, 1]) {
    b.body(
      [
        [-0.211, 0.004, 0, 0, 0x966347],
        [-0.191, 0.002, 0.009, 0.004, 0xc88949],
        [-0.157, -0.014, 0.005, 0.005, 0xc28342],
        [-0.119, -0.021, 0.006, 0.006, 0xb87e4c],
      ],
      6,
      undefined,
      side * 0.015,
    )
  }

  // The tail opens during a high-lift turn. Individual rounded tips share
  // their roots so that the fan stays continuous in all poses.
  const tail = [[], [], []] as number[][]
  for (let j = -12; j <= 12; j++) {
    const f = j / 12
    const scallop = j % 2 === 0 ? 0.004 : 0
    tail[0].push(b.vertex([f * 0.029, 0.015, -0.13], 0xc6cbd0))
    tail[1].push(b.vertex([f * (0.059 + lift * 0.022), 0.017 + f * f * 0.006, -0.215], pearl))
    tail[2].push(
      b.vertex(
        [
          f * (0.076 + lift * 0.044) + turn * 0.018,
          0.011 + f * f * 0.011 - lift * 0.021,
          -0.294 + scallop + f * f * (0.012 + lift * 0.011),
        ],
        pearl,
      ),
    )
  }
  b.strip(tail[0], tail[1])
  b.strip(tail[1], tail[2])
  for (const side of [-1, 1]) wing(b, side, beat, lift * (0.82 - 0.18 * side * turn))
  return b.geometry()
}

// All poses are sampled once at construction. The only per-bird uploads
// during a ride are the transform and the native instanced morph weights.
export function gullGeometry() {
  const geo = gull(null, 0)
  const keys = Array.from({ length: poses }, (_, i) => gull((tau * i) / poses, 0))
  keys.push(gull(null, 1), gull(null, -1))
  geo.morphAttributes.position = keys.map((k) => k.getAttribute('position'))
  geo.morphAttributes.normal = keys.map((k) => k.getAttribute('normal'))
  return geo
}

export function plumage(pose: Mesh, cycles: number, power: number, turn: number) {
  // Periodic Catmull-Rom interpolation keeps elbow velocity continuous.
  const w = pose.morphTargetInfluences!
  const p = (cycles - Math.floor(cycles)) * poses
  const i = Math.floor(p),
    t = p - i
  w.fill(0)
  w[(i + poses - 1) % poses] = power * -0.5 * t * (1 - t) ** 2
  w[i] = power * (1 + t * t * (1.5 * t - 2.5))
  w[(i + 1) % poses] = power * t * (0.5 + t * (2 - 1.5 * t))
  w[(i + 2) % poses] = power * 0.5 * t * t * (t - 1)
  w[turn < 0 ? poses + 1 : poses] = Math.abs(turn) * (1 - power)
}
