import { DoubleSide, Group, Mesh, MeshLambertMaterial } from 'three'
import type { Circuit } from '../world/course'
import type { XYZ } from '../world/path'
import type { Stage } from '../world/renderer'
import { mapUV, paint } from './atlas'
import { allotmentGate, gardens, lowerGardens, rearPlots } from './gardens'
import { grove } from './grove'
import { Place } from './place'
import { mainGate, rack, sideGate, stairs } from './pool'
import { bench, guide, harbour, steamer, stone, thicket, weir } from './riverside'
import { lawn } from './terrace'

/** Nearest stations on the smoothed north alignment, metres from Burgplatz.
 * Survey geometry © OpenStreetMap contributors, ODbL 1.0. See README. */
export function createLoerickerBogen(course: Circuit, ground: (x: number, z: number) => number): Stage {
  const root = new Group()
  root.name = 'Löricker Bogen'
  if (course.id !== 'north')
    return {
      root,
      update() {},
      dispose() {
        root.removeFromParent()
      },
    }
  const pendants: XYZ[] = []
  const map = paint()
  const material = new MeshLambertMaterial({
    side: DoubleSide,
    vertexColors: true,
    map,
    alphaTest: 0.42,
  })
  material.userData.roadLight = true
  // Bias leaf normals skyward on both sides, retaining the shared sun and twilight.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      #ifdef USE_MAP
        vec2 cell = floor(vMapUv * vec2(4., 5.));
        float kind = (4. - cell.y) * 4. + cell.x;
        if(kind == 1. || kind == 2. || kind == 4. || kind == 7.) {
          normal = normalize(mix(normal, viewMatrix[1].xyz, .65));
          diffuseColor.rgb *= .78 + .62 * fract(vMapUv.y * 5.);
        }
        // Crowns keep one rounded normal on both sides of every card.
        if(kind >= 16.) normal = normalize(vNormal);
        // Interleaved gradient noise. Only the grove is still drawn out here.
        float veil = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if(veil < smoothstep(196., 240., length(vViewPosition))) discard;
      #endif
    `,
    )
  }
  const cells: { mesh: Mesh; counts: number[]; reach: number; shade: number }[] = []
  function add(name: string, build: (g: Place) => void, reach = 185, shade = 0) {
    const g = new Place(course, ground, pendants)
    build(g)
    const { geometry, counts } = g.build()
    if (!counts[2]) {
      geometry.dispose()
      return
    }
    mapUV(geometry)
    const mesh = new Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.receiveShadow = true
    mesh.name = name
    cells.push({ mesh, counts, reach, shade })
    root.add(mesh)
  }
  add('Gärten am Pappelwäldchen', gardens)
  add('Gartentor', allotmentGate)
  add('Rheinradweg an der Nordbrücke', (g) => guide(g, 5875.6, -4.05))
  add('Erlebnisweg Rheinschiene', steamer)
  add('Myriadenstein', stone)
  // Outer boundary of the swimming grounds. Explicit corners keep the junction
  // open where the original asphalt gives way to the simulated river trail.
  add('Strandbad · Rheinseite', (g) => {
    const f = g.frame(6795.8, -3.96),
      q = g.frame(6834.4, -4.7)
    g.fence(g.frame(6795.6, -10.5), f, 1.81)
    g.fence(f, q, 1.81)
    g.fence(q, g.frame(6874.6, -4.4), 1.81)
    thicket(g, 6805, 6828, -6.8, 1.75)
  })
  add('Strandbad · Wiese', (g) => {
    const corner = g.frame(6942.4, -8.32)
    g.fence(g.frame(6874.6, -4.4), corner, 1.81)
    g.fence(corner, g.frame(6972.7, -4.3), 1.81)
    thicket(g, 6921, 6939, -10.6, 2.1)
  })
  add('Strandbad · Altarm', (g) => {
    const a = g.frame(6972.7, -4.3),
      b = g.frame(7035.3, -7.88),
      c = g.frame(7107.9, -4.06)
    g.fence(a, b, 1.81)
    g.fence(b, c, 1.81)
    g.fence(c, g.frame(7107.3, -19), 1.81)
    thicket(g, 7001, 7011, -9.2, 2.25)
    thicket(g, 7018, 7054, -10.8, 2.52)
    thicket(g, 7085, 7107, -7.1, 2.21)
  })
  add('Altarm · Uferpfad', (g) => {
    thicket(g, 7294, 7313, -7.3, 1.89)
    thicket(g, 7335, 7382, -5.95, 2.25)
    thicket(g, 7341, 7366, -9.45, 2.1, true)
  })
  add('Altarm · Strandzugang', (g) => {
    thicket(g, 7414, 7468, -6.36, 2.42)
    thicket(g, 7485, 7507, -7.86, 1.94, true)
    thicket(g, 7514, 7537, -5.85, 1.35)
  })
  add('Altarm · Durchlass', (g) => {
    thicket(g, 7642, 7661, -5.97, 2.19)
    thicket(g, 7696, 7720, -7.18, 2.02, true)
    thicket(g, 7744, 7767, -6.32, 2.19)
    weir(g)
  })
  add('Sporthafen', harbour)
  add('Sonnendeck', lawn)
  add('Badwiese', (g) => {
    g.fence(g.frame(8252, -14), g.frame(8252, -4.2), 1.68)
    g.fence(g.frame(8252, -4.2), g.frame(8365.5, -4.32), 1.68)
    g.fence(g.frame(8365.5, -4.32), g.frame(8396.8, -5.1), 1.68)
  })
  add('Strandbad · Haupteingang', (g) => {
    mainGate(g)
    rack(g, 8491, 11.38, -0.24, [-4, 1, 3])
    rack(g, 8509.2, 7.27, -0.24, [-3, 0])
    bench(g, 8562, -3.85)
  })
  add('Strandbad · Deichzugang', (g) => {
    bench(g, 8640, -3.94)
    bench(g, 8665, -3.88)
    bench(g, 8671, -3.9)
    stairs(g, 8669.5, 15, 22.8, 19, 3.54)
    stairs(g, 8685.9, -9.5, -19.1, 20, 7.8)
    sideGate(g)
    rack(g, 8696.7, 7.32, 0.022, [-4, -2, 2])
    rack(g, 8707, 7.65, 0.022, [0, 3])
    rack(g, 8727, 8.15, 0.022, [-4, -1])
    guide(g, 8735.6, 5.51)
  })
  add('Deichfuß · Gärten', lowerGardens)
  add('Niederkasseler Deich · Treppe', (g) => stairs(g, 9179.1, 15, 19.5, 8, 3.48))
  add('Niederkasseler Deich · Grundstücksgrenzen', rearPlots)
  // Tall enough to show from afar, so it dissolves before leaving the scene.
  add('Niederkasseler Deich · Blaue Zeder', grove, 245, 40)

  function update(x: number, z: number) {
    root.visible = false
    for (const { mesh, counts, reach, shade } of cells) {
      const { min, max } = mesh.geometry.boundingBox!
      const d2 = Math.max(0, min.x - x, x - max.x) ** 2 + Math.max(0, min.z - z, z - max.z) ** 2
      mesh.visible = d2 < reach ** 2
      if (!mesh.visible) continue
      mesh.castShadow = d2 < shade ** 2
      root.visible = true
      mesh.geometry.setDrawRange(0, counts[d2 < 52 ** 2 ? 2 : d2 < 105 ** 2 ? 1 : 0])
    }
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    for (const { mesh } of cells) mesh.geometry.dispose()
    cells.length = 0
    material.dispose()
    map?.dispose()
    root.removeFromParent()
    root.clear()
  }
  update(course.points[0].x, course.points[0].z)
  return { root, pendants, update, dispose }
}
