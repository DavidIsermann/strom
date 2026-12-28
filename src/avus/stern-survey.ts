// Großer Stern (OSM node 27089520), where Königsweg, Hüttenweg and
// Kronprinzessinnenweg meet beside the A115 ramps. Kerb lines and markings
// digitised from the Berlin TrueDOP20 of summer 2025 and checked against the
// spring flight, heights of the uprights measured in the airborne laser scan
// (tile 3dm_33_380_5814). Local metres, dl-de/zero-2-0. See README.md.
export type Spot = [x: number, z: number]
export type Bed = 'concrete' | 'asphalt' | 'worn' | 'ramp' | 'grit' | 'walk'
export type Patch = {
  bed: Bed
  outline: Spot[]
  /** Stations between which the patch closes along the edge of the course.
   * The surface follows the real road edge, `chord` only serves the masks. */
  road?: { side: 1 | -1; from: number; to: number; chord: Spot[] }
}

// prettier-ignore
const plots: Patch[] = [
  // Slab field between the mouth of Teltower Weg and Hüttenweg. The first two
  // points flare from the edge of the course into the mouth.
  { bed: 'concrete', outline: [
    [-931.74,2261.48],[-932.9,2261.6],[-934.6,2261.2],[-936.2,2258.1],[-936.9,2255.7],[-939.8,2255.8],[-940.3,2257.7],[-943.9,2258.8],
    [-941.3,2264.2],[-942.7,2268.2],[-944.3,2270.8],[-945.9,2273.0],[-948.0,2274.7],[-951.5,2276.1],[-954.5,2275.7],
    [-958.0,2274.1],[-961.1,2273.3],[-963.6,2272.8],[-966.1,2272.0],[-966.6,2273.3],[-966.3,2280.0],[-964.7,2281.3],
    [-963.4,2282.8],[-963.2,2284.3],[-962.1,2286.5],[-961.9,2288.4],[-961.5,2288.7],
  ], road: { side: 1, from: 2671.3, to: 2711.3, chord: [[-958.2,2290.2],[-950.7,2281.6],[-943.9,2274.3],[-930.7,2261.0]] } },
  // Parking bay, patched with a thin bituminous layer.
  { bed: 'worn', outline: [
    [-943.9,2258.8],[-947.4,2260.0],[-948.4,2260.6],[-952.3,2262.5],[-953.3,2265.0],[-954.7,2268.5],[-956.2,2269.8],
    [-959.1,2272.1],[-961.1,2273.3],[-958.0,2274.1],[-954.5,2275.7],[-951.5,2276.1],[-948.0,2274.7],[-945.9,2273.0],
    [-944.3,2270.8],[-942.7,2268.2],[-941.3,2264.2],
  ] },
  { bed: 'asphalt', outline: [
    [-961.5,2288.7],[-961.9,2288.4],[-962.1,2286.5],[-963.2,2284.3],[-963.4,2282.8],[-964.4,2283.8],[-964.7,2286.1],
    [-965.0,2289.0],[-965.4,2291.8],[-968.1,2296.0],[-970.9,2300.2],
  ], road: { side: 1, from: 2711.3, to: 2727, chord: [[-968.1,2302.5],[-958.2,2290.2]] } },
  // Kerbside parking on Kronprinzessinnenweg (OSM way 1000010831).
  { bed: 'grit', outline: [
    [-970.9,2300.2],[-974.6,2305.0],[-981.7,2314.7],[-988.5,2324.6],[-992.1,2330.7],
  ], road: { side: 1, from: 2727, to: 2769, chord: [[-993.8,2335.7],[-980.9,2319.1],[-968.1,2302.5]] } },
  { bed: 'concrete', outline: [
    [-934.6,2272.0],[-934.8,2274.6],[-934.8,2276.6],[-934.1,2279.0],[-935.5,2282.8],[-937.0,2287.6],
  ], road: { side: -1, from: 2680.3, to: 2699.8, chord: [[-947.0,2284.7],[-940.4,2277.6],[-933.7,2270.7]] } },
  { bed: 'ramp', outline: [
    [-934.1,2279.0],[-933.2,2280.5],[-931.9,2281.4],[-930.4,2281.5],[-928.9,2281.2],[-927.6,2280.3],[-927.4,2278.4],
    [-925.4,2275.9],[-915.9,2282.1],[-915.6,2283.6],[-914.3,2286.1],[-912.4,2288.0],[-915.1,2290.9],[-916.6,2293.4],
    [-922.6,2291.3],[-931.7,2289.2],[-937.0,2287.6],[-935.5,2282.8],
  ] },
  // Hüttenweg keeps its slabs right through the junction and under the A115.
  { bed: 'concrete', outline: [
    [-937.0,2287.6],[-931.7,2289.2],[-922.6,2291.3],[-916.6,2293.4],[-919.9,2296.4],[-925.0,2294.9],[-928.0,2295.7],
    [-937.1,2293.3],[-944.2,2301.1],[-945.2,2300.5],[-945.0,2299.5],[-944.8,2297.3],[-945.1,2295.3],[-946.3,2293.6],
    [-947.6,2292.4],[-951.1,2292.0],
  ], road: { side: -1, from: 2699.8, to: 2708.3, chord: [[-952.6,2291.0],[-947.0,2284.7]] } },
  { bed: 'ramp', outline: [
    [-937.1,2293.3],[-928.0,2295.7],[-932.7,2297.8],[-937.8,2305.6],[-944.2,2301.1],
  ] },
  { bed: 'walk', outline: [
    [-928.0,2295.7],[-925.0,2294.9],[-922.4,2295.7],[-924.0,2297.9],[-927.4,2300.7],[-932.6,2299.0],[-932.7,2297.8],
  ] },
]

/** Free outer edges. The remaining sides meet the course, a ramp or the
 * floor of the underpass. Numbers are stations on the edge of the course. */
// prettier-ignore
const verges: { side: 1 | -1; from?: number; to?: number; line: Spot[] }[] = [
  { side: 1, from: 2671.3, to: 2769, line: [
    [-931.74,2261.48],[-932.9,2261.6],[-934.6,2261.2],[-936.2,2258.1],[-936.9,2255.7],[-939.8,2255.8],[-940.3,2257.7],[-943.9,2258.8],
    [-947.4,2260.0],[-948.4,2260.6],[-952.3,2262.5],[-953.3,2265.0],[-954.7,2268.5],[-956.2,2269.8],[-959.1,2272.1],
    [-961.1,2273.3],[-963.6,2272.8],[-966.1,2272.0],[-966.6,2273.3],[-966.3,2280.0],[-964.7,2281.3],[-963.4,2282.8],
    [-964.4,2283.8],[-964.7,2286.1],[-965.0,2289.0],[-965.4,2291.8],[-968.1,2296.0],[-970.9,2300.2],[-974.6,2305.0],
    [-981.7,2314.7],[-988.5,2324.6],[-992.1,2330.7],
  ] },
  { side: -1, from: 2680.3, line: [
    [-934.6,2272.0],[-934.8,2274.6],[-934.8,2276.6],[-934.1,2279.0],[-933.2,2280.5],[-931.9,2281.4],[-930.4,2281.5],
    [-928.9,2281.2],[-927.6,2280.3],[-927.4,2278.4],
  ] },
  { side: -1, to: 2708.3, line: [
    [-944.2,2301.1],[-945.2,2300.5],[-945.0,2299.5],[-944.8,2297.3],[-945.1,2295.3],[-946.3,2293.6],[-947.6,2292.4],
    [-951.1,2292.0],
  ] },
  { side: -1, line: [[-915.9,2282.1],[-915.6,2283.6],[-914.3,2286.1],[-912.4,2288.0]] },
  { side: -1, line: [[-927.4,2300.7],[-932.6,2299.0],[-932.7,2297.8],[-937.8,2305.6]] },
]

/** The survey only marks where an edge turns. On both flights the free edges
 * are worn round, so corners that belong to a single patch and lie inside a
 * free edge turn into short arcs. Shared corners and ends stay in place. */
const same = (a: Spot, b: Spot) => a[0] === b[0] && a[1] === b[1]
function soften(ring: Spot[]) {
  return ring.flatMap((p, i): Spot[] => {
    const a = ring[i - 1],
      b = ring[i + 1]
    const free = verges.some(({ line }) => line.slice(1, -1).some((q) => same(p, q)))
    const owners = plots.filter(({ outline }) => outline.some((q) => same(p, q))).length
    if (!a || !b || !free || owners !== 1) return [p]
    const toward = (q: Spot) => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1])
      const t = Math.min(1.3, d * 0.45) / d
      return [(q[0] - p[0]) * t, (q[1] - p[1]) * t]
    }
    const u = toward(a),
      v = toward(b)
    // Below some 20 degrees the bend already reads as a curve.
    const straight = -(u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)
    if (straight > 0.94) return [p]
    return [0, 1 / 3, 2 / 3, 1].map((t) => [
      p[0] + u[0] * (1 - t) ** 2 + v[0] * t ** 2,
      p[1] + u[1] * (1 - t) ** 2 + v[1] * t ** 2,
    ])
  })
}
export const patches = plots.map((plot) => ({ ...plot, outline: soften(plot.outline) }))
export const banks = verges.map((verge) => ({ ...verge, line: soften(verge.line) }))

/** White lines as [width, dash, gap, ...points]. A zero dash is continuous. */
export const markings: [width: number, dash: number, gap: number, ...line: Spot[]][] = [
  [0.5, 0, 0, [-926.7, 2279.7], [-916.1, 2282.5]],
  [0.5, 0, 0, [-944.1, 2286.1], [-946.3, 2292.9]],
  [0.12, 0, 0, [-934.6, 2276.6], [-933.9, 2279.1], [-933.1, 2280.7], [-931.9, 2281.6], [-930.4, 2281.7]],
  [0.12, 0, 0, [-930.4, 2281.7], [-928.8, 2281.4], [-927.4, 2280.4]],
  // prettier-ignore
  [0.25, 1, 0.9, [-933.2,2287.8],[-930.8,2286.6],[-928.3,2285.9],[-925.8,2285.5],[-923.3,2285.8],[-920.8,2286.3],[-918.2,2287],[-915.7,2287.8],[-913.2,2288.5]],
  [0.25, 1.6, 1.5, [-934.1, 2288.4], [-944.2, 2301.1]],
  // The four rows of blocks for cyclists on Hüttenweg.
  [0.42, 0.42, 0.3, [-962.7, 2274.7], [-950.2, 2280.2]],
  [0.42, 0.42, 0.3, [-961.6, 2273.4], [-949.2, 2278.4]],
  [0.42, 0.42, 0.3, [-941.9, 2280.5], [-935.6, 2282.4]],
  [0.42, 0.42, 0.3, [-943.6, 2281.9], [-939.8, 2282.7]],
]

/** The row seen in the bay on the spring flight. Heading as atan2(dx, dz),
 * scale from the length in the picture. The dark paints and the white vans are
 * those of the flights, silver and blue break up two more white cars. */
export type Parked = {
  x: number
  z: number
  yaw: number
  van: boolean
  paint: number
  scale: number
  /** The car next to the approach gets the finest coachwork. */
  close?: boolean
  /** Glazed sides instead of a panel van. */
  windows?: boolean
}
// prettier-ignore
export const parked: Parked[] = [
  { x: -942.7, z: 2260.4, yaw: -3.0, van: false, paint: 0x8b9296, scale: 1.04, close: true },
  { x: -947.1, z: 2260.8, yaw: -2.83, van: false, paint: 0x34454f, scale: 0.95 },
  { x: -949.9, z: 2264.4, yaw: -2.39, van: true, paint: 0xd9d8d0, scale: 1.05, windows: true },
  { x: -951.9, z: 2266.6, yaw: -2.36, van: false, paint: 0x35577f, scale: 1 },
  { x: -952.3, z: 2270.2, yaw: -2.49, van: true, paint: 0xcfd1cc, scale: 1.05 },
  { x: -955.5, z: 2271.1, yaw: -2.46, van: false, paint: 0x4a5055, scale: 0.98 },
]

/** Uprights found in the laser scan, with their measured height. */
export const signs = [
  { x: -927.9, z: 2278.9, height: 3.78 },
  { x: -914.6, z: 2282.6, height: 3.55 },
]
export const lamp = { x: -925.0, z: 2297.8, height: 7.28 }
/** Transformer house, OSM node 10863053805. Roof plan from the TrueDOP, height from the laser scan. */
export const kiosk = { x: -963.1, z: 2312.6, width: 3, length: 4, height: 2.68 }

function inside(ring: Spot[], x: number, z: number) {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd
  }
  return odd
}
const rings = patches.map(({ outline, road }) => (road ? [...outline, ...road.chord] : outline))
export const covers = (x: number, z: number) => rings.some((ring) => inside(ring, x, z))

// Fine discs keep the masks on the pavement and spare the trees around it.
export const clearings = /* @__PURE__ */ (() => {
  const discs = [
    { x: kiosk.x, z: kiosk.z, radius: 2.2 },
    { x: lamp.x, z: lamp.z, radius: 0.5 },
    ...signs.map(({ x, z }) => ({ x, z, radius: 0.5 })),
  ]
  const step = 2.2
  for (let x = -994; x < -911; x += step)
    for (let z = 2255; z < 2337; z += step) if (covers(x, z)) discs.push({ x, z, radius: 1.6 })
  return discs
})()
