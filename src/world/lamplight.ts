import * as T from 'three'
import { frontLens, rearLens } from '../rider/bicycle'
import { clamp, type Section, type XYZ } from './path'

type LampStage = {
  root: T.Object3D
  lamps?: readonly XYZ[]
  pendants?: readonly XYZ[]
  lampPositions?: readonly XYZ[]
}
/** Kinds of light source. The number is stored with each lamp on the GPU. */
export const kinds = { street: 0, high: 1, pendant: 2 } as const
/** Squared falloff per kind. A pool ends exactly at 1/sqrt(falloff) metres. */
export const falloff = [0.009, 0.0032, 0.009] as const
/** Camera distance over which a lens and its pool fade out together. */
export const haze = { lamp: [66, 237], pendant: [42, 122] } as const
/** Edge of a square grid cell in metres. */
export const cell = 16
/** A grid entry is `first * stride + count`, exact in a 32-bit float. */
export const stride = 64
/** Overlapping pools add up unchanged to this level, then ease towards one
 * unit more. Only dense portals and platforms reach it. */
export const knee = 2
export const shoulder = (sum: number) => {
  const over = Math.max(0, sum - knee)
  return sum - (over * over) / (1 + over)
}
/** Radius of a luminous globe in metres. A surface sees the whole lens from
 * this far in front of its plane, and nothing of it from as far behind. */
export const globe = 0.3
const row = 256
const glsl = (n: number) => (Number.isInteger(n) ? n + '.' : String(n))
const relief = '#include <normal_fragment_maps>'
const fades = ([from, to]: readonly [number, number], d: string) =>
  `(1.-smoothstep(${glsl(from)},${glsl(to)},${d}))`

// The buffer is fixed while riding. Its last two points follow the actual
// handlebar and seat post, including the lean of the frame on a bend.
function bulbs(lamps: readonly XYZ[], standard: number) {
  const points = new Float32Array(3 * (lamps.length + 2))
  const kind = new Float32Array(lamps.length + 2)
  lamps.forEach(({ x, y, z }, i) => points.set([x, y, z], i * 3))
  kind.fill(3, standard, lamps.length)
  kind[lamps.length] = 1
  kind[lamps.length + 1] = 2
  const p = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', p)
  geometry.setAttribute('kind', new T.BufferAttribute(kind, 1))
  const height = { value: 1 }
  const look = { value: new T.Vector2() }
  const material = new T.ShaderMaterial({
    uniforms: { height, look, opacity: { value: 1 } },
    vertexShader: `
      attribute float kind;
      uniform float height;
      uniform float opacity;
      uniform vec2 look;
      varying vec3 tint;
      varying float width;
      void main() {
        vec4 v = viewMatrix*vec4(position,1.);
        float d = max(.01,-v.z);
        vec2 delta=cameraPosition.xz-position.xz;
        float direction=dot(look,delta)/max(.01,length(delta));
        bool tail=kind==1.;
        float size = kind==0.?2.8:(kind==3.?1.08:(tail?.34:.52));
        float diameter=height*.5*projectionMatrix[1][1]*size/d;
        gl_PointSize=clamp(diameter,4.,168.);
        width=kind==0.?.17:.14;
        width=max(width,1.9/gl_PointSize);
        tint = vec3(2.35,1.18,.39)*${fades(haze.lamp, 'd')};
        if(tail)tint=vec3(3.9,.027,.009)*smoothstep(-.075,.44,-direction);
        else if(kind==2.)tint=vec3(1.92,2.4,2.88)*smoothstep(-.16,.65,direction);
        else if(kind==3.)tint=vec3(2.94,1.08,.22)*${fades(haze.pendant, 'd')};
        tint *= opacity;
        // Keep the lens above its housing without shining through other objects.
        v.xyz*=max(.02,1.-(kind==0.?.302:.024)/d);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float width;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float lens=1.-smoothstep(width*.64,width,r);
        float halo=pow(max(1.-r,0.),3.);
        gl_FragColor=vec4(tint*(.81*lens+.32*halo),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new T.Points(geometry, material)
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.name = 'Rhein · Laternen und Radlicht'
  const lens = new T.Vector3()
  function update(bike: T.Group, section: Section, h: number) {
    height.value = h
    look.value.set(section.dx, section.dz)
    geometry.setDrawRange(0, lamps.length + (bike.visible ? 2 : 0))
    if (!bike.visible) return
    bike.updateMatrixWorld()
    lens
      .copy(rearLens)
      .applyMatrix4(bike.matrixWorld)
      .toArray(points, lamps.length * 3)
    lens
      .copy(frontLens)
      .applyMatrix4(bike.matrixWorld)
      .toArray(points, lamps.length * 3 + 3)
    p.clearUpdateRanges()
    p.addUpdateRange(lamps.length * 3, 6)
    p.needsUpdate = true
  }
  return {
    mesh,
    update,
    dispose() {
      mesh.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}

export const shader = /*glsl*/ `
  uniform highp sampler2D lampCells;
  uniform highp sampler2D lampList;
  uniform vec4 lampGrid;
  uniform vec4 lampFront;
  uniform vec3 lampTangent;
  uniform vec3 lampRider;
  uniform vec3 lampDirection;
  vec3 lightOnKit(vec3 n) {
    vec3 fill = vec3(.072,.088,.128);
    float incidence = max(0.,dot(lampDirection,n));
    return fill*(.86+.14*n.y)+(lampRider-fill)*(.23+.91*incidence);
  }
  // n carries the relief of the normal map, facing only the shape of the wall
  // or ground. Relief must not let a stone catch light from behind its wall.
  vec3 lightOnPath(vec3 point, vec3 n, vec3 facing) {
    vec3 travel=point-lampFront.xyz;
    vec2 side=vec2(-lampTangent.z,lampTangent.x);
    float forward=dot(travel.xz,lampTangent.xz);
    float across=dot(travel.xz,side);
    float drop=forward*lampTangent.y-travel.y;
    vec2 scatter=vec2(across,drop-forward*.135)/max(vec2(.02),vec2(.31,.14)+forward*vec2(.245,.094));
    float pool = 1.-smoothstep(.06,1.1,dot(scatter,scatter));
    pool *= smoothstep(.5,2.,forward)*(1.-smoothstep(5.,16.,forward));
    #ifdef STROM_LIT_FIGURE
      pool *= .13+.9*max(0.,dot(n,-travel)*inversesqrt(max(.05,dot(travel,travel))));
    #endif
    float warm=0.;
    // Every pool belongs to its place on the ground, never to the rider. Both
    // fades depend only on the distance to the eye, like those of the lenses.
    float range=distance(point,cameraPosition);
    ivec2 at=ivec2(floor((point.xz-lampGrid.xy)*${glsl(1 / cell)}));
    if(range<${glsl(haze.lamp[1])} && all(greaterThanEqual(at,ivec2(0))) && all(lessThan(at,ivec2(lampGrid.zw)))) {
      int entry=int(texelFetch(lampCells,at,0).r+.5);
      int first=entry/${stride};
      int last=first+entry%${stride};
      float lampFade=${fades(haze.lamp, 'range')};
      float pendantFade=${fades(haze.pendant, 'range')};
      for(int i=first;i<last;i++) {
        vec4 lamp=texelFetch(lampList,ivec2(i%${row},i/${row}),0);
        vec3 v=lamp.xyz-point;
        float bridge=lamp.w==${glsl(kinds.high)}?1.:0.;
        float radial=max(0.,1.-mix(${glsl(falloff[0])},${glsl(falloff[1])},bridge)*dot(v.xz,v.xz));
        float height=1.-smoothstep(5.3+4.9*bridge,9.+4.*bridge,v.y);
        float weight=radial*radial*smoothstep(0.,2.8,v.y)*height;
        weight*=lamp.w==${glsl(kinds.pendant)}?pendantFade:lampFade;
        #ifdef STROM_LIT_FIGURE
          // A lamp above the pavement catches upturned folds and shoulders.
          // Keep a little diffuse bounce on the opposite side.
          weight*=.14+.9*max(0.,dot(n,v)*inversesqrt(max(.05,dot(v,v))));
        #else
          // Share of the globe above the plane of this surface. Paving below a
          // lamp sees all of it, the far side of the wall it stands on nothing.
          weight*=smoothstep(${glsl(-globe)},${glsl(globe)},dot(facing,v));
        #endif
        warm+=weight;
      }
    }
    float over=max(0.,warm-${glsl(knee)});
    warm-=over*over/(1.+over);
    return pool*vec3(.632,.711,.796) + warm*vec3(1.06,.59,.274);
  }
`

/** All pools of a course in a fixed grid. Each cell lists every lamp whose
 * light reaches into it, so a surface keeps its light wherever the rider is
 * and a pixel only visits the few lamps around it. */
export function lightField(
  street: readonly XYZ[],
  pendants: readonly XYZ[] = [],
  high: readonly XYZ[] = [],
) {
  const lamps = [
    ...street.map((p) => ({ ...p, kind: kinds.street })),
    ...pendants.map((p) => ({ ...p, kind: kinds.pendant })),
    ...high.map((p) => ({ ...p, kind: kinds.high })),
  ].map(({ x, y, z, kind }) => ({ x, y, z, kind, reach: 1 / Math.sqrt(falloff[kind]) }))
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const { x, z, reach } of lamps) {
    left = Math.min(left, x - reach)
    right = Math.max(right, x + reach)
    top = Math.min(top, z - reach)
    bottom = Math.max(bottom, z + reach)
  }
  // Whole metres keep the origin exact in the shader. One spare cell at the
  // border also absorbs its rounding.
  const x0 = lamps.length ? Math.floor(left) - cell : 0
  const z0 = lamps.length ? Math.floor(top) - cell : 0
  const width = lamps.length ? Math.ceil((right - x0) / cell) + 1 : 1
  const height = lamps.length ? Math.ceil((bottom - z0) / cell) + 1 : 1
  const members = new Map<number, number[]>()
  lamps.forEach(({ x, z, reach }, index) => {
    // A centimetre of margin for the 32-bit positions on the GPU.
    const r = reach + 0.01
    for (let j = Math.floor((z - r - z0) / cell); j <= Math.floor((z + r - z0) / cell); j++)
      for (let i = Math.floor((x - r - x0) / cell); i <= Math.floor((x + r - x0) / cell); i++) {
        const dx = Math.max(x0 + i * cell - x, 0, x - x0 - (i + 1) * cell)
        const dz = Math.max(z0 + j * cell - z, 0, z - z0 - (j + 1) * cell)
        if (dx * dx + dz * dz > r * r) continue
        const key = j * width + i
        const list = members.get(key)
        if (list) list.push(index)
        else members.set(key, [index])
      }
  })
  const cells = new Float32Array(width * height)
  const entries: number[] = []
  for (const [key, list] of members) {
    if (list.length >= stride) throw new Error('Zu viele Lampen in einer Rasterzelle')
    cells[key] = (entries.length / 4) * stride + list.length
    for (const index of list) {
      const { x, y, z, kind } = lamps[index]
      entries.push(x, y, z, kind)
    }
  }
  const list = new Float32Array(4 * row * Math.max(1, Math.ceil(entries.length / 4 / row)))
  list.set(entries)
  // Read with texelFetch. The default nearest filter needs no extension.
  const cellMap = new T.DataTexture(cells, width, height, T.RedFormat, T.FloatType)
  const listMap = new T.DataTexture(list, row, list.length / 4 / row, T.RGBAFormat, T.FloatType)
  cellMap.needsUpdate = listMap.needsUpdate = true
  return {
    cells: cellMap,
    list: listMap,
    grid: new T.Vector4(x0, z0, width, height),
    /** Grid entry at a place: `first * stride + count`, zero without lamps. */
    entry(x: number, z: number) {
      const i = Math.floor((x - x0) / cell),
        j = Math.floor((z - z0) / cell)
      return i < 0 || j < 0 || i >= width || j >= height ? 0 : cells[j * width + i]
    },
    dispose() {
      cellMap.dispose()
      listMap.dispose()
    },
  }
}

/** Standard materials keep their existing maps, normals, grading and fog.
 * The beam follows actual 3D surfaces instead of an overlaid transparent cone. */
export function lamplight(stages: readonly LampStage[], bike: T.Group) {
  const lamps = stages.flatMap((stage) => stage.lamps ?? [])
  const pendants = stages.flatMap((stage) => stage.pendants ?? [])
  const lit = bulbs([...lamps, ...pendants], lamps.length)
  // The counter lamps are close together. One pool stands for five pendant
  // shades, otherwise their overlapping light would burn out the terrace.
  const field = lightField(
    lamps,
    pendants.filter((_, i) => i % 5 === 0),
    stages.flatMap((stage) => stage.lampPositions ?? []),
  )
  const sources = field.list.image.data as Float32Array
  const lampFront = { value: new T.Vector4(0, 0, 0, 0) }
  const lampTangent = { value: new T.Vector3() }
  const lampCells = { value: field.cells }
  const lampList = { value: field.list }
  const lampGrid = { value: field.grid }
  const kitLight = () => ({
    lampRider: { value: new T.Vector3() },
    lampDirection: { value: new T.Vector3() },
  })
  const own = kitLight()
  const attached = new WeakSet<T.Material>()
  function attach(root: T.Object3D, rider?: ReturnType<typeof kitLight>) {
    root.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (!rider && !material.userData.roadLight) continue
        if (!material.isMeshStandardMaterial && !material.isMeshLambertMaterial) continue
        const base = material as T.Material
        if (attached.has(base)) continue
        attached.add(base)
        const key = base.customProgramCacheKey()
        const previous = base.onBeforeCompile
        const figure = base.userData.roadLight === 'figure'
        base.customProgramCacheKey = () =>
          key + (rider ? '-kit-glow2' : figure ? '-figure-glow3' : '-ground-glow3')
        base.onBeforeCompile = function (program, renderer) {
          // Keep the normal before its relief. Hooks below may replace the
          // chunk itself, and foliage may already have turned its cards.
          if (!rider)
            program.fragmentShader = program.fragmentShader.replace(
              relief,
              'vec3 lampFacing = normal;\n' + relief,
            )
          previous.call(this, program, renderer)
          Object.assign(program.uniforms, {
            lampFront,
            lampTangent,
            lampCells,
            lampList,
            lampGrid,
            ...(rider ?? own),
          })
          const irradiance = rider
            ? 'lightOnKit(normal*mat3(viewMatrix))'
            : 'lightOnPath(cameraPosition-vViewPosition*mat3(viewMatrix),normal*mat3(viewMatrix),lampFacing*mat3(viewMatrix))'
          program.fragmentShader =
            (figure ? '#define STROM_LIT_FIGURE\n' : '') +
            shader +
            program.fragmentShader.replace(
              '#include <opaque_fragment>',
              'if(lampFront.w>.5) outgoingLight += diffuseColor.rgb * ' +
                irradiance +
                ';\n#include <opaque_fragment>',
            )
        }
      }
    })
  }
  for (const stage of stages) attach(stage.root)
  attach(bike, own)
  function illuminate({ lampRider, lampDirection }: ReturnType<typeof kitLight>, { x, y, z }: XYZ) {
    let warm = 0
    const direction = lampDirection.value.set(0, 0, 0)
    // The cell under the rider lists every lamp that can reach the figure.
    const entry = field.entry(x, z)
    const first = Math.floor(entry / stride)
    for (let i = first; i < first + (entry % stride); i++) {
      const lx = sources[4 * i],
        ly = sources[4 * i + 1],
        lz = sources[4 * i + 2],
        kind = sources[4 * i + 3]
      const high = +(kind === kinds.high)
      const horizontal = (lx - x) ** 2 + (lz - z) ** 2
      const intensity =
        Math.max(0, 1 - falloff[kind] * horizontal) ** 2 *
        clamp((ly - y - 1) * 0.52, 0, 1) *
        clamp((9 + 4 * high - (ly - y)) * 0.35, 0, 1)
      if (intensity > 0) {
        const dy = ly - y - 1
        const gain = intensity / Math.sqrt(horizontal + dy * dy)
        direction.x += (lx - x) * gain
        direction.y += dy * gain
        direction.z += (lz - z) * gain
        warm += intensity
      }
    }
    direction.normalize()
    warm = shoulder(warm)
    // A soft sky fill keeps dark clothing readable between pools.
    lampRider.value.set(0.072 + 0.54 * warm, 0.088 + 0.305 * warm, 0.128 + 0.142 * warm)
  }
  const front = lampFront.value
  return {
    root: lit.mesh,
    attachRider(root: T.Object3D) {
      attach(root, own)
    },
    attachCompanion(other: T.Group) {
      const kit = kitLight()
      const lenses = bulbs([], 0)
      attach(other, kit)
      return {
        root: lenses.mesh,
        update(section: Section, height: number, opacity: number) {
          lenses.mesh.visible = lit.mesh.visible && other.visible
          if (!lenses.mesh.visible) return
          illuminate(kit, other.position)
          lenses.mesh.material.uniforms.opacity.value = opacity
          lenses.update(other, section, height)
        },
        dispose: lenses.dispose,
      }
    },
    setDusk(enabled: boolean) {
      front.w = +enabled
      lit.mesh.visible = enabled
    },
    update(point: Section, gradePercent: number, height: number) {
      if (!lit.mesh.visible) return
      const { x, y, z, dx, dz } = point
      const grade = gradePercent / 100
      const reach = -frontLens.z
      front.set(x + dx * reach, y + frontLens.y + reach * grade, z + dz * reach, 1)
      lampTangent.value.set(dx, grade, dz)
      lit.update(bike, point, height)
      illuminate(own, point)
    },
    dispose() {
      lit.dispose()
      field.dispose()
    },
  }
}
