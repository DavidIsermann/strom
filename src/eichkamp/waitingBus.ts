import * as T from 'three'
import { bus, displays, finish, minibus } from './minibus'
import type { Ground } from './pavement'
import { pavementHeight, settle, suspension } from './tyreContact'
import type { Section, XYZ } from '../world/path'

const detail = 62,
  range = 190

// Sky and canopy in the panes and the clearcoat, as on the parked cars.
const reflection = `
  vec3 ray=normalize(vViewPosition);
  vec3 sky=reflect(-ray,normal)*mat3(viewMatrix);
  float angle=1.-clamp(dot(ray,normal),0.,1.);
  float fresnel=angle*angle;
  float line=sky.y+.046*sin(sky.x*8.+sky.z*13.);
  float canopy=.47+.12*sin(12.*sky.z+9.*sky.x)+.055*sin(28.*sky.z-17.*sky.x);
  float clearing=smoothstep(canopy-.06,canopy+.06,sky.y);
  vec3 mirrored=mix(vec3(.019,.028,.034),vec3(.21,.32,.41),smoothstep(.04,.40,line))*(.68+.32*clearing);
`

function lacquer(dusk: { value: number }) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  m.userData.roadLight = 'figure'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.busDusk = dusk
    shader.vertexShader =
      'attribute float finish; varying float busFinish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbusFinish=finish;',
      )
    shader.fragmentShader =
      'varying float busFinish; uniform float busDusk;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float busPart=floor(busFinish+.5);
        if(busPart==${finish.lamp}.) outgoingLight+=busDusk*diffuseColor.rgb*2.1;
        else if(busPart==${finish.cabin}.) outgoingLight+=busDusk*diffuseColor.rgb*vec3(.62,.57,.48);
        else if(busPart==${finish.tube}.) outgoingLight+=diffuseColor.rgb*(.12+1.35*busDusk);
        else if(busPart==${finish.paint}.||busPart==${finish.pane}.){
          ${reflection}
          float day=1.-.83*busDusk;
          if(busPart==${finish.paint}.) outgoingLight+=mirrored*(.04+.3*fresnel)*day;
          else outgoingLight=outgoingLight*.5+mirrored*(.2+.45*fresnel)*day+busDusk*vec3(.31,.27,.2);
        }
        #include <opaque_fragment>
      `,
      )
  }
  return m
}

function glazing(dusk: { value: number }) {
  const m = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.busDusk = dusk
    shader.vertexShader =
      'attribute float finish; varying float busFinish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbusFinish=finish;',
      )
    shader.fragmentShader =
      'varying float busFinish; uniform float busDusk;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if(floor(busFinish+.5)==${finish.shade}.) outgoingLight=vec3(.004,.006,.009);
        else {
          ${reflection}
          outgoingLight=outgoingLight*.4+mirrored*(.35+.75*fresnel)*(1.-.83*busDusk);
          diffuseColor.a=clamp(diffuseColor.a*(1.-.45*busDusk)+.42*fresnel*(1.-.6*busDusk),0.,.94);
        }
        #include <opaque_fragment>
      `,
      )
  }
  return m
}

/** The vehicle of line 349 during its layover. Two draws within 62 m, one
 * up to 190 m and none on the rest of the lap. */
export function waitingBus(root: T.Group, level: Ground, spot: Pick<Section, 'x' | 'z' | 'dx' | 'dz'>) {
  // The surveyed spot marks the middle of the vehicle, not of the wheelbase.
  const shift = -(bus.front + bus.rear) / 2
  const { dx, dz } = spot
  const at: Section = {
    x: spot.x + dx * shift,
    z: spot.z + dz * shift,
    y: 0,
    dx,
    dz,
    distance: 0,
  }
  const surface = pavementHeight(root, [{ at }], [])
  const { matrix, travel } = settle(at, level, surface, bus, suspension())
  const { body, glass, distantCount, shadowStart } = minibus()
  const v = new T.Vector3()

  // Soft contact patches follow the setts. They share the draw of the panes.
  const base = glass.positions.length / 3
  const shade: number[] = []
  function patch(r: number, f: number, w: number, l: number, strength: number) {
    const start = base + shade.length / 4
    for (const k of [0, 0.55, 1])
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8
        const round = (t: number) => Math.sign(t) * Math.sqrt(Math.abs(t))
        const u = r + k * w * round(Math.cos(a)),
          e = f + k * l * round(Math.sin(a))
        const x = at.x - dz * u + dx * e,
          z = at.z + dx * u + dz * e
        shade.push(x, surface(x, z, level) + 0.021, z, k === 1 ? 0 : strength)
        if (k === 0) continue
        const j = start + (k === 1 ? 32 : 16) + i,
          n = start + (k === 1 ? 32 : 16) + ((i + 1) % 16)
        glass.indices.push(j - 16, j, n, n, n - 16, j - 16)
      }
  }
  patch(0, -shift, 1.12, 3.75, 0.62)
  for (const s of [-1, 1])
    for (const f of [-bus.axle, bus.axle]) patch(s * 0.82, f, f < 0 ? 0.3 : 0.2, 0.3, 0.7)

  function geometry({ positions, colors, finishes, wheels, indices }: typeof body, channels: 3 | 4) {
    const points: number[] = [],
      tints: number[] = []
    for (let i = 0; i < wheels.length; i++) {
      v.fromArray(positions, i * 3)
      if (wheels[i]) v.y += travel.getComponent(wheels[i] - 1) - 0.004
      points.push(...v.applyMatrix4(matrix))
      for (let j = 0; j < channels; j++) tints.push(colors[i * 4 + j])
    }
    const kinds = [...finishes]
    if (channels === 4)
      for (let i = 0; i < shade.length; i += 4) {
        points.push(shade[i], shade[i + 1], shade[i + 2])
        tints.push(0, 0, 0, shade[i + 3])
        kinds.push(finish.shade)
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(tints, channels))
    g.setAttribute('finish', new T.Uint8BufferAttribute(kinds, 1))
    g.setIndex(indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }

  const dusk = { value: 0 }
  const solid = new T.Mesh(geometry(body, 3), lacquer(dusk))
  solid.name = 'Eichkamp · Linienbus'
  solid.castShadow = solid.receiveShadow = true
  const panes = new T.Mesh(geometry(glass, 4), glazing(dusk))
  panes.name = 'Eichkamp · Linienbus Verglasung'
  for (const mesh of [solid, panes]) {
    mesh.matrixAutoUpdate = false
    root.add(mesh)
  }
  const g = solid.geometry
  const select = () =>
    panes.visible
      ? g.setDrawRange(distantCount, shadowStart - distantCount)
      : g.setDrawRange(0, distantCount)
  solid.onBeforeShadow = () => g.setDrawRange(shadowStart, g.index!.count - shadowStart)
  solid.onAfterShadow = select

  type Corners = [XYZ, XYZ, XYZ, XYZ]
  return {
    displays: displays.map(({ label, corners }) => ({
      label,
      corners: corners.map(([r, h, f]) =>
        v.set(r, h, -f).applyMatrix4(matrix).clone(),
      ) as unknown as Corners,
    })),
    update(x: number, z: number) {
      const d = (x - spot.x) ** 2 + (z - spot.z) ** 2
      solid.visible = d < range ** 2
      panes.visible = d < detail ** 2
      select()
      return solid.visible
    },
    setDusk(active: boolean) {
      dusk.value = Number(active)
    },
  }
}
