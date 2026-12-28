import {
  CanvasTexture,
  DataTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { Builder } from '../kaiserswerth/fabric'
import { frontLens } from '../rider/bicycle'
import { wittlaer759, type Circuit } from '../world/course'
import { disposeGroup } from '../world/geometry'
import { offset, seeded } from '../world/path'
import type { Stage } from '../world/renderer'
import type { Ground } from '../deichweg/profile'

// Projected river station, not the cyclist's distance. Mounting is artistic.
// Relative horizontal offsets are positive to the right of the rider.
export const stations = [
  { km: 760, at: 23645, side: -4.95, tilt: -0.035 },
  { km: 759, at: wittlaer759, side: -2.63, tilt: 0.105 },
  { km: 758, at: 25553, side: -4.3, tilt: 0.09 },
  { km: 757, at: 26674, side: -6.9, tilt: 0.054 },
  { km: 756, at: 27755, side: -5.2, tilt: 0.081 },
] as const

// A set of original, monoline navigation numerals. No dependence on host fonts.
const strokes: Record<string, string> = {
  '7': 'M0 24V0H62V5L21 99',
  '5': 'M62 0H6L4 43Q16 31 33 31C55 31 61 46 61 64C61 87 49 97 31 97Q7 97 1 77',
  '6': 'M49 -1L8 49C-7 72 8 97 31 97C49 97 62 84 62 66C62 46 48 36 31 36Q19 36 11 44',
  '9': 'M13 98L54 48C69 25 54 0 31 0C13 0 0 13 0 31C0 51 14 61 31 61Q43 61 51 53',
  '8': 'M31 44C-6 44 -6 0 31 0C68 0 68 44 31 44C-11 44 -11 97 31 97C73 97 73 44 31 44Z',
  '0': 'M0 34Q0 0 31 0T62 34V63Q62 97 31 97T0 63Z',
}

const width = 864,
  height = 384,
  inset = 6

// The near end of the board is foreshortened very little in the 759 pan.
// Keep the full cap of the seven inside the frame without moving the enamel.
export function lettering(km: number) {
  const narrow = km === 759
  const scale = narrow ? 1.57 : 1.97
  const step = narrow ? 156 : 214
  return { scale, step, left: width / 2 - step - scale * 31 }
}

function paint() {
  if (typeof document === 'undefined') return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height * stations.length + 8
  const c = sheet.getContext('2d')!
  const random = seeded(759)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, width, sheet.height)
  for (const [i, { km }] of stations.entries()) {
    c.save()
    c.translate(0, i * height)
    c.fillStyle = '#222125'
    c.fillRect(0, 0, width, height)
    c.fillStyle = '#eeeae1'
    c.fillRect(53, 45, width - 106, height - 90)
    c.lineWidth = 16
    c.lineJoin = 'miter'
    c.strokeStyle = '#1f1f22'
    const { left, step, scale } = lettering(km)
    for (const [j, digit] of [...String(km)].entries()) {
      c.save()
      c.translate(left + step * j, 99)
      c.scale(scale, 1.92)
      c.stroke(new Path2D(strokes[digit]))
      c.restore()
    }
    const rain = c.createLinearGradient(0, 0, 0, height)
    rain.addColorStop(0, 'rgba(63,57,38,.22)')
    rain.addColorStop(0.21, 'rgba(93,92,68,.018)')
    rain.addColorStop(0.71, 'rgba(108,96,79,.04)')
    rain.addColorStop(1, 'rgba(59,63,36,.34)')
    c.fillStyle = rain
    c.fillRect(0, 0, width, height)
    // Seams, galvanised washers and rain streaks on the enamel.
    for (const x of [36, width / 3, (width * 2) / 3, width - 36]) {
      c.fillStyle = '#352d2325'
      c.fillRect(x, 10, 1.3, height - 20)
      for (const y of [26, height - 26]) {
        c.fillStyle = '#0e1014'
        c.fillRect(x - 3, y - 2, 7, 6)
        c.fillStyle = '#9f998d'
        c.fillRect(x - 2, y - 2, 4, 3)
      }
    }
    for (let j = 0; j < 800; j++) {
      const x = random() * width
      c.fillStyle = j % 2 ? '#7366570c' : '#d3d9b40a'
      const y = random() * height
      c.fillRect(x, y, 0.6 + random() * 3, Math.min(height - y, random() * 48))
    }
    c.restore()
  }
  const map = new CanvasTexture(sheet)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}

/** One draw per visible station. Only the first face uses the enamel area of the atlas. */
export function createRiverSigns(course: Circuit, ground: Ground) {
  const root = new Group()
  root.name = 'Rhein · Kilometer 760 bis 756'
  const material = new MeshStandardMaterial({
    side: DoubleSide,
    map: paint(),
    roughness: 0.8,
    flatShading: true,
    vertexColors: true,
  })
  const dusk = { value: false }
  const lens = { value: new Vector3() }
  const tangent = { value: new Vector3() }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { dusk, lens, tangent })
    shader.fragmentShader =
      /* glsl */ `
      uniform bool dusk;
      uniform vec3 lens, tangent;
      ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        // The unprinted swatch at the bottom of the atlas covers the frame and back.
        if (dusk && vMapUv.y > .005 && gl_FrontFacing) {
          vec3 travel = cameraPosition - vViewPosition * mat3(viewMatrix) - lens;
          float ahead = dot(travel.xz, tangent.xz);
          if (ahead > 0. && ahead < 17.) {
            // Only the weak upper skirt of the low beam reaches the enamel.
            vec2 radial = vec2(dot(travel.xz, vec2(-tangent.z,tangent.x)),
              travel.y + ahead * (.065 - tangent.y)) / (vec2(.35,.25) + ahead * vec2(.37,.15));
            float beam = (1. - smoothstep(.08,1.35,dot(radial,radial))) *
              (1. - smoothstep(8.,17.,ahead));
            vec3 incident = transformDirection(-travel, viewMatrix);
            float back = smoothstep(.89,.998,dot(incident,normalize(vViewPosition)));
            float face = smoothstep(.025,.36,dot(incident,normal));
            outgoingLight += diffuseColor.rgb * vec3(.32,.36,.4) * beam * face * back;
          }
        }
        #include <opaque_fragment>`,
      )
  }
  const meshes = stations.map(({ at, side, km, tilt }, i) => {
    const p = course.at(at, 6)
    const { x, z } = offset(p, side)
    const y = ground(x, z)
    const angle = Math.atan2(p.dz, p.dx) + tilt
    const base = km === 759 ? 0.17 : 0.78
    const b = new Builder()
    b.at(x, y, z, angle, () => {
      b.panel(0, base, 0, 4.5, 2, 0xffffff)
      // The folded rim faces inland. Leave the entire front open to avoid z-fighting.
      b.panel(0, base, -0.058, 4.5, 2, 0x434844)
      for (const t of [-1, 1]) {
        b.box(t * 2.236, base, -0.032, 0.028, 2, 0.057, 0x2d3030)
        b.box(0, base + (t > 0 ? 1.98 : 0), -0.032, 4.5, 0.02, 0.057, 0x414140)
        b.box(0, base + 1 + t * 0.734, -0.1, 4.37, 0.078, 0.09, 0x777e7a)
        const leg = t * 1.52
        b.box(leg, -0.62, -0.166, 0.102, 2.52 + base, 0.114, 0x666b69)
        for (const f of [0.258, 1.75]) b.box(leg, base + f, -0.175, 0.15, 0.07, 0.155, 0x94958e)
        b.box(leg, -0.49, -0.166, 0.3, 0.58, 0.32, 0x868272)
      }
      if (km === 759) {
        b.box(0, -0.55, -0.26, 4.62, 0.76, 0.362, 0x938a77)
        b.box(0, 0.15, -0.237, 4.68, 0.083, 0.46, 0xaea596)
        b.box(0, 0.22, -0.244, 4.55, 1.92, 0.22, 0x746e5f)
        for (let j = 0; j < 13; j++) {
          b.box(-2.16 + j * 0.359, -0.03, -0.065, 0.351, 0.154, 0.092, j % 2 ? 0x777864 : 0x84806d)
        }
      }
    })
    const { geometry } = b.build()
    const uv = geometry.getAttribute('uv')
    const h = height * stations.length + 8
    for (let v = 0; v < uv.count; v++) {
      if (v < 4)
        uv.setXY(
          v,
          (v === 1 || v === 2 ? width - inset : inset) / width,
          1 - (i * height + (v < 2 ? height - inset : inset)) / h,
        )
      else uv.setXY(v, 0.5, 4 / h)
    }
    const mesh = new Mesh(geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Rheinkilometer ' + km
    root.add(mesh)
    return { mesh, p }
  })
  function update(x: number, z: number, _timeSeconds: number) {
    root.visible = false
    tangent.value.set(0, 0, 0)
    for (const { mesh, p } of meshes) {
      const c = mesh.geometry.boundingSphere!.center
      const d2 = (c.x - x) ** 2 + (c.z - z) ** 2
      mesh.visible = d2 < 240 ** 2
      if (mesh.visible) root.visible = true
      if (!dusk.value || d2 > 24 ** 2) continue
      // Short local projection avoids searching the entire circuit each frame.
      const s = p.distance + (x - p.x) * p.dx + (z - p.z) * p.dz
      const bike = course.at(s, 3.8)
      tangent.value.set(bike.dx, course.grade(s) / 100, bike.dz)
      lens.value.set(x, bike.y + frontLens.y, z).addScaledVector(tangent.value, -frontLens.z)
    }
  }
  update(course.points[0].x, course.points[0].z, 0)
  return {
    root,
    update,
    setDusk(enabled: boolean) {
      dusk.value = enabled
    },
    dispose: () => {
      disposeGroup(root)
      meshes.length = 0
    },
  } satisfies Stage
}
