import { Matrix4, Vector3 } from 'three'
import { axles, bus } from './dimensions'
import { Fabric, finish, v, type Coat, type Node } from './fabric'
import { cell, gasket, node, pane, type Hole, type Surface } from './surface'

const tyre: Coat = [0x1c1d1e, finish.matt]
const tread: Coat = [0x141516, finish.matt]
const oxide: Coat = [0x5b3027, finish.matt]
const oxideDark: Coat = [0x2b1a17, finish.matt]
const steel: Coat = [0x8d8a83, finish.chrome]
const beige: Coat = [0xd9c083, finish.paint]
const rubber: Coat = [0x17191a, finish.matt]
const glass: Coat = [0xffffff, finish.matt]

/** Disc wheel with its outer face at +X. The bolts and hand holes show rotation. */
export function wheel() {
  const g = new Fabric()
  const R = bus.tyreRadius
  const ring = (r: number, x: number, nx: number, nr: number, n = 24): Node[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n
      const d = v(0, Math.cos(a), Math.sin(a))
      return {
        p: d.clone().multiplyScalar(r).setX(x),
        n: d.multiplyScalar(nr).setX(nx).normalize(),
        t: i,
      }
    })
  g.strip(ring(R, -0.115, 0, 1), ring(R, 0.095, 0, 1), tread, true)
  g.strip(ring(R, 0.095, 0.5, 1), ring(R - 0.035, 0.128, 1, 0.8), tyre, true)
  g.strip(ring(R - 0.035, 0.128, 1, 0.5), ring(0.36, 0.135, 1, 0), tyre, true)
  g.strip(ring(0.36, 0.135, 1, -0.3), ring(0.285, 0.112, 1, -0.5), tyre, true)
  g.strip(ring(0.285, 0.112, 1, 0.3), ring(0.272, 0.122, 1, 0), oxide, true)
  g.strip(ring(0.272, 0.122, 0.2, -1), ring(0.25, 0.035, 0.2, -1), oxide, true, 0.8, 0.55)
  g.strip(ring(0.25, 0.035, 1, 0.2), ring(0.155, 0.07, 1, 0.3), oxide, true, 0.8, 1)
  g.strip(ring(0.155, 0.07, 1, 0), ring(0.09, 0.07, 1, 0), oxide, true)
  g.strip(ring(0.09, 0.07, 0.2, 1, 12), ring(0.078, 0.135, 0.4, 1, 12), oxide, true)
  g.polygon(
    ring(0.078, 0.135, 1, 0, 12).map((q) => q.p),
    v(1, 0, 0),
    oxide,
    0.9,
  )
  g.polygon(
    ring(R, -0.115, 0, 1, 24).map((q) => q.p),
    v(-1, 0, 0),
    tread,
  )
  const spot = (r: number, a: number, x: number) => v(x, r * Math.cos(a), r * Math.sin(a))
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4
    // Hand holes follow the cone between the hub and rim.
    const hole = Array.from({ length: 8 }, (_, k) => {
      const b = (k * Math.PI) / 4
      const r = 0.205 + 0.027 * Math.cos(b)
      return spot(r, a + (0.034 * Math.sin(b)) / 0.205, 0.0545 - (r - 0.205) * 0.37)
    })
    g.polygon(hole, v(1, 0, 0), oxideDark)
    const c = spot(0.127, a, 0)
    const nut = (r: number, x: number) =>
      Array.from({ length: 6 }, (_, k) => ({
        p: v(x, c.y + r * Math.cos((k * Math.PI) / 3), c.z + r * Math.sin((k * Math.PI) / 3)),
        n: v(0.4, Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)).normalize(),
        t: k,
      }))
    g.strip(nut(0.017, 0.069), nut(0.014, 0.096), steel, true)
    g.polygon(
      nut(0.014, 0.096).map((q) => q.p),
      v(1, 0, 0),
      steel,
    )
  }
  return g
}

const leafWidth = bus.frontDoor.width / 4,
  leafHeight = bus.frontDoor.top - bus.frontDoor.bottom
/** One centred leaf. Its outer face points towards local +Z. */
export function leaf() {
  const g = new Fabric(),
    panes = new Fabric()
  const w = leafWidth / 2 - 0.004
  const s: Surface = (x, y) => v(x, y, 0.014)
  const flat = (a: number, b: number): Node[] =>
    [node(s, -w, a), node(s, w, a)].map((q) => ({ ...q, p: q.p.setY(b) }))
  const split = 0.87
  g.strip(flat(0, 0.012), flat(0, 0.12), beige, false, 0.8)
  for (const [y0, y1, a, b] of [
    [0.12, split, 0.24, split - 0.045],
    [split, leafHeight - 0.012, split + 0.045, leafHeight - 0.09],
  ]) {
    const hole: Hole = { u0: -w + 0.06, u1: w - 0.06, y0: a, y1: b, r: 0.055 }
    cell(g, s, [-w, w, y0, y1], hole, beige)
    gasket(g, s, hole, rubber, 1, 0.016, 0.02)
    pane(panes, s, hole, glass)
  }
  // The rubber edge fills the small gap at the folding joint.
  for (const k of [-1, 1]) {
    const n = v(k, 0, 0)
    g.polygon(
      [
        v(k * w, 0.012, 0.014),
        v(k * w, 0.012, -0.016),
        v(k * w, leafHeight - 0.012, -0.016),
        v(k * w, leafHeight - 0.012, 0.014),
      ],
      n,
      rubber,
    )
  }
  g.face(
    [
      v(w - 0.022, 0.9, 0.034),
      v(w - 0.01, 0.9, 0.034),
      v(w - 0.01, 1.42, 0.034),
      v(w - 0.022, 1.42, 0.034),
    ],
    rubber,
  )
  return { g, panes }
}

const foldAngle = (86 * Math.PI) / 180
const across = new Vector3(),
  up = new Vector3(0, 1, 0),
  out = new Vector3(),
  centre = new Vector3()
/** Four leaves fold inwards in two pairs. Their guided edges stay in the frame. */
export function poseLeaf(
  target: Matrix4,
  door: 'frontDoor' | 'middleDoor',
  index: number,
  open: number,
) {
  const { x, z, width, bottom } = bus[door]
  const phi = open * foldAngle
  const cos = Math.cos(phi),
    sin = Math.sin(phi)
  // Pairs are mirrored about the middle of the opening.
  const k = index < 2 ? 1 : -1
  const folded = index % 2
  const jamb = z - (k * width) / 2
  const turn = folded ? -1 : 1
  out.set(cos, 0, k * turn * sin)
  across.crossVectors(up, out)
  const inward = (leafWidth / 2) * sin
  centre.set(x - inward, bottom, jamb + k * leafWidth * cos * (folded ? 1.5 : 0.5))
  return target.makeBasis(across, up, out).setPosition(centre)
}

const flip = new Matrix4().makeRotationY(Math.PI)
const spin = new Matrix4()
export function poseWheel(target: Matrix4, index: number, angle: number) {
  const axle = index >> 1,
    side = index % 2 ? 1 : -1
  const x = (side * (axle ? bus.rearTrack : bus.frontTrack)) / 2
  target.makeTranslation(x, bus.tyreRadius, axles[axle]).multiply(spin.makeRotationX(-angle))
  return side < 0 ? target.multiply(flip) : target
}
