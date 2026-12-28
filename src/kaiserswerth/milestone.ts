import { type Builder, type P, stone } from './fabric'
import { cut, type Ground, type Options, shift } from './river'

// Myriameterstein LIX on the Leinpfad, 400 m north of Haus Werth. The
// restored stone was put back the wrong way round. Its landward side with the
// distances to Basel and Rotterdam now faces the path and the river.
export const site = { x: -2309.8, z: -9806.6 }
/** Axes left of the riding line. OSM has the stone at 2.3 m, which would
 * touch the side camera. */
export const setback = { stone: 3.62, fence: 4.5 }

const sandstone = stone(0x9f9076)
const plinth = stone(0x94866d)
const cap = stone(0xa79d85)
const groove = 0x43392d
const oak = [0x7d6c55, 0x8b7b61, 0x6e6050]
const wire = 0x59645a

// Hand-cut letters on a grid of 6 units per capital. Each pair of digits is
// one point. The first entry is the advance width.
export const glyphs: Record<string, [width: number, strokes: string]> = {
  '0': [3, '10010516263531201020'],
  '1': [2, '041610'],
  '2': [3, '05162635340030'],
  '3': [3, '05162635342313 2332312010 1001'],
  '4': [3, '2026022232 2232'],
  '5': [3, '36060323323120100001'],
  '7': [3, '063610'],
  '8': [3, '13040516263534231302011020313223'],
  '9': [3, '3323130405162635321000'],
  ',': [1, '1100'],
  '.': [1, '0010'],
  K: [4, '0006 4603 1440'],
  M: [5, '0006235650'],
  B: [3, '0006162534231303 23323110100000'],
  L: [3, '060030'],
  R: [4, '0006263534230303 2340'],
  G: [4, '45361605011030414323'],
  a: [3, '0414243330 321201102031'],
  b: [3, '060010313324140403'],
  d: [3, '363020100103142433'],
  e: [3, '0232332414030110203031'],
  i: [1, '0004'],
  m: [4, '0004 03142320 23344340'],
  n: [3, '0004 031424333330'],
  o: [3, '100103142433312010'],
  r: [2, '0004 03142423'],
  s: [2, '241403211000'],
  t: [2, '16111020 0424'],
  v: [3, '041034'],
  z: [2, '04240020'],
}

/** One centred line on the face at local z. Decimals are cut smaller. */
export function inscribe(m: Builder, text: string, y: number, z: number, width: number, height: number) {
  const small = (i: number) => /,\d*$/.test(text.slice(0, i)) && /\d/.test(text[i])
  const advance = (i: number) =>
    text[i] === ' ' ? 1.8 : ((glyphs[text[i]]?.[0] ?? 0) + 1.4) * (small(i) ? 0.72 : 1)
  let total = -1.4
  for (let i = 0; i < text.length; i++) total += advance(i)
  const sx = width / total,
    pen = 0.004
  let at = -width / 2
  for (let i = 0; i < text.length; i++) {
    const f = small(i) ? 0.72 : 1
    for (const line of glyphs[text[i]]?.[1].split(' ') ?? [])
      for (let j = 3; j < line.length; j += 2) {
        const point = (k: number): [number, number] => [
          at + Number(line[k - 1]) * sx * f,
          y + (Number(line[k]) * height * f) / 6,
        ]
        const [a, b] = point(j - 2),
          [c, d] = point(j)
        const k = Math.hypot(c - a, d - b) || 1
        const u = ((d - b) / k) * pen,
          v = ((a - c) / k) * pen
        m.face(groove, [a - u, b - v, z], [a + u, b + v, z], [c + u, d + v, z], [c - u, d - v, z])
      }
    at += advance(i) * sx
  }
}

/** Local X in riding direction, +Z towards the path. */
function block(m: Builder) {
  const eaves = 1.12
  m.monolith = true
  m.box(0, -0.6, 0, 0.61, 1.05, 0.61, plinth)
  m.box(0, 0.5, 0, 0.5, eaves - 0.5, 0.5, sandstone)
  const ring = (r: number, y: number): P[] => [
    [-r, y, -r],
    [r, y, -r],
    [r, y, r],
    [-r, y, r],
  ]
  const low = ring(0.305, 0.45),
    high = ring(0.25, 0.51),
    top = ring(0.25, eaves)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.face(plinth, low[i], low[j], high[j], high[i])
    m.face(cap, top[i], top[j], [0, eaves + 0.045, 0])
  }
  m.monolith = false
  m.detail(2, () => {
    const z = 0.254
    inscribe(m, '590,000 K.M.', eaves - 0.146, z, 0.408, 0.066)
    inscribe(m, 'von BaseL', eaves - 0.24, z, 0.303, 0.06)
    m.panel(0, eaves - 0.315, z, 0.166, 0.015, groove)
    inscribe(m, '234,450 K.M.', eaves - 0.423, z, 0.39, 0.066)
    inscribe(m, 'bis Rotterdam.', eaves - 0.511, z, 0.405, 0.06)
    m.at(0, 0, 0, Math.PI / 2, () => {
      inscribe(m, '227,180 K.M.', eaves - 0.19, z, 0.4, 0.066)
      inscribe(m, 'von der', eaves - 0.3, z, 0.22, 0.06)
      inscribe(m, 'Landes Grenze', eaves - 0.41, z, 0.405, 0.06)
    })
  })
}

export function milestone(m: Builder, route: Options['route'], ground: Ground) {
  const line = route.filter((p) => Math.abs(p.x - site.x) < 90 && Math.abs(p.z - site.z) < 90)
  const here = cut(line, site.z, site.x)
  if (!here) return
  const [x, , z] = shift(here, -setback.stone)
  m.at(x, ground(x, z), z, here.angle, () => block(m))

  // Split-oak posts and three strands along the pasture behind the stone.
  let last: P[] | undefined
  for (let i = -14; i <= 14; i++) {
    const edge = cut(line, site.z + 1.1 + i * 2.45, site.x)
    if (!edge) continue
    const jitter = (k: number) => Math.sin(i * 12.99 + k * 78.2)
    const [px, , pz] = shift(edge, -setback.fence - 0.05 * jitter(1))
    const y = ground(px, pz)
    const height = 0.94 + 0.07 * jitter(2)
    const lean = (h: number): P => [px + 0.035 * h * jitter(3), y + h, pz + 0.045 * h * jitter(4)]
    m.beam(lean(-0.4), lean(height), 0.115 + 0.02 * jitter(5), oak[(i + 15) % 3])
    const strands = [0.3, 0.57, 0.84].map(lean)
    if (last) {
      const from = last
      m.detail(2, () => strands.forEach((p, k) => m.beam(from[k], p, 0.011, wire)))
    }
    last = strands
  }
}
