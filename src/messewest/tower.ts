import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three'
import { azimuth, type Batch, type P } from '../messe/geometry'
import { glass, steel } from './material'

const pale = 0xbfc4c1,
  iron = 0x777e81,
  dark = 0x485059
const corners = [0, 1, 2, 3].map((i) => azimuth((i * Math.PI) / 2))
const halfWidth = (y: number) => (y < 48 ? 9.4 - y * 0.096 : 4.792 - (y - 48) * 0.037)

export function funkturm(b: Batch) {
  function taper(y0: number, y1: number, w0: number, w1: number, c: number, finish = 0) {
    for (const p of corners)
      b.face(p(-w0, y0, w0), p(w0, y0, w0), p(w1, y1, w1), p(-w1, y1, w1), c, finish)
  }
  function slab(w: number, y: number, h: number, c: number) {
    b.box(0, 0, w, w, y, y + h, c, steel)
  }
  for (const p of corners) {
    const [x, , z] = p(9.4, 0, 9.4)
    b.box(x, z, 5.7, 5.7, -2.1, 1.3, 0x908d84)
    b.box(x, z, 3.8, 3.8, 1.3, 2.1, 0xc3bdb2)
    b.box(x, z, 1.6, 1.6, 2.1, 2.8, 0xebe2d3)
  }
  // Splayed legs below the kitchen, then a slender lattice around the lift.
  // Keep the crosses at silhouette distance, even when the rails disappear.
  const levels = [2.6, 15, 27, 38, 48, 56.2, 66, 75.4, 84.3, 92.6, 100.3, 107.4, 114, 120.4]
  for (let i = 1; i < levels.length; i++) {
    const y0 = levels[i - 1],
      y1 = levels[i],
      a = halfWidth(y0),
      d = halfWidth(y1)
    for (const p of corners) {
      b.beam(p(a, y0, a), p(d, y1, d), y0 < 48 ? 0.65 : 0.5, iron, steel)
      if (y0 === 48) continue
      b.beam(p(-a, y0, a), p(d, y1, d), 0.29, iron, steel)
      b.beam(p(a, y0, a), p(-d, y1, d), 0.29, iron, steel)
      b.level = 1
      b.beam(p(-a, y0, a), p(a, y0, a), 0.25, dark, steel)
      b.level = 2
      const mid = p(0, (y0 + y1) / 2, (a + d) / 2)
      b.beam(p(0, y0, a), mid, 0.13, iron, steel)
      b.beam(mid, p(0, y1, d), 0.13, iron, steel)
      b.level = 0
    }
  }
  taper(0, 120.6, 1.17, 0.82, dark)
  b.level = 2
  for (let i = 0; i < 60; i++) {
    const a = 2.28 - i * 0.018
    const p = corners[i % 4]
    b.beam(p(-a, i * 2, a), p(a, 2 + i * 2, a), 0.33, iron)
    b.beam(p(-a, i * 2 + 1, a), p(a, 3 + i * 2, a), 0.095, pale)
  }
  b.level = 0
  // Kitchen, outward-canted dining room and overhanging roof.
  slab(9.1, 47.55, 0.88, iron)
  taper(48.43, 50.43, 4.55, 4.55, 0x4c555c, glass)
  taper(50.43, 51.65, 4.55, 7.5, iron, steel)
  slab(15, 51.65, 0.53, pale)
  taper(52.18, 55.64, 7.5, 8.64, 0x374956, glass)
  slab(18.7, 55.64, 0.78, pale)
  slab(17.92, 56.42, 0.3, dark)
  b.level = 1
  for (const p of corners) {
    for (let i = -6; i <= 6; i++)
      b.beam(p(1.25 * i, 52.18, 7.5), p(1.44 * i, 55.64, 8.64), 0.19, pale, steel)
    for (let i = -4; i <= 4; i++)
      b.beam(p(i * 1.1, 48.43, 4.55), p(i * 1.1, 50.43, 4.55), 0.14, pale, steel)
    b.beam(p(-8.8, 57.65, 8.8), p(8.8, 57.65, 8.8), 0.12, dark)
    for (let j = -4; j <= 4; j++) b.beam(p(2.2 * j, 56.6, 8.8), p(2.2 * j, 57.65, 8.8), 0.09, dark)
  }
  b.level = 0
  taper(119.45, 121.5, 2.12, 3.15, iron, steel)
  slab(6.3, 121.25, 0.41, pale)
  taper(121.66, 124, 3.15, 3.65, 0x303a44, glass)
  slab(7.9, 124, 0.51, pale)
  slab(4.4, 124.51, 3.97, iron)
  slab(5.1, 128.48, 0.46, pale)
  taper(128.94, 131, 2.1, 0.94, iron, steel)
  for (const p of corners) {
    b.beam(p(-3.87, 126.65, 3.87), p(3.87, 126.65, 3.87), 0.14, iron, steel)
    b.beam(p(0.94, 130, 0.94), p(0.38, 137.8, 0.38), 0.21, iron, steel)
    b.level = 1
    for (let j = -3; j <= 3; j++) {
      b.beam(p(j * 1.05, 121.66, 3.15), p(j * 1.215, 124, 3.65), 0.15, pale, steel)
      b.beam(p(j * 1.29, 124.5, 3.87), p(j * 1.29, 126.65, 3.87), 0.09, iron)
    }
    b.level = 0
  }
  slab(2.8, 132.13, 0.37, iron)
  slab(1.66, 137.75, 0.28, dark)
  slab(0.39, 131, 15.46, iron)
  for (const y of [136.1, 140.6, 144.1]) slab(1.28, y, 0.17, iron)
  b.box(0, 0, 0.57, 0.57, 146.46, 146.78, 0xb52120)
}

// Small depth-tested points keep the red safety lights visible at 1–2 km.
export function beacons() {
  const lamps: P[] = [
    [0, 146.78, 0],
    [-3.87, 126.75, 3.87],
    [3.87, 126.75, -3.87],
  ]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(lamps.flat(), 3))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      varying float strength;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float d=length(eye.xyz);
        strength=(position.y>140.?1.:.63)*(1.-smoothstep(1340.,3020.,d));
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(5400./d,4.,10.);
      }`,
    fragmentShader: `
      varying float strength;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float glow=1.-smoothstep(.0,.47,r)+.24*pow(max(0.,1.-r),2.);
        gl_FragColor=vec4(vec3(2.8,.009,.002)*glow*strength,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const points = new Points(geometry, material)
  points.name = 'Funkturm · Hindernisfeuer'
  points.visible = false
  return points
}
