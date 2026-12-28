import * as THREE from 'three'
import { forestHorizon, treeGrowth } from '../trees/coverage'
import { reflectedTrees } from './treeCards'
import { eastBank, westBank } from '../course'

type Shore = readonly { x: number; z: number; waterLine?: number }[]
type Banks = { eastBank: Shore; westBank: Shore; basins?: readonly Shore[] }
const cityBanks: Banks = { eastBank, westBank }

/** Group of the surveyed shore at the harbour entrance, see src/hafenmund. */
const harbourMouth = 'Hafenmund'
/** Last quay on the east bank before the open entrance. */
const quayEnd = { x: -791, z: 1287 }
/** Surveyed height of the natural bank from the mole upstream, in metres. */
const lowBank = 1.2
/** Crest of the dike on the Lausward, from the mole upstream: x, z and surveyed height. The land
 * behind the low bank hides the sky up to here. DGM1, Geobasis NRW, dl-de/zero-2-0. */
const dike = [
  [-941, 1288, 1.3],
  [-962, 1292, 5.2],
  [-986, 1298, 6.6],
  [-1011, 1303, 7.7],
  [-1036, 1302, 8.9],
  [-1084, 1297, 8.8],
  [-1130, 1287, 8.2],
  [-1152, 1279, 9],
  [-1191, 1254, 9.7],
  [-1231, 1230, 9],
  [-1296, 1188, 9.2],
  [-1363, 1137, 9.1],
  [-1442, 1087, 9],
  [-1534, 1033, 9.1],
  [-1601, 990, 9],
  [-1671, 948, 9.1],
] as const
const grass = [0.108, 0.124, 0.058]
/** The natural bank in front of the dike reaches up to this point. */
const lowBankEnd = { x: -1589, z: 865 }
/** Near level of detail: beyond this, the low shore is less than half a pixel high in a
 * 512 × 288 capture. Distance in metres from the eye to its bounding sphere. */
const lowShoreRange = 900
/** Mean of the stone pattern that the mirror does not sample. */
const stoneTone = 0.43

/** The bank line runs straight across the harbour entrance. Leave out that part, the mole and the
 * beach west of it, which have a surveyed shore of their own. Null if this shore is not built. */
function opening(shore: Shore, mouth: THREE.Object3D | undefined) {
  const vertices: THREE.BufferAttribute[] = []
  mouth?.traverse((o) => {
    if (o instanceof THREE.Mesh) vertices.push(o.geometry.attributes.position)
  })
  // Its stations stand up to 12 m apart, so a point on the mesh can be 6 m from the next vertex.
  // That is fine here: only the last match counts, and everything before it is left out.
  const covered = (p: Shore[number]) =>
    vertices.some((v) => {
      for (let i = 0; i < v.count; i++)
        if ((v.getX(i) - p.x) ** 2 + (v.getZ(i) - p.z) ** 2 < 16) return true
      return false
    })
  const last = vertices.length ? shore.map(covered).lastIndexOf(true) : -1
  if (last < 0) return null
  const nearest = (q: Shore[number]) => {
    const away = shore.map((p) => Math.hypot(p.x - q.x, p.z - q.z))
    return away.indexOf(Math.min(...away))
  }
  // The shore runs out below the ground at its end. Overlap by one section.
  return { from: nearest(quayEnd), to: last - 1, low: nearest(lowBankEnd) }
}

// The reflective shoreline only needs the part of the bank visible from
// below. Avoid submitting the entire adaptive terrain a second time.
function banks({ eastBank, westBank, basins }: Banks, mouth?: THREE.Object3D) {
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    slopes: number[] = []
  for (const shore of [eastBank, westBank, ...(basins ?? [])]) {
    if (!shore?.length) continue
    const first = vertices.length / 3
    const gap = shore === cityBanks.eastBank ? opening(shore, mouth) : null
    for (const [i, p] of shore.entries()) {
      if (gap && i > gap.from && i < gap.to) continue
      const start = vertices.length / 3
      const height = gap && i >= gap.to && i <= gap.low ? lowBank : shore === eastBank ? 4.8 : 3.4
      const base = p.waterLine ?? 0
      vertices.push(p.x, base, p.z, p.x, p.waterLine === undefined ? height : base + 0.85, p.z)
      colors.push(0.06, 0.069, 0.069, 0.24, 0.24, 0.18)
      if (i && i !== gap?.to) indices.push(start - 2, start - 1, start, start, start - 1, start + 1)
    }
    if (gap)
      for (const [i, [x, z, y]] of dike.entries()) {
        const start = vertices.length / 3
        slopes.push(start, start + 1)
        vertices.push(x, 0, z, x, y, z)
        colors.push(...grass, ...grass)
        if (i) indices.push(start - 2, start - 1, start, start, start - 1, start + 1)
      }
    if (basins?.includes(shore)) {
      const end = vertices.length / 3
      indices.push(end - 2, end - 1, first, first, end - 1, first + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // The strip stands for a gentle slope, lit from above.
  for (const i of slopes) geo.attributes.normal.setXYZ(i, 0, 1, 0)
  return geo
}

/** Use the project's batch attributes to identify opaque, coloured silhouettes.
 * Omit small faces (windows, railings, fittings) from the reflection index. */
function minArea(mesh: THREE.Mesh) {
  const a = mesh.geometry.attributes
  if (a.glazing) return 0.28 // riverlife
  if (a.facade) return 24 // city
  if (a.surface) return 4.5 // landmarks
  if (mesh.name === 'Überbau, Pfeiler und Seiltragwerk') return 0
  return -1
}

function outline(geo: THREE.BufferGeometry, area: number) {
  const index = geo.index!
  const p = geo.attributes.position
  const indices: number[] = []
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3()
  for (let i = 0; i < index.count; i += 3) {
    const u = index.getX(i),
      v = index.getX(i + 1),
      w = index.getX(i + 2)
    a.fromBufferAttribute(p, u)
    b.fromBufferAttribute(p, v)
    c.fromBufferAttribute(p, w)
    if (b.sub(a).cross(c.sub(a)).lengthSq() >= 4 * area * area) indices.push(u, v, w)
  }
  const result = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color']) result.setAttribute(name, geo.attributes[name])
  result.setIndex(indices)
  result.boundingSphere = geo.boundingSphere
  result.boundingBox = geo.boundingBox
  return result
}

/** The low shore above the water. Its tone replaces the stone pattern. */
function lowShore(geo: THREE.BufferGeometry, tone: number) {
  const { position, normal, color } = geo.attributes
  const index = geo.index!
  const indices: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (face.some((k) => position.getY(k) > 0)) indices.push(...face)
  }
  const result = new THREE.BufferGeometry()
  result.setAttribute('position', position)
  result.setAttribute('normal', normal)
  const tint = Float32Array.from(color.array, (c) => c * tone)
  result.setAttribute('color', new THREE.BufferAttribute(tint, 3))
  result.setIndex(indices)
  result.boundingSphere = geo.boundingSphere
  return result
}

export function silhouettes(sun: THREE.Vector3, waterLevel = { value: 0 }) {
  const scene = new THREE.Scene()
  const dusk = { value: false }
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    uniforms: { sunlight: { value: sun }, dusk, waterLevel },
    vertexShader: /* glsl */ `
      uniform vec3 sunlight;
      varying vec3 tint;
      varying float height;
      #ifdef TREE_CARD
        varying vec2 leafUv;
        uniform vec3 viewer;
        uniform vec4 ranges;
        uniform ivec2 offsets;
        #ifdef FOREST
          attribute vec3 detail;
        #else
          attribute vec4 detail;
          uniform vec2 treeHorizon;
        #endif
      #endif
      void main() {
        vec3 transformed = position;
        #ifdef TREE_CARD
          leafUv = uv;
          float metres = length(viewer.xy - instanceMatrix[3].xz);
          #ifdef FOREST
            float d = metres * detail.z;
            ${forestHorizon}
          #else
            float d = metres * detail.w;
            vec2 vanishing = treeHorizon;
          #endif
          // During overlaps exactly one batch owns the whole reflection.
          bool farCard = gl_InstanceID < offsets.x;
          bool activeTree = farCard ? d >= ranges.w :
            gl_InstanceID < offsets.y ? d >= ranges.y && d < ranges.w : d < ranges.y;
          if (!activeTree) {
            gl_Position = vec4(2.,2.,2.,1.);
            return;
          }
          ${treeGrowth}
          if (!farCard) {
            // Recover width without the random rotation of the detailed models.
            vec2 offset = cameraPosition.xz - instanceMatrix[3].xz;
            vec2 dir = offset / max(.01,length(offset));
            transformed.xz = vec2(dir.y,-dir.x) * transformed.x * length(instanceMatrix[0].xz);
            transformed.y *= instanceMatrix[1].y;
            transformed += instanceMatrix[3].xyz;
          } else {
            vec2 dir = normalize(cameraPosition.xz - instanceMatrix[3].xz);
            transformed.xz = mat2(dir.y,-dir.x,dir.x,dir.y) * transformed.xz;
            transformed = (instanceMatrix * vec4(transformed,1.)).xyz;
          }
        #endif
        vec4 world = modelMatrix * vec4(transformed, 1.);
        height = world.y;
        vec4 view = viewMatrix * world;
        gl_Position = projectionMatrix * view;
        float diffuse = max(dot(mat3(modelMatrix)*normal,sunlight),0.);
        float day = smoothstep(.08,.47,sunlight.y);
        vec3 direct = mix(vec3(1.,.51,.23),vec3(1.,.81,.62),day);
        vec3 lit = color.rgb * (vec3(.31,.35,.42) + diffuse * direct);
        float haze = 1. - exp(-.00000032 * view.z * view.z);
        tint = mix(lit,mix(vec3(.58,.4,.29),vec3(.39,.5,.61),day),haze);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 tint;
      varying float height;
      uniform float waterLevel;
      uniform bool dusk;
      #ifdef TREE_CARD
        varying vec2 leafUv;
        uniform sampler2D leaves;
      #endif
      void main() {
        if (height < waterLevel) discard;
        vec3 rgb = tint;
        #ifdef TREE_CARD
          vec4 leaf = texture2D(leaves,leafUv);
          if (leaf.a < .34) discard;
          rgb = rgb * leaf.rgb + vec3(.035,.05,.024);
        #endif
        // Darken the bank before drawing luminous sources into the mirror.
        if (dusk) rgb = min(vec3(1.),rgb) * vec3(.213,.254,.372);
        gl_FragColor = vec4(rgb,1.);
      }`,
  })
  const foliage = reflectedTrees(scene, material)
  const bank = new THREE.Mesh(new THREE.BufferGeometry(), material)
  scene.add(bank)
  let currentBanks: Banks | undefined
  const outlines = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()
  const frustum = new THREE.Frustum()
  const view = new THREE.Matrix4()
  const eye = new THREE.Vector3()
  const center = new THREE.Vector3()
  // Track only the nearest moving hull. Read its current transform between
  // captures so the diverging ripples stay with riverlife's foam sheet.
  let wake: THREE.Object3D | undefined
  let length = 0
  let nearest = 0
  const copies = new Map<THREE.Mesh, THREE.Mesh>()
  function collect(source: THREE.Object3D) {
    if (!(source instanceof THREE.Mesh)) return
    if (source.material.transparent) {
      if (source.name === 'Fahrwasser' && source.material.uniforms?.hullLength) {
        const d = center.setFromMatrixPosition(source.matrixWorld).distanceToSquared(eye)
        if (d < nearest) {
          nearest = d
          wake = source
          length = source.material.uniforms.hullLength.value
        }
      }
      return
    }
    const geo = source.geometry
    if (!geo.index || !geo.attributes.color) return
    if (source instanceof THREE.InstancedMesh) return foliage.collect(source)
    let copy = copies.get(source)
    const low = source.parent?.name === harbourMouth
    const threshold = low ? 0 : minArea(source)
    if (threshold < 0 || !frustum.intersectsObject(source)) return
    // City batches are already in world coordinates. Tight boxes avoid
    // reflecting inland neighbourhoods behind the riverfront.
    if (
      geo.attributes.facade &&
      geo.boundingBox &&
      (!frustum.intersectsBox(geo.boundingBox) || geo.boundingBox.distanceToPoint(eye) > 825)
    )
      return
    if (geo.attributes.surface && geo.boundingSphere) {
      center.copy(geo.boundingSphere.center).applyMatrix4(source.matrixWorld)
      if (center.distanceTo(eye) > 22 * geo.boundingSphere.radius) return
    }
    if (low && geo.boundingSphere) {
      center.copy(geo.boundingSphere.center).applyMatrix4(source.matrixWorld)
      if (center.distanceTo(eye) > lowShoreRange + geo.boundingSphere.radius) return
    }
    let shape = geo
    if (threshold > 0 || low) {
      if (!outlines.has(geo))
        outlines.set(
          geo,
          low ? lowShore(geo, source.material.map ? stoneTone : 1) : outline(geo, threshold),
        )
      shape = outlines.get(geo)!
    }
    if (!copy) copy = new THREE.Mesh(shape, material)
    copy.geometry = shape // ships switch LOD at runtime
    if (!copies.has(source)) {
      copies.set(source, copy)
      copy.matrixAutoUpdate = false
      copy.matrixWorldAutoUpdate = false
      scene.add(copy)
    }
    copy.matrixWorld.copy(source.matrixWorld)
    copy.visible = true
  }
  return {
    scene,
    dusk,
    update(world: THREE.Scene, camera: THREE.Camera) {
      const selected: Banks = world.userData.riverBanks ?? cityBanks
      if (currentBanks !== selected) {
        bank.geometry.dispose()
        bank.geometry = banks(selected, world.getObjectByName(harbourMouth))
        currentBanks = selected
      }
      nearest = 240 * 240
      wake = undefined
      eye.copy(camera.position)
      frustum.setFromProjectionMatrix(
        view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
      for (const mesh of copies.values()) mesh.visible = false
      world.traverseVisible(collect)
      foliage.update()
    },
    wakeFrame(frame: THREE.Vector4) {
      if (!wake) return 0
      const m = wake.matrixWorld.elements
      frame.set(m[12], m[14], m[8], m[10])
      return length
    },
    dispose() {
      scene.clear()
      for (const [source, geometry] of outlines) {
        for (const name of Object.keys(geometry.attributes))
          if (geometry.attributes[name] === source.attributes[name]) geometry.deleteAttribute(name)
        geometry.dispose()
      }
      outlines.clear()
      copies.clear()
      foliage.dispose()
      material.dispose()
      bank.geometry.dispose()
    },
  }
}
