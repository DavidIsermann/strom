import {
  BufferGeometry,
  CustomBlending,
  OneFactor,
  ZeroFactor,
  MeshBasicMaterial,
  DoubleSide,
  Float32BufferAttribute,
  Int8BufferAttribute,
  Uint16BufferAttribute,
  MeshLambertMaterial,
  Uint8BufferAttribute,
  type Texture,
} from 'three'
import { seeded } from '../world/path'
import type { Circuit } from '../world/course'
import { paint } from './material'
import { line, middle, rows, verge, way, type Ground, type XY } from './paths'

// Cut grass, flowering fringe, mixed scrub and young whips. All four tiles
// are painted once. The lower edge sinks into the soil at each planted end.
export function hedgerow() {
  return paint(512, 256, (c) => {
    const random = seeded(142744758)
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(i * 128, 0)
      c.beginPath()
      c.rect(2, 2, 124, 254)
      c.clip()
      if (i < 2) {
        for (let j = 0; j < 129; j++) {
          const x = random() * 96 + 16
          const t = Math.sin(((x - 16) * Math.PI) / 96)
          const y = 239 - (0.33 + random() * 0.66) * t * (206 + 21 * Math.sin(x * 0.13))
          const bend = (random() - 0.49) * 39 + 6 * Math.cos(x * 0.17)
          const end = x + bend,
            grain = i === 1 && j % 10 === 0
          const color = c.createLinearGradient(0, 245, 0, y)
          color.addColorStop(0, '#666936')
          color.addColorStop(1, ['#c2ba72', '#9db559', '#e9cc84', '#89a44c', '#919547'][j % 5])
          c.fillStyle = color
          c.beginPath()
          c.moveTo(x - 0.93, 256)
          c.quadraticCurveTo(x, y + 21, end, y)
          c.quadraticCurveTo(x + 2, y + 26, x + 0.86, 256)
          c.fill()
          if (grain && t > 0.6) {
            c.fillStyle = j % 3 ? '#fffad3' : '#ffb314'
            c.beginPath()
            c.ellipse(end, y, 1.45 + random(), 4.85, 0.07, 0, Math.PI * 2)
            c.fill()
          }
        }
      } else {
        const tree = i === 3
        if (tree) {
          c.fillStyle = '#59462b'
          c.fillRect(62, 74, 4, 182)
          for (let j = 0; j < 11; j++) {
            c.strokeStyle = '#4c422a'
            c.lineWidth = 2.2
            c.beginPath()
            c.moveTo(64, 196 - j * 10)
            c.lineTo(64 + (j % 2 ? 1 : -1) * 36, 132 - j * 9)
            c.stroke()
          }
        }
        for (let j = 0; j < 496; j++) {
          const x = random() * 106 + 11,
            u = (x - 64) / 53
          const margin = Math.sqrt(1 - u * u)
          const y = tree
            ? 108 + (random() - 0.5) * 166 * margin + 12 * Math.sin(x * 0.19)
            : 231 + 12 * Math.sin(x * 0.27) - margin * random() * (172 + 18 * Math.cos(x * 0.12))
          const light = 14 + (256 - y) * 0.087 + random() * 15
          c.fillStyle = 'hsl(' + (64 + random() * 39) + ' 40% ' + light + '%)'
          c.beginPath()
          c.ellipse(x, y, 1.5 + random() * 3.7, 3 + random() * 9, random() - 0.5, 0, Math.PI * 2)
          c.fill()
        }
      }
      c.restore()
    }
  })
}

export const plantReach = 109
export function leaves(map: Texture) {
  const material = new MeshLambertMaterial({
    map,
    side: DoubleSide,
    vertexColors: true,
    alphaTest: 0.19,
    alphaToCoverage: true,
  })
  material.name = 'Am Staad · Wiesenkräuter und Junggehölz'
  material.userData.roadLight = true
  material.blending = CustomBlending
  material.blendSrc = OneFactor
  material.blendDst = ZeroFactor
  material.blendSrcAlpha = ZeroFactor
  material.blendDstAlpha = OneFactor
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec2 shoot;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed.y-=shoot.x*smoothstep(shoot.y*.61,shoot.y,distance(cameraPosition.xz,position.xz));
    `,
      )
    // Both sides of a clump receive the diffuse light from above.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      vec4 texel=textureGrad(map,vMapUv,clamp(dFdx(vMapUv),-.028,.028),clamp(dFdy(vMapUv),-.028,.028));
      diffuseColor.rgb*=texel.rgb;
      diffuseColor.a*=texel.a;
    `,
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n if (!gl_FrontFacing)normal=-normal;',
      )
  }
  return material
}

// Translucent footprints ground the clumps and short park furniture where
// shadow maps cannot resolve their contact. One draw, no shadow texture.
export class Footprints {
  private positions: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  constructor(private ground: Ground) {}
  add([x, z]: XY, angle: number, w: number, d: number, strength: number, base = 0.022) {
    const first = this.positions.length / 3,
      c = Math.cos(angle),
      s = Math.sin(angle)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const u = x + c * w * i - s * d * j,
          v = z + s * w * i + c * d * j
        this.positions.push(u, this.ground(u, v) + base, v)
        this.uv.push(i, j, strength)
      }
    this.indices.push(first, first + 1, first + 3, first, first + 3, first + 2)
  }
  build() {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('shadowUV', new Float32BufferAttribute(this.uv, 3))
    geo.setIndex(this.indices)
    geo.computeBoundingSphere()
    const shade = new MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: 0x151808,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    shade.name = 'Am Staad · Bodenkontakt'
    shade.onBeforeCompile = (shader) => {
      const varying = 'varying vec3 vPatch;\n'
      shader.vertexShader =
        varying +
        'attribute vec3 shadowUV;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vPatch=shadowUV;
        vPatch.z*=1.-smoothstep(14.,42.,distance(cameraPosition.xz,position.xz));
      `,
        )
      shader.fragmentShader =
        varying +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        diffuseColor.a*=vPatch.z*(1.-smoothstep(.0,.99,dot(vPatch.xy,vPatch.xy)));
      `,
        )
    }
    return { geo, shade }
  }
}

class Plants {
  private positions: number[] = []
  private stems: number[] = []
  private normals: number[] = []
  private uv: number[] = []
  private colours: number[] = []
  private indices: number[] = []
  constructor(
    private ground: Ground,
    private rand: () => number,
    private shadows: Footprints,
  ) {}
  plant([x, z]: XY, yaw: number, w: number, h: number, tile: number, ceiling = Infinity) {
    const first = this.positions.length / 3,
      base = this.ground(x, z)
    const dx = Math.cos(yaw) * w * 0.5,
      dz = Math.sin(yaw) * w * 0.5
    const light = 0.67 + this.rand() * 0.32
    const reach = tile < 2 ? 48 + this.rand() * 31 : plantReach - this.rand() * 27
    if (tile === 3 && trunks.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 3.36 ** 2)) return
    if (first % 12 === 0 && !trunks.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 2.2 ** 2))
      this.shadows.add([x, z], yaw, w * 0.56, Math.min(0.83, w * 0.42), tile > 1 ? 0.49 : 0.24)
    for (const sign of [-1, 1]) {
      const px = x + sign * dx,
        pz = z + sign * dz
      const y = this.ground(px, pz)
      for (const top of [0, 1]) {
        const py = top
          ? Math.min(Math.max(ceiling, y + 0.1), base * 0.29 + y * 0.71 + h * (1 + 0.115 * sign))
          : y - (tile < 2 ? 0.04 : 0.17)
        const lean = top ? (tile === 2 ? 0.24 : 0.065) : 0
        this.positions.push(px + lean * dz, py, pz - lean * dx)
        this.normals.push(5 * sign, 126, 13)
        this.uv.push(tile * 16384 + (sign > 0 ? 16220 : 164), top * 65535)
        this.stems.push(py - y + 0.09, reach)
        const v = light * (top ? 255 : 170)
        this.colours.push(v, v, v * (tile === 3 ? 0.79 : 1))
      }
    }
    this.indices.push(first, first + 1, first + 3, first, first + 3, first + 2)
  }
  build() {
    const geo = new BufferGeometry()
    geo.setIndex(this.indices)
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('normal', new Int8BufferAttribute(this.normals, 3, true))
    geo.setAttribute('uv', new Uint16BufferAttribute(this.uv, 2, true))
    geo.setAttribute('shoot', new Float32BufferAttribute(this.stems, 2))
    geo.setAttribute('color', new Uint8BufferAttribute(this.colours, 3, true))
    geo.computeBoundingSphere()
    return geo
  }
}

// Leave gaps in the hedge at existing Nordgrün trunks.
const trunks = [
  [-3270, -3421],
  [-3118, -3358],
  [-2782, -3203],
  [-3217, -3406],
  [-3192, -3392],
  [-3134, -3362],
  [-3105, -3346],
  [-3423, -3509],
  [-3403, -3499],
  [-3286, -3439],
  [-3246, -3418],
  [-3390, -3493],
  [-3373, -3484],
  [-3361, -3478],
  [-3350, -3473],
  [-3329, -3463],
]

export function planting(course: Circuit, ground: Ground) {
  const rand = seeded(23473739)
  const shade = new Footprints(ground)
  const beds = new Plants(ground, rand, shade)
  // The simplified relief raises the nursery almost to the dike crest.
  const sightline = course.at(2667).y + 1.25
  function seam(from: number, to: number, offset: number, depth: number, step: number, height: number) {
    for (let s = from; s < to; s += step * (0.42 + rand()) * 0.93) {
      const p = course.at(s)
      const patch = 0.5 + 0.24 * Math.sin(s * 0.64) + 0.25 * Math.sin(s * 0.187)
      // Reserve the running line from north-walks, including its lateral drift.
      const d = s >= 2473 && s <= 2647 && offset < 3 ? 3.96 + rand() * 0.45 : offset + rand() * depth
      const w = 0.39 + rand() * 0.53
      const angle = Math.atan2(p.dz, p.dx) + rand() * 1.8 - 0.9
      const h = Math.min(d < 3.86 ? 0.207 : 1, height * (0.45 + 0.82 * patch) * (0.62 + rand() * 0.64))
      if (s > 2330 && [2363, 2499, 2561, 2601].some((t) => Math.abs(s - t) < 2.2 && d > 4.4)) continue
      const q = verge(course, s, d)
      beds.plant(q, angle, w, h, rand() < patch * 0.48 ? 1 : 0)
      if (rand() < 0.38) beds.plant(q, angle + 1.47, w * 0.94, h * (0.78 + rand() * 0.19), 0)
    }
  }
  // Existing Verge skips the fan section and this inland side of the dike.
  // Leave the paved mouths, the bench at 33311 m and walking strips open.
  for (const [a, b] of [
    [1648, 1779],
    [1784, 1820],
    [1824, 1902],
    [1909, 1969],
    [1981, 2090],
  ])
    seam(a, b, 2.13, 0.77, 0.31, 0.205)
  for (const [a, b] of [
    [1660, 1748],
    [1813, 1818],
    [1879, 1883],
    [1886, 1894],
    [1909, 1914],
    [1943, 1961],
  ])
    seam(a, b, 2.22, 0.47, 0.263, 0.233)
  for (const [a, b] of [
    [2362, 2458],
    [2470, 2759],
  ]) {
    seam(a, b, 2.33, 2.08, 0.32, 0.26)
    seam(a, b, 4.52, 2.56, 0.39, 0.45)
    seam(a, b, 6.85, 4.4, 0.58, 0.77)
  }
  const boundary = way('984097062')
  function shrubs(path: XY[], height: number, ceiling = Infinity) {
    line(path, 1.08, (p, a, s) => {
      const h = height * (0.72 + 0.21 * Math.cos(0.3 * s) + rand() * 0.38)
      const q = [p[0] + rand() - 0.5, p[1] + rand() - 0.5]
      if (trunks.some(([x, z]) => (x - q[0]) ** 2 + (z - q[1]) ** 2 < 2.6 ** 2)) return
      beds.plant(q, a + rand() - 0.5, 2.43, h, 2, ceiling)
      beds.plant(q, a + 1.19, 1.94, h * 0.94, 2, ceiling)
      beds.plant(q, a - 0.88, 1.8, h * 0.74, 2, ceiling)
    })
  }
  shrubs([middle(boundary[19], boundary[20], 0.21), ...boundary.slice(20, 23)], 1.26)
  shrubs([verge(course, 1889.9, 10.36), verge(course, 1893.5, 10.3)], 0.72)
  shrubs([verge(course, 1908.4, 8.94), verge(course, 1913.4, 9.3)], 0.8)
  shrubs([verge(course, 1971.7, 7.7), verge(course, 1973.9, 8.5)], 0.8)
  shrubs([verge(course, 1796, 27.48), verge(course, 1770, 19.65)], 0.81)
  shrubs([verge(course, 2524, 16.9), verge(course, 2372, 15.2)], 1.26)
  const nursery = way('142744758')
  shrubs([middle(nursery[5], nursery[6], 0.68), ...nursery.slice(6, 9)], 2.31, sightline)
  for (let s = 2540; s < 2750; s += 6.7 + rand() * 5) {
    const p = verge(course, s, (s < 2680 ? 20.1 : 15.8) + rand() * 1.65)
    if (Math.abs(s - 2604.6) < 4) continue
    const h = 2.7 + rand() * 1.78
    for (const a of [0.18, 1.6, 2.68])
      beds.plant(p, a, 3.32 + 0.67 * Math.sin(s * 0.43), h, 3, sightline)
  }

  // Rows parallel to the visible planting beds north of the unpaved track.
  // Keep the new whips well below the Nordgrün canopy and the stadium roof.
  for (const row of rows) {
    const h = 1.5 + rand() * 1.2
    line(row, 4, (p, a, d) => {
      if (d < 1) return
      const size = h * (0.74 + 0.28 * rand())
      const q = [p[0] + rand() * 0.4 - 0.2, p[1] + rand() * 0.5 - 0.25]
      beds.plant(q, a + 0.05, 1.9, size, 3, sightline)
      beds.plant(q, a + 1.65, 1.9, size, 3, sightline)
    })
  }
  // Planted island enclosed by the loop on Lohauser Deich.
  shrubs([verge(course, 1836, 19.5), verge(course, 1849, 21.5), verge(course, 1855, 26.8)], 1.38)
  shrubs([verge(course, 1855, 28), verge(course, 1852, 30)], 1.83)
  // Low clumps over the wider sections of turf, set back from the kerb.
  for (const [a, b] of [
    [1695, 1744],
    [1791, 1817],
    [1826, 1865],
    [1869, 1887],
    [1990, 2023],
  ]) {
    for (let s = a; s < b; s += 1.3 + rand() * 3.84) {
      const size = 2.3 + rand() * 3.82
      const width = s < 1820 ? 2.45 : s < 1865 ? 1.26 : 0.5
      seam(s, Math.min(s + size, b), 2.88 + rand() * width, 0.35, 0.495, 0.174)
    }
  }
  return { foliage: beds.build(), shade }
}
