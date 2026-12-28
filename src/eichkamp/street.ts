import * as T from 'three'
import { Model } from './model'
import { auerbach } from './avus'
import { atlas } from './signage'
import type { Ground } from './pavement'
import { waitingBus } from './waitingBus'
import survey from './streets.json'

const white = 0xffffff,
  iron = 0x465152,
  frame = 0x283733,
  brass = 0xddae3a,
  steel = 0x969b96,
  charcoal = 0x20292b
const yellow = 0xf5bd17,
  cream = 0xefe9d4

type Item = [string, string, number, number, number, number]
const props = survey.props as Item[]
// Survey ends run north to south. The local forward axis points east.
const controls: Item[] = survey.gantries.map(([ax, az, bx, bz]) => {
  const span = Math.hypot(bx - ax, bz - az)
  return ['gantry', String(span), (ax + bx) / 2, (az + bz) / 2, (bz - az) / span, (ax - bx) / span]
})

export const treeExclusions = [
  ...props.map(([type, , x, z]) => ({
    x,
    z,
    radius: type === 'bus' ? 6.5 : type === 'shelter' ? 3.2 : 1.26,
  })),
  ...survey.gantries.flatMap(([ax, az, bx, bz]) => [
    { x: ax, z: az, radius: 1.55 },
    { x: bx, z: bz, radius: 1.55 },
  ]),
  ...survey.spaces.map(([, , x, z]) => ({ x, z, radius: 2.86 })),
]

export function streets(root: T.Group, level: Ground, opening: (b: Model) => void) {
  const signs = atlas()
  const solids = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  solids.userData.roadLight = 'figure'
  const panes = new T.MeshLambertMaterial({
    color: 0x749da2,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.31,
    depthWrite: false,
  })
  const clusters = new Map<number, { body: Model; letters: Model; glass: Model }>()
  const pendants: T.Vector3[] = []
  const buses: ReturnType<typeof waitingBus>[] = []
  function block(x: number, z: number) {
    const key = Math.floor(x / 205) * 4096 + Math.floor(z / 205)
    let cluster = clusters.get(key)
    if (!cluster)
      clusters.set(key, (cluster = { body: new Model(), letters: new Model(), glass: new Model() }))
    return cluster
  }
  for (const [type, label, x, z, dx, dz] of [...props, ...controls]) {
    const { body: b, letters, glass: panesBatch } = block(x, z)
    if (type === 'bus') {
      const vehicle = waitingBus(root, level, { x, z, dx, dz })
      buses.push(vehicle)
      for (const { label, corners } of vehicle.displays)
        letters.face(white, ...corners, signs.label(label))
      continue
    }
    const y = level(x, z) + 0.092
    b.frame = { x, y, z, dx, dz }
    function panel(
      name: string,
      r: number,
      h: number,
      f: number,
      w: number,
      height: number,
      side = 1,
      across = false,
    ) {
      const point = (a: number, c: number) =>
        b.p(
          across ? r : r + a * side * w * 0.5,
          h + c * height * 0.5,
          across ? f - a * side * w * 0.5 : f,
        )
      letters.face(white, point(-1, -1), point(1, -1), point(1, 1), point(-1, 1), signs.label(name))
    }
    function bulb(h: number, f = 0) {
      pendants.push(new T.Vector3().copy(b.p(0, h, f)))
    }
    function post(h: number, f = 0) {
      b.tube(iron, 0, f, -0.44, 0.38, 0.093, 0.083)
      b.tube(steel, 0, f, 0.37, h, 0.055, 0.047)
      b.tube(frame, 0, f, 0.364, 0.417, 0.093)
    }
    if (type === 'gantry') {
      const half = Number(label) * 0.5
      const feet = [-half, half].map((r) => level(x - dz * r, z + dx * r) - y)
      const h = 6.28 + Math.max(0, ...feet)
      for (const [i, r] of [-half, half].entries()) {
        b.box(steel, r, (h + feet[i]) / 2, 0, 0.225, h - feet[i] + 0.37, 0.32)
        b.box(iron, r, feet[i] + 0.18, 0, 0.37, 0.45, 0.43)
        b.box(iron, r, h, 0, 0.3, 0.49, 0.42)
      }
      b.box(steel, 0, h, 0, half * 2, 0.281, 0.34)
      b.box(iron, 0, h + 0.164, 0, half * 2, 0.055, 0.38)
      for (let lane = -2; lane <= 2; lane++) {
        const r = lane * 3.17
        b.box(charcoal, r, h - 0.3, 0, 0.946, 0.953, 0.673)
        b.box(iron, r, h + 0.197, 0, 0.986, 0.051, 0.907)
        for (const s of [-1, 1])
          panel(lane * s > 0 ? 'open' : 'closed', r, h - 0.3, -s * 0.345, 0.875, 0.875, s)
      }
    } else if (type === 'wayfinding') {
      post(3.13)
      b.box(frame, 0, 2.904, 0, 1.818, 0.484, 0.125)
      b.box(iron, 0, 2.487, 0, 1.463, 0.334, 0.119)
      for (const s of [-1, 1]) {
        panel('S7', 0, 2.907, -s * 0.065, 1.765, 0.43, s)
        panel('349', 0, 2.487, -s * 0.062, 1.42, 0.293, s)
      }
    } else if (type === 'crossing') {
      post(2.845)
      for (const s of [-1, 1]) panel(label, 0, 2.547, -s * 0.062, 0.674, 0.674, s)
    } else if (type === 'street') {
      post(3.24)
      const [cross, road] = label.split('|')
      for (const [name, across, h] of [
        [cross, false, 3.02],
        [road, true, 2.648],
      ] as const) {
        const w = Math.min(1.75, Math.max(1.04, name.length * 0.101 + 0.23))
        b.box(frame, 0, h, 0, across ? 0.142 : w, 0.311, across ? w : 0.142)
        b.box(iron, 0, h + 0.164, 0, across ? 0.186 : w + 0.04, 0.034, across ? w + 0.04 : 0.186)
        for (const s of [-1, 1])
          panel(name, across ? -s * 0.074 : 0, h, across ? 0 : -s * 0.074, w - 0.035, 0.267, s, across)
      }
      b.tube(frame, 0, 0, 3.185, 3.255, 0.097, 0.022)
      bulb(3.14)
    } else if (type === 'stop' || type === 'shelter') {
      const f = type === 'shelter' ? -2.245 : 0
      post(3.08, f)
      b.box(yellow, 0, 2.485, f, 0.79, 0.271, 0.129)
      b.box(0xd9d8cd, 0, 1.55, f, 0.424, 0.614, 0.135)
      for (const side of [-1, 1]) {
        b.box(frame, 0, 1.791, f + side * 0.07, 0.377, 0.065, 0.012)
        for (let j = 0; j < 6; j++)
          b.box(0x788783, 0, 1.706 - j * 0.071, f + side * 0.07, 0.355, 0.018, 0.009)
      }
      b.box(0xda692e, 0, 0.943, f + 0.239, 0.303, 0.429, 0.266)
      b.box(iron, 0, 1.172, f + 0.239, 0.309, 0.044, 0.27)
      for (const s of [-1, 1]) {
        panel('H', 0, 2.996, f - s * 0.064, 0.675, 0.675, s)
        panel('H ' + label, 0, 2.478, f - s * 0.067, 0.78, 0.228, s)
      }
      if (type === 'shelter') {
        b.box(iron, 0, 2.326, 0.383, 1.362, 0.125, 3.936)
        b.box(steel, 0, 2.419, 0.383, 1.401, 0.062, 3.996)
        b.box(yellow, 0, 2.287, 0.383, 1.375, 0.036, 3.96)
        b.box(cream, 0, 2.231, 0.383, 0.169, 0.049, 3.27)
        for (const u of [-1.396, 0.38, 2.159]) {
          b.box(iron, -0.553, 1.066, u, 0.093, 2.479, 0.088)
          b.box(iron, 0, 2.115, u, 1.228, 0.098, 0.103)
        }
        for (const h of [0.339, 1.286, 1.403, 2.132])
          b.box(h === 1.403 ? yellow : steel, -0.544, h, 0.384, 0.048, 0.045, 3.5)
        panesBatch.face(
          white,
          b.p(-0.554, 0.1, -1.37),
          b.p(-0.554, 0.1, 2.152),
          b.p(-0.554, 2.11, 2.152),
          b.p(-0.554, 2.11, -1.37),
        )
        b.box(iron, 0, 1.194, 2.19, 1.035, 1.93, 0.115)
        panel('Programm', 0, 1.212, 2.129, 0.944, 1.79)
        for (const u of [-0.693, 1.018]) b.box(iron, -0.153, 0.209, u, 0.384, 0.55, 0.084)
        for (let i = 0; i < 4; i++) b.box(0xa56638, -0.344 + 0.11 * i, 0.47, 0.16, 0.098, 0.062, 2.057)
        b.box(0x885631, -0.39, 0.811, 0.16, 0.068, 0.186, 2.05)
        bulb(2.19, 0.38)
      }
    } else if (type === 'signal') {
      post(3.044)
      b.box(iron, 0, 2.724, -0.094, 0.349, 0.951, 0.249)
      b.box(charcoal, 0, 2.724, -0.216, 0.384, 0.995, 0.04)
      for (let i = 0; i < 3; i++) {
        const h = 3.025 - i * 0.304
        b.box(charcoal, 0, h + 0.124, -0.327, 0.263, 0.034, 0.206)
        b.box(i === 2 ? 0x19bd80 : i === 1 ? 0x594a35 : 0x693331, 0, h, -0.245, 0.19, 0.192, 0.03)
      }
    } else if (type === 'regulatory') {
      post(2.653)
      panel(label, 0, 2.5, -0.061, 0.618, 0.618)
      panel(label, 0, 2.5, 0.061, 0.618, 0.618, -1)
    } else if (type === 'column') {
      b.tube(frame, 0, 0, -0.25, 0.25, 0.784, 0.754, 16)
      b.tube(cream, 0, 0, 0.24, 2.848, 0.706, 0.706, 16)
      b.tube(frame, 0, 0, 2.841, 3.063, 0.815, 0.79, 16)
      b.tube(brass, 0, 0, 3.061, 3.112, 0.805, 0.792, 16)
      b.tube(iron, 0, 0, 3.109, 3.44, 0.794, 0.011, 16)
      const [u, v, w, h] = signs.label('Programm')
      for (let i = 0; i < 16; i++) {
        const point = (j: number, y: number) =>
          b.p(0.715 * Math.sin((j * Math.PI) / 8), y, -0.715 * Math.cos((j * Math.PI) / 8))
        const x = u + ((i % 4) * (w - u)) / 4
        letters.face(white, point(i, 0.392), point(i + 1, 0.392), point(i + 1, 2.738), point(i, 2.738), [
          x,
          v,
          x + (w - u) / 4,
          h,
        ])
      }
    }
  }
  const [u, v] = survey.portal
  opening(block(u, v).body)
  auerbach(block(survey.auerbach[0], survey.auerbach[1]).body, level)
  const meshes: T.Mesh[] = []
  function add(batch: Model, mat: T.Material, name: string) {
    const g = batch.geometry()
    if (!g.index?.count) {
      g.dispose()
      return
    }
    const m = new T.Mesh(g, mat)
    m.name = 'Eichkamp · ' + name
    m.matrixAutoUpdate = false
    m.castShadow = m.receiveShadow = mat === solids
    meshes.push(m)
    root.add(m)
  }
  for (const { body, letters, glass } of clusters.values()) {
    add(body, solids, 'Straßenmöbel')
    add(letters, signs.material, 'Leuchtkästen')
    add(glass, panes, 'Glas')
  }
  return {
    meshes,
    pendants,
    update(x: number, z: number) {
      let visible = false
      for (const bus of buses) visible = bus.update(x, z) || visible
      return visible
    },
    setDusk(active: boolean) {
      signs.material.color.setScalar(active ? 1.64 : 0.91)
      for (const bus of buses) bus.setDusk(active)
    },
  }
}
