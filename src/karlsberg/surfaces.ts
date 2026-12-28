import {
  type BufferGeometry,
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  DoubleSide,
} from 'three'
import { clamp, mix, seeded } from '../world/path'

// True-scale bond and relief. A repeating tile is only 256 × 256 texels or less.
// Colour and surface normals share the same chipped edge and mortar profile.
export function masonry(geometry: BufferGeometry, stone: boolean) {
  const p = geometry.getAttribute('position'),
    n = geometry.getAttribute('normal'),
    uv = geometry.getAttribute('uv')
  const color = geometry.getAttribute('color')
  const w = stone ? 5.4 : 2.6,
    h = stone ? 3.04 : 2.72
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const vertical = Math.abs(n.getY(i)) < 0.78
    const u = vertical && Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? z : x
    uv.setXY(i, u / w, (vertical ? y : z) / h)
    // The local shadow camera is just 56 m across, the nearest approach is
    // 89 m away. Bake the occlusion under the projecting courses and the
    // sky bounce from the open forecourt once, in linear vertex colours.
    const nx = n.getX(i),
      ny = n.getY(i),
      nz = n.getZ(i)
    const exposure = clamp(nx * -0.92 + nz * 0.42, 0, 1)
    let factor = 1 + 0.38 * exposure
    if (stone) {
      if (y < 0.65) factor *= 0.58 + 0.42 * clamp((y + 0.68) / 1.33, 0, 1)
      if (y > 2.65 && y < 3.36) factor *= 1 - (0.32 * (y - 2.65)) / 0.71
    } else {
      const along = Math.min(Math.abs(x), Math.abs(z)),
        r = Math.max(Math.abs(x), Math.abs(z))
      if (y >= 3.48 && y < 4.2) factor *= 0.51 + (0.49 * (y - 3.48)) / 0.72
      if (y >= 10.3 && y < 11.53) factor *= 1 - (0.41 * (y - 10.3)) / 1.23
      if (y > 11.6 && y < 16.8 && r <= 3.81) factor *= 1 - 0.44 * clamp((along - 1.6) / 1.65, 0, 1)
      if (y > 33 && y < 35.6 && r < 3.89) factor *= 1 - (0.35 * (y - 33)) / 2.6
      if (y >= 36 && y < 41.61 && r < 3.17) factor *= 0.49
      if (y > 41.61 && y < 47.7 && r < 2.8) factor *= 0.69
    }
    if (ny < -0.74) factor *= 0.68
    color.setXYZ(i, color.getX(i) * factor, color.getY(i) * factor, color.getZ(i) * factor)
  }
  const random = seeded(stone ? 5501 : 1897)
  const width = 256,
    height = stone ? 128 : 256
  const diffuse = new Uint8Array(width * height * 4),
    normals = new Uint8Array(diffuse.length)
  const relief = new Float32Array(width * height)
  const rows = stone ? 8 : 32,
    cols = stone ? 6 : 10
  const variation = Array.from({ length: rows * cols }, () => [
    0.91 + random() * 0.175,
    0.94 + random() * 0.134,
  ])
  const base = stone ? [197, 161, 141] : [205, 107, 73],
    mortar = stone ? [139, 110, 93] : [153, 111, 92]
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const row = Math.floor((j * rows) / height)
      const x = ((i + 0.5) * cols) / width + (row % 2) * 0.5,
        y = ((j + 0.5) * rows) / height
      const [light, warm] = variation[row * cols + (Math.floor(x) % cols)]
      const edge = Math.min(
        (Math.abs(x - Math.round(x)) * width) / cols,
        (Math.abs(y - Math.round(y)) * height) / rows,
      )
      const rough = random() - 0.5
      const joint = Math.min(1, Math.max(0, edge - 0.16 + rough * (stone ? 1.18 : 0.56)))
      const index = j * width + i
      const grain = rough * (stone ? 35 : 18) + 5 * Math.sin(i * 0.27) * Math.cos(j * 0.54)
      relief[index] = joint * (stone ? 0.82 : 0.58) + rough * (stone ? 0.25 : 0.12)
      for (let k = 0; k < 3; k++) {
        const body = base[k] * light * (k === 0 ? 1 : warm)
        diffuse[index * 4 + k] = Math.min(255, mortar[k] + joint * (body - mortar[k]) + grain)
      }
      diffuse[index * 4 + 3] = 255
    }
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const index = j * width + i
      const a = relief[j * width + ((i - 1) & (width - 1))] - relief[j * width + ((i + 1) & (width - 1))]
      const b =
        relief[((j - 1) & (height - 1)) * width + i] - relief[((j + 1) & (height - 1)) * width + i]
      const scale = 127 / Math.sqrt(a * a + b * b + 1)
      normals[index * 4] = 128 + a * scale
      normals[index * 4 + 1] = 128 + b * scale
      normals[index * 4 + 2] = 128 + scale
      normals[index * 4 + 3] = 255
    }
  const map = new DataTexture(diffuse, width, height),
    normalMap = new DataTexture(normals, width, height)
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 4
    texture.needsUpdate = true
  }
  map.colorSpace = SRGBColorSpace
  return new MeshStandardMaterial({
    map,
    normalMap,
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.92,
  })
}

/** One repeat of the setts in metres, 14 courses and 13 stones wide. */
export const settSize = 2.56
export type Slab = [u: number, v: number, w: number, h: number]

/** Rough granite setts with real, open joints. Colour, dome and mossy joints
 * share one height field. `slabs` are the faces of single stones in UV space. */
export function setts() {
  const n = 256,
    rows = 14,
    cols = 13
  const random = seeded(23722446)
  const seams = Array.from({ length: rows }, (_, j) =>
    Array.from({ length: cols }, (_, i) => ((i + 0.5 * (j % 2) + 0.36 * (random() - 0.5)) * n) / cols),
  )
  const stones = seams.map((row) =>
    row.map(() => {
      const kind = random(),
        light = 0.8 + 0.36 * random()
      const rgb = kind < 0.2 ? [151, 122, 105] : kind < 0.35 ? [101, 104, 108] : [139, 132, 121]
      return rgb.map((k) => k * light)
    }),
  )
  const diffuse = new Uint8Array(4 * n * n),
    normals = new Uint8Array(4 * n * n),
    relief = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      // The courses wander by a centimetre and close at both tile edges.
      const wave = 1.1 * Math.sin((4 * Math.PI * x) / n) + 0.6 * Math.sin((10 * Math.PI * x) / n)
      const course = (((y + wave) * rows) / n + rows) % rows
      const j = Math.floor(course) % rows,
        seam = seams[j]
      let i = cols - 1
      while (i >= 0 && seam[i] > x) i--
      const from = i < 0 ? seam[cols - 1] - n : seam[i]
      const to = i === cols - 1 ? seam[0] + n : seam[i + 1]
      const f = course - Math.floor(course)
      const a = Math.min(x + 0.5 - from, to - x - 0.5),
        b = (Math.min(f, 1 - f) * n) / rows
      const r = 4.4
      const edge = a < r && b < r ? r - Math.hypot(r - a, r - b) : Math.min(a, b)
      const grit = random() - 0.5
      const face = clamp((edge - 1.05 + 0.5 * grit) / 1.1, 0, 1)
      const dome = 1 - (1 - clamp((edge - 0.8) / 5.4, 0, 1)) ** 2
      const k = y * n + x
      relief[k] = 2.3 * dome + 0.34 * grit * face
      const moss = clamp(0.5 + 0.5 * Math.sin((2 * Math.PI * (2 * x + y)) / n) + 0.6 * grit, 0, 1)
      const rgb = stones[j][(i + cols) % cols]
      const joint = [58 - 6 * moss, 53 + 8 * moss, 42 - 12 * moss]
      for (let c = 0; c < 3; c++)
        diffuse[4 * k + c] = clamp(
          mix(joint[c], rgb[c] * (0.83 + 0.17 * dome) + 24 * grit, face),
          0,
          255,
        )
      diffuse[4 * k + 3] = 255
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const at = (u: number, v: number) => relief[((v + n) % n) * n + ((u + n) % n)]
      const a = 0.5 * (at(x - 1, y) - at(x + 1, y)),
        b = 0.5 * (at(x, y - 1) - at(x, y + 1))
      const scale = 127 / Math.hypot(a, b, 1)
      normals.set([128 + a * scale, 128 + b * scale, 128 + scale, 255], 4 * (y * n + x))
    }
  const map = new DataTexture(diffuse, n, n),
    normalMap = new DataTexture(normals, n, n)
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 8
    texture.needsUpdate = true
  }
  map.colorSpace = SRGBColorSpace
  const material = new MeshStandardMaterial({
    map,
    normalMap,
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.9,
    // At a grazing angle the coarser distant terrain may rise by a few
    // centimetres. Pull the paving forward by about two pixels of depth.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const slabs = seams.flatMap((row, j) =>
    row.slice(1).map((to, i): Slab => {
      const from = row[i]
      return [(from + 2.6) / n, (j + 0.2) / rows, (to - from - 5.2) / n, 0.6 / rows]
    }),
  )
  return { material, slabs }
}

export const tile = {
  east: [12, 82, 1000, 192],
  west: [12, 296, 1000, 192],
  prussia: [12, 512, 220, 260],
  mark: [248, 512, 220, 260],
  quatrefoil: [485, 512, 140, 140],
  menu: [645, 512, 180, 261],
  lattice: [840, 512, 168, 168],
  counter: [840, 704, 168, 45],
  sign: [12, 800, 998, 92],
  arrow: [12, 916, 998, 90],
  transit: [485, 664, 140, 78],
} as const

/** Original heraldry, ceramic infill and lettering. Nothing loaded at runtime. */
export function patterns() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1024, 65)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const [rect, line1, line2] of [
    [tile.east, 'KOENIG WILHELM I', 'ZUM GEDAECHTNISS'],
    [tile.west, 'DER KREIS TELTOW', 'BAUTE MICH 1897'],
  ] as const) {
    const [x, y, w, h] = rect
    c.fillStyle = '#ce805b'
    c.fillRect(x, y, w, h)
    c.fillStyle = '#975039'
    for (let j = 0; j < 10; j++) {
      c.fillRect(x, y + (j * h) / 10, w, 1.8)
      for (let i = 0; i < 20; i++)
        c.fillRect(x + ((i + 0.5 * (j % 2)) * w) / 20, y + (j * h) / 10, 1.6, h / 10)
    }
    c.fillStyle = '#2d211f'
    c.font = 'bold 92px monospace'
    c.fillText(line1, x + w * 0.5, y + h * 0.27, w - 20)
    c.fillText(line2, x + w * 0.5, y + h * 0.77, w - 20)
  }
  for (const rect of [tile.prussia, tile.mark]) {
    c.save()
    c.translate(rect[0] + 110, rect[1] + 4)
    c.fillStyle = '#ede0c5'
    c.beginPath()
    c.moveTo(-106, 0)
    c.lineTo(106, 0)
    c.bezierCurveTo(104, 120, 88, 186, 0, 251)
    c.bezierCurveTo(-88, 186, -104, 120, -106, 0)
    c.fill()
    c.fillStyle = rect === tile.prussia ? '#1e2025' : '#a83824'
    for (let side = 0; side < 2; side++) {
      c.scale(-1, 1)
      c.beginPath()
      c.moveTo(0, 92)
      c.lineTo(31, 66)
      c.bezierCurveTo(30, 10, 89, -9, 95, 49)
      c.lineTo(91, 113)
      for (let k = 0; k < 5; k++) {
        c.lineTo(86 - 13 * k, 121 + 8 * k)
        c.lineTo(81 - 13 * k, 72 + 7 * k)
      }
      c.lineTo(14, 120)
      c.lineTo(51, 166)
      c.lineTo(26, 158)
      c.lineTo(7, 146)
      c.lineTo(29, 198)
      c.lineTo(12, 191)
      c.lineTo(0, 224)
      c.fill()
    }
    c.beginPath()
    c.moveTo(-13, 140)
    c.lineTo(-14, 50)
    c.lineTo(-32, 43)
    c.lineTo(-15, 28)
    c.lineTo(7, 29)
    c.lineTo(19, 23)
    c.lineTo(12, 52)
    c.lineTo(18, 142)
    c.fill()
    c.fillStyle = '#b98134'
    c.fillRect(-18, 16, 30, 7)
    c.restore()
  }
  const [x, y, w] = tile.quatrefoil
  c.fillStyle = '#522d25'
  c.fillRect(x, y, w, w)
  c.strokeStyle = '#9d6444'
  c.lineWidth = 7
  c.strokeRect(x + 5, y + 5, w - 10, w - 10)
  c.fillStyle = '#c9bea4'
  for (let i = 0; i < 4; i++) {
    c.fillRect(x + 17 + 86 * (i % 2), y + 17 + 86 * Math.floor(i / 2), 19, 19)
    c.beginPath()
    c.arc(
      x + 70 + 27 * Math.cos((i * Math.PI) / 2),
      y + 70 + 27 * Math.sin((i * Math.PI) / 2),
      22,
      0,
      2 * Math.PI,
    )
    c.fill()
  }
  c.fillStyle = '#894538'
  c.fillRect(x + 58, y + 58, 24, 24)
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = (i + j) % 2 ? '#773e30' : '#d18a61'
      c.fillRect(840 + i * 21, 512 + j * 21, 21, 21)
    }
  c.fillStyle = '#213831'
  for (const [u, v, a, b] of [tile.sign, tile.arrow, tile.menu, tile.counter]) c.fillRect(u, v, a, b)
  c.fillStyle = '#ffe9be'
  c.font = 'bold 19px serif'
  c.fillText('AUSSCHANK', 924, 727, 156)
  c.font = 'bold 82px serif'
  c.fillText('K A I S E R G A R T E N', 511, 851, 940)
  c.font = 'bold 75px sans-serif'
  c.fillText('←  BIERGARTEN', 511, 966, 940)
  {
    // Neutral supplementary plate for the bus drive.
    const [u, v, a, b] = tile.transit
    c.fillStyle = '#f5f2e9'
    c.fillRect(u, v, a, b)
    c.strokeStyle = '#24272a'
    c.lineWidth = 3
    c.strokeRect(u + 4, v + 4, a - 8, b - 8)
    c.fillStyle = '#24272a'
    c.font = 'bold 25px sans-serif'
    c.fillText('Linienverkehr', u + a / 2, v + 27, a - 18)
    c.fillText('frei', u + a / 2, v + 55, a - 18)
    c.fillStyle = '#ffe9be'
  }
  c.font = 'italic 31px serif'
  for (const [i, t] of ['Heute', '— ✶ —', 'Apfelschorle', 'Brezeln', 'Kaffee', 'Kuchen'].entries())
    c.fillText(t, 735, 545 + i * 39, 158)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
