import * as THREE from 'three'
import { Builder, type Vec } from '../riverlife/geometry'
import type { Circuit } from '../world/course'
import { mix, offset } from '../world/path'
import { solid } from './batches'
import { gaugePoint } from './sections'
import { anchor } from './profile'

const sand = 0xad9373,
  moulding = 0x897358,
  shadow = 0x584e42,
  bronze = 0x383731,
  steel = 0x889391

/** Rusticated sandstone shaft, four gables and the open iron finial. */
function stonework() {
  const b = new Builder(2)
  const ledge = (y: number, r: number, h: number, tint: number) => b.box(0, y, 0, r * 2, h, r * 2, tint)
  ledge(1.59, 1.73, 3.32, 0x93806a)
  ledge(0.18, 1.84, 0.39, moulding)
  ledge(0.41, 1.79, 0.1, sand)
  ledge(3.21, 1.84, 0.18, shadow)
  ledge(3.36, 1.96, 0.21, 0xc0ad8e)
  ledge(3.56, 1.7, 0.21, moulding)
  ledge(9.9, 1.31, 0.23, moulding)
  ledge(10.09, 1.44, 0.19, shadow)
  ledge(10.25, 1.38, 0.14, sand)
  ledge(11.44, 1.245, 2.29, sand)
  ledge(12.51, 1.285, 0.16, moulding)
  const width = (y: number) => mix(1.61, 1.074, (y - 3.63) / 6.2)
  for (let j = 0; j < 4; j++) {
    const angle = (j * Math.PI) / 2
    const face = (u: number, y: number, d: number): Vec => [
      u * Math.cos(angle) + d * Math.sin(angle),
      y,
      d * Math.cos(angle) - u * Math.sin(angle),
    ]
    const panel = (l: number, r: number, h: number, k: number, d: number, paint: number, e = d) => {
      b.quad(face(l, h, d), face(r, h, d), face(r, k, e), face(l, k, e), paint, 0.76, 1)
    }
    const bar = (a: Vec, c: Vec, r: number, paint: number) => b.beam(a, c, r, paint)
    // Door jambs on the lower quay and a recessed opening in the upper shaft.
    panel(-0.77, 0.77, 0.03, 2.46, 1.745, shadow)
    panel(-0.64, 0.64, 0.04, 2.28, 1.759, 0x344043)
    for (const s of [-1, 1]) {
      bar(face(0.79 * s, 0.02, 1.776), face(0.79 * s, 2.48, 1.776), 0.136, sand)
      bar(face(0.4 * s, 0.07, 1.773), face(0.4 * s, 2.27, 1.773), 0.026, bronze)
      bar(face(s * 1.65, 0.43, 1.72), face(s * 1.65, 3.14, 1.72), 0.102, moulding)
      bar(face(s * 1.145, 10.31, 1.26), face(s * 1.145, 12.58, 1.26), 0.099, moulding)
      for (const u of [0.47, 1.07])
        bar(face(s * u, 9.79, 1.135), face(s * u, 10.06, 1.34), 0.141, moulding)
    }
    bar(face(0, 0.05, 1.776), face(0, 2.28, 1.776), 0.035, bronze)
    bar(face(-0.97, 2.52, 1.812), face(0.97, 2.52, 1.812), 0.15, sand)
    bar(face(-1, 2.664, 1.812), face(1, 2.664, 1.812), 0.058, shadow)
    for (let i = 0; i < 14; i++) {
      const lo = 3.63 + i * 0.443,
        hi = lo + 0.444
      const w = width(lo),
        v = width(hi)
      b.quad(
        face(-w, lo, w),
        face(w, lo, w),
        face(v, hi, v),
        face(-v, hi, v),
        i % 4 === 0 ? 0xa38b6c : sand,
        0.91,
        1,
      )
      panel(-w, w, lo, lo + 0.014, w + 0.003, moulding)
    }
    for (const s of [-1, 1]) {
      bar(face(s * 1.57, 3.61, 1.61), face(s * 1.05, 9.84, 1.075), 0.091, moulding)
    }
    const window = (r: number, h: number, k: number, d: number, color: number) =>
      panel(-r, r, h, k, width(h) + d, color, width(k) + d)
    window(0.72, 3.64, 5.51, 0.018, moulding)
    window(0.574, 3.64, 5.36, 0.033, bronze)
    window(0.196, 5.94, 8.29, 0.018, moulding)
    window(0.13, 6.03, 8.19, 0.027, 0x202929)
    for (let i = 0; i < 4; i++) window(0.13, 6.23 + i * 0.53, 6.26 + i * 0.53, 0.04, steel)
    for (const [h, r] of [
      [5.56, 0.95],
      [8.65, 0.78],
      [9.63, 1.06],
    ])
      bar(face(-r, h, width(h)), face(r, h, width(h)), 0.07, moulding)

    const dial = (i: number, r: number, d: number) =>
      face(Math.cos((i * Math.PI) / 18) * r, 11.46 + Math.sin((i * Math.PI) / 18) * r, d)
    for (let i = 0; i < 36; i++) {
      const rim = (a: number, r: number, d: number, rr: number, e: number, color: number) =>
        b.quad(dial(a, r, d), dial(a + 1, r, d), dial(a + 1, rr, e), dial(a, rr, e), color)
      rim(i, 1.082, 1.249, 1.014, 1.317, shadow)
      rim(i, 1.014, 1.317, 0.942, 1.321, bronze)
    }
    // A rising, double-curved hood instead of a straight pyramid.
    const crest = (i: number, h = 0) =>
      face(i * 0.128, 12.559 + 0.672 * Math.cos(i * 0.157) ** 3 + h, 1.272)
    for (let i = -10; i < 10; i++) {
      b.quad(
        face(i * 0.128, 12.52, 1.272),
        face((i + 1) * 0.128, 12.52, 1.272),
        crest(i + 1),
        crest(i),
        sand,
        0.73,
        1,
      )
      b.quad(crest(i), crest(i + 1), crest(i + 1, 0.106), crest(i, 0.106), moulding)
      b.quad(crest(i, 0.106), crest(i + 1, 0.106), crest(i + 1, 0.164), crest(i, 0.164), bronze)
    }
    for (let i = 0; i < 8; i++) {
      const t = (i * Math.PI) / 4
      bar(
        face(0, 12.846, 1.29),
        face(0.26 * Math.cos(t), 12.846 + 0.19 * Math.sin(t), 1.29),
        0.046,
        moulding,
      )
    }
    const roof = [
      [12.58, 1.257],
      [13.31, 0.49],
      [13.78, 0.397],
      [14.12, 0.19],
    ]
    for (let i = 1; i < roof.length; i++) {
      const [h, r] = roof[i - 1],
        [k, s] = roof[i]
      b.quad(face(-r, h, r), face(r, h, r), face(s, k, s), face(-s, k, s), 0x55483b)
      bar(face(r, h, r), face(s, k, s), 0.037, bronze)
    }
    bar(face(0, 14.01, 0.14), face(0, 14.37, 0.342), 0.029, bronze)
    bar(face(0, 14.37, 0.342), face(0, 14.72, 0), 0.029, bronze)
  }
  for (const [y, r] of [
    [13.38, 0.54],
    [13.7, 0.46],
    [14.02, 0.246],
  ])
    ledge(y, r, 0.078, bronze)
  b.beam([0, 14.07, 0], [0, 15.92, 0], 0.041, bronze, 6)
  b.beam([0, 14.71, 0], [0, 14.91, 0], 0.137, bronze, 8)
  b.beam([0, 15.87, 0], [0, 16.01, 0], 0.086, 0xce9954, 7)
  return solid(b)
}

export function pegelturm(course: Circuit, material: THREE.Material) {
  const point = gaugePoint(course)
  const group = new THREE.Group()
  group.name = 'Pegeluhr'
  group.position.copy(offset(point, anchor(point).wall + 1.6))
  group.rotation.y = Math.atan2(point.dx, point.dz)
  const shaft = new THREE.Mesh(stonework(), material)
  shaft.castShadow = shaft.receiveShadow = true
  group.add(shaft)

  const dial = document.createElement('canvas')
  dial.width = dial.height = 256
  const c = dial.getContext('2d')!
  const texture = new THREE.CanvasTexture(dial)
  texture.colorSpace = THREE.SRGBColorSpace
  const faces = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.946, 48),
    new THREE.MeshBasicMaterial({ map: texture }),
    4,
  )
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2
    faces.setMatrixAt(
      i,
      new THREE.Matrix4()
        .makeRotationY(angle)
        .setPosition(Math.sin(angle) * 1.31, 11.46, Math.cos(angle) * 1.31),
    )
  }
  group.add(faces)
  let minute = -1
  function redraw() {
    const time = Math.floor(Date.now() / 60000)
    if (time === minute) return
    minute = time
    const now = new Date(time * 60000)
    c.setTransform(1, 0, 0, 1, 128, 128)
    c.fillStyle = '#eee9da'
    c.fillRect(-128, -128, 256, 256)
    c.strokeStyle = c.fillStyle = '#222425'
    c.font = 'bold 30px Georgia, serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const hand = (angle: number, start: number, end: number, width: number) => {
      c.lineWidth = width
      c.beginPath()
      c.moveTo(Math.sin(angle) * start, -Math.cos(angle) * start)
      c.lineTo(Math.sin(angle) * end, -Math.cos(angle) * end)
      c.stroke()
    }
    for (let i = 1; i <= 60; i++) {
      const t = (i * Math.PI) / 30
      hand(t, i % 5 ? 119 : 113, 126, i % 5 ? 2 : 5)
      if (i % 5 === 0) c.fillText(String(i / 5), Math.sin(t) * 91, -Math.cos(t) * 91)
    }
    hand(((now.getHours() + now.getMinutes() / 60) * Math.PI) / 6, -11, 65, 11)
    hand((now.getMinutes() * Math.PI) / 30, -16, 89, 7)
    texture.needsUpdate = true
  }
  redraw()
  return { group, redraw, point }
}
