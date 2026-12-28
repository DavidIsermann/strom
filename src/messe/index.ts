import { Group, Mesh } from 'three'
import { approach } from './approach'
import { arena } from './arena'
import { inn, waterworks } from './bank'
import { rhineHalls, south } from './exhibition'
import { pennant } from './details'
import { azimuth, Batch, type Plan } from './geometry'
import { cladding } from './material'
import { signals } from './signals'

type Point = { x: number; y: number; z: number }
type Options = { route: Point[] }
type Ground = (x: number, z: number) => number

const yaw = 0.68425
const cx = -2568.35,
  cz = -3518.75

// Use building centres for the LoD2 filter. Avoid a single broad exclusion
// that would remove neighbouring buildings and the residential area.
export const exclusions: { x: number; z: number; radius: number }[] = [
  { x: cx, z: cz, radius: 145 },
  { x: -2486, z: -3417, radius: 55 },
  { x: -2458, z: -3379, radius: 51 },
  { x: -2353, z: -3462, radius: 60 },
  { x: -2362, z: -3233, radius: 72 },
  { x: -2472, z: -3143, radius: 69 },
  { x: -2355, z: -3052, radius: 28 },
  { x: -2170, z: -3060, radius: 53 },
  { x: -2091, z: -2973, radius: 56 },
  { x: -2020, z: -2922, radius: 72 },
  { x: -1998, z: -3063, radius: 44 },
  { x: -1918, z: -2948, radius: 64 },
  { x: -3020, z: -3354, radius: 29 },
  { x: -1882, z: -2743, radius: 35 },
]

// Only for createNorthTrees. This window in the riverside canopy frames the
// stadium on the return leg. Keep it separate from the building exclusions.
export const arenaView: { x: number; z: number; radius: number }[] = [
  { x: -3451, z: -3509, radius: 25 },
  { x: -3407, z: -3487, radius: 32 },
  { x: -3356, z: -3463, radius: 37 },
  { x: -3305, z: -3451, radius: 40 },
  { x: -3255, z: -3440, radius: 40 },
  { x: -3190, z: -3443, radius: 46 },
  { x: -3120, z: -3444, radius: 44 },
  { x: -3051, z: -3448, radius: 47 },
  { x: -2985, z: -3450, radius: 39 },
]

export const fanSpots: { x: number; z: number; heading: number }[] = [
  { x: -2546.5, z: -3086.2, heading: 2.42 },
  { x: -2564.5, z: -3094.8, heading: 2.88 },
  { x: -2583, z: -3102.4, heading: 2.75 },
  { x: -2659.5, z: -3137, heading: 2.54 },
  { x: -2758, z: -3181, heading: 2.98 },
  { x: -2590, z: -3180, heading: 2.41 },
  { x: -2540, z: -3235, heading: 0.94 },
]

const flagsX = -2630,
  flagsZ = -3140
function supporters(b: Batch, route: Point[], ground: Ground) {
  for (const [i, { x, z }] of fanSpots.entries()) {
    // Keep the near pennant clear of the corner lettering during the pan.
    const u = x + (i === 3 ? 2.1 : 4.5),
      v = z - (i === 3 ? 2.2 : 1.6)
    if (route.some((p) => (u - p.x) ** 2 + (v - p.z) ** 2 < 5 ** 2)) continue
    pennant(b, u - flagsX, v - flagsZ, ground(u, v), i < 5 ? 3.8 : 6.5, i < 5 ? 1.18 : 1.85, i % 2 === 0)
  }
}

export function createFairgrounds(options: Options, ground: Ground) {
  const root = new Group()
  root.name = 'Stockum · Arena und Messe'
  const { material, phase, dusk } = cladding()
  const lamps: Point[] = []
  const sites: { mesh: Mesh; counts: number[]; x: number; z: number; ranges: number[] }[] = []
  function add(
    name: string,
    x: number,
    z: number,
    y: number,
    ranges: [number, number, number],
    build: (b: Batch) => void,
    placement: { yaw?: number; poles?: Plan[] } = {},
  ) {
    const b = new Batch()
    build(b)
    const ox = placement.yaw == null ? cx : x
    const oz = placement.yaw == null ? cz : z
    const angle = placement.yaw ?? yaw
    // Convert world-space fittings to the site's frame. The shared renderer
    // draws the lenses and casts their light onto the path.
    if (placement.poles) {
      const local = azimuth(-angle)
      b.level = 1
      for (const [px, pz] of placement.poles) {
        const base = ground(px, pz)
        const [u, h, v] = local(px - ox, base - y, pz - oz)
        b.beam([u, h - 0.42, v], [u, h + 5.2, v], 0.125, 0x687078)
        b.box(u, v, 0.54, 0.54, h + 5.23, h + 5.34, 0x394550)
        b.box(u, v, 0.38, 0.38, h + 5.07, h + 5.23, 0xdcdad0)
        lamps.push({ x: px, y: base + 5.14, z: pz })
      }
    }
    const { geometry, counts } = b.build()
    const mesh = new Mesh(geometry, material)
    mesh.position.set(ox, y, oz)
    mesh.rotation.y = angle
    mesh.name = name
    mesh.receiveShadow = true
    mesh.castShadow = build === inn || build === waterworks
    mesh.updateMatrix()
    mesh.matrixAutoUpdate = false
    root.add(mesh)
    sites.push({ mesh, counts, x, z, ranges: ranges.map((distance) => distance * distance) })
    return mesh
  }
  // Sample the perimeter. The centre of the pitch sits above the surrounding plaza.
  const pad =
    (ground(-2663, -3442) + ground(-2472, -3597) + ground(-2652, -3621) + ground(-2486, -3418)) / 4
  const stadium = add('Arena Düsseldorf', cx, cz, pad, [735, 1460, 3390], arena)
  add('Messe · Rheinhalle und Halle 3', -2320, -3180, ground(-2362, -3233), [515, 960, 2300], rhineHalls)
  add('Messe Süd · CCD und Halle 1', -2019, -2922, ground(-1998, -3063), [396, 792, 1880], south, {
    poles: [
      [-1857.6, -2770.6],
      [-1879.9, -2786],
      [-1903.7, -2797.5],
      [-1927.4, -2808.2],
      [-1951.1, -2818.9],
      [-1974.7, -2829.7],
    ],
  })
  add('Wasserwerk Am Staad', -3020, -3354, ground(-3020, -3354), [189, 420, 1210], waterworks, {
    yaw: 0,
  })
  add('Schnellenburg', -1871.6, -2742.6, ground(-1864, -2746), [151, 440, 1130], inn, { yaw: 2.133 })
  add(
    'Am Staad · Fahnen',
    flagsX,
    flagsZ,
    0,
    [210, 350, 650],
    (b) => supporters(b, options.route, ground),
    {
      yaw: 0,
      poles: [
        [-2524.3, -3078],
        [-2554.6, -3092],
        [-2572.5, -3099.9],
        [-2601.1, -3111.9],
        [-2621.2, -3120.9],
        [-2652.4, -3134.9],
        [-2671.8, -3143.6],
        [-2703.3, -3157.7],
        [-2728.9, -3169.2],
      ],
    },
  )

  const flight = approach(ground)
  const lights = signals(stadium, flight.jet, ground)
  root.add(flight.jet, flight.shadow, lights.points)

  let lastX = 0,
    lastZ = 0,
    lastTime = 0
  function update(x: number, z: number, timeSeconds: number) {
    if (!sites.length) return
    lastX = x
    lastZ = z
    lastTime = timeSeconds
    phase.value = timeSeconds * 3.1
    flight.update(x, z, timeSeconds, dusk.value)
    if (dusk.value) lights.update(x, z, timeSeconds)
    let visible = flight.jet.visible || lights.points.visible
    for (const { mesh, counts, x: sx, z: sz, ranges } of sites) {
      const d = (x - sx) ** 2 + (z - sz) ** 2
      mesh.visible = d < ranges[2]
      if (!mesh.visible) continue
      visible = true
      mesh.geometry.setDrawRange(0, counts[d < ranges[0] ? 2 : d < ranges[1] ? 1 : 0])
    }
    root.visible = visible
  }

  function dispose() {
    if (!sites.length) return
    root.removeFromParent()
    for (const { mesh } of sites) mesh.geometry.dispose()
    sites.length = 0
    material.dispose()
    flight.dispose()
    lights.dispose()
    root.clear()
  }
  const start = options.route[0]
  update(start?.x ?? 0, start?.z ?? 0, 0)
  function setDusk(enabled: boolean) {
    if (dusk.value === enabled) return
    dusk.value = enabled
    if (!enabled) lights.points.visible = false
    update(lastX, lastZ, lastTime)
  }
  return { root, lamps, update, setDusk, dispose }
}
