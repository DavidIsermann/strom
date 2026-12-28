import {
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  Sphere,
  Vector3,
  type DataTexture,
  type Matrix4,
} from 'three'
import { bone, jointCount } from '../promenade-people/rig'
import { fabric, type Outfit } from '../promenade-people/wardrobe'
import type { Face } from './library'
export { loadPortraits, type Face } from './library'

// Reuse the body's pose texture and palette. The same skinning is applied to
// depth and colour, including the long braid and the seam at the collar.
const vertex = /* glsl */ `
  attribute vec2 region;
  attribute vec3 closeEye;
  attribute vec3 smile;
  attribute vec4 actor;
  attribute vec2 glance;
  uniform highp sampler2D crowd;
  uniform vec3 reference;
  varying vec2 vFeature;
  varying vec3 vPigment;
  varying vec4 vSkin;
  vec3 ink(int i) {
    return texelFetch(crowd, ivec2(${jointCount * 3}+i,int(actor.x)),0).rgb;
  }
  mat3x4 joint(int j) {
    ivec2 t=ivec2(3*j,int(actor.x));
    return mat3x4(texelFetch(crowd,t,0),texelFetch(crowd,t+ivec2(1,0),0),texelFetch(crowd,t+ivec2(2,0),0));
  }
`
const start = /* glsl */ `
  void main() {
    float braid=step(2.5, region.x);
    float attach = 1.-smoothstep(.495,.58,position.y);
    mat3x4 skull=joint(${bone.head});
    mat3x4 pose=skull+(joint(${bone.spine})-skull)*attach;
    vec3 locks=ink(${fabric.hair});
    vec3 skin=ink(${fabric.skin});
    float collar=(1.-smoothstep(.497,.555,position.y))*smoothstep(-.126,-.08,position.z);
    vSkin=vec4(skin,collar);
    vFeature=vec2(region.x,region.y/255.);
    vPigment = region.x < .5 ? clamp(skin / reference,.34,2.4) :
      region.x < 1.5 ? vec3(1.) :
      region.x < 2.5 ? locks*.49 + vec3(.029,.017,.012) :
      locks*2.15 + vec3(.006,.004,.003);
    if(region.x==2.) vPigment=mix(vPigment,skin,(1.-smoothstep(.66,.673,position.y))*.18);
`
const begin = /* glsl */ `
  vec3 facePosition = position + (closeEye*actor.y + smile*actor.z)*.025;
  if(region.x==1.) {
    // Both eyes turn together inside the lids. A small rotation around the
    // eye joint keeps the iris attached to the cornea at side angles.
    vec3 centre = vec3(sign(position.x)*.0287,.653,-.117);
    vec3 arm=position-centre;
    vec3 omega=vec3(glance.y,-glance.x,0.);
    vec3 tangent=cross(omega,arm);
    facePosition+=tangent+.5*cross(omega,tangent);
  }
  facePosition.x += actor.w * braid * max(.575-position.y,0.);
  vec3 transformed = vec4(facePosition,1.)*pose;
`
const finish = /* glsl */ `
  #include <map_fragment>
  float feature=vFeature.x;
  vec3 pigment=vPigment;
  float shade=vFeature.y;
  if(feature < .5) {
    // A restrained warm bounce in closed folds, away from the specular light.
    diffuseColor.rgb *= pigment * mix(vec3(.59,.51,.48),vec3(1.035),shade);
    diffuseColor.rgb = diffuseColor.rgb * vec3(1.,.992,.98);
    diffuseColor.rgb=mix(diffuseColor.rgb, vSkin.rgb*.67, vSkin.a);
  } else if(feature < 1.5) {
    diffuseColor.rgb *= mix(.7,1.08,shade);
  } else if(feature < 2.5) {
    diffuseColor.rgb = mix(vSkin.rgb*.54,pigment*(.78+.22*shade),smoothstep(.24,1.,diffuseColor.a));
  } else {
    diffuseColor.rgb *= pigment * (.47+.82*shade);
  }
`

/** RHP1 pages are indexed by identity. Never shift identities around a missing page. */
export function completePortraits(faces?: Face[]) {
  if (faces?.length !== 8) return
  for (const face of faces) if (!face?.geometry || !face.map || !face.reference) return
  return faces
}

// Each cast has its own pose texture. Its geometry view shares the immutable
// RHP1 buffers but owns the row/expressions attribute and the corresponding VAO.
const users = new WeakMap<Face, number>()

function character(face: Face, crowd: DataTexture, capacity: number, id: number) {
  const { geometry, map, reference } = face
  const view = new BufferGeometry().setIndex(geometry.index)
  for (const [name, attribute] of Object.entries(geometry.attributes)) view.setAttribute(name, attribute)
  users.set(face, (users.get(face) ?? 0) + 1)
  const material = new MeshStandardMaterial({ map, side: DoubleSide, alphaTest: 0.39, roughness: 0.65 })
  material.userData.roadLight = 'figure'
  const depth = new MeshDepthMaterial({
    map,
    side: DoubleSide,
    alphaTest: 0.39,
    depthPacking: RGBADepthPacking,
  })
  for (const shaderMaterial of [material, depth]) {
    shaderMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.crowd = { value: crowd }
      shader.uniforms.reference = { value: reference }
      shader.vertexShader =
        vertex +
        shader.vertexShader
          .replace('void main() {', start)
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec4(normal,0.)*pose;')
          .replace('#include <begin_vertex>', begin)
      if (shaderMaterial === material) {
        shader.fragmentShader =
          'varying vec2 vFeature; varying vec3 vPigment; varying vec4 vSkin;\n' +
          shader.fragmentShader
            .replace('#include <map_fragment>', finish)
            .replace(
              '#include <roughnessmap_fragment>',
              '#include <roughnessmap_fragment>\n roughnessFactor = feature<.5 ? .68 : feature < 1.5 ? .23 : .78;',
            )
      }
    }
    shaderMaterial.customProgramCacheKey = () => 'rhine-faces-v2'
  }
  const mesh = new InstancedMesh(view, material, capacity)
  mesh.name = 'Rheinwerft · Porträt ' + (id + 1)
  mesh.count = 0
  mesh.visible = false
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  const rows = new InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
  rows.setUsage(DynamicDrawUsage)
  mesh.geometry.setAttribute('actor', rows)
  const glance = new InstancedBufferAttribute(new Float32Array(2 * capacity), 2)
  glance.setUsage(DynamicDrawUsage)
  mesh.geometry.setAttribute('glance', glance)
  mesh.customDepthMaterial = depth
  mesh.receiveShadow = mesh.castShadow = true
  mesh.boundingSphere = new Sphere()
  function dispose() {
    const remaining = users.get(face)! - 1
    if (remaining) {
      users.set(face, remaining)
      // WebGLGeometries removes *every* buffer still attached at dispose.
      view.setIndex(null)
      for (const name in geometry.attributes) view.deleteAttribute(name)
    } else {
      users.delete(face)
      geometry.dispose()
      map.dispose()
    }
    view.dispose()
    mesh.dispose()
    material.dispose()
    depth.dispose()
  }
  return { mesh, rows, glance, dispose }
}

/** Stable selection across LOD transitions and after a course restart. */
export function faceFor(outfit: Outfit) {
  const light = outfit.palette[fabric.skin * 4]
  if (light < 0.34) return outfit.style % 2 ? 7 : 4
  const seed = outfit.phase
  if (outfit.style % 2) {
    if (outfit.running || outfit.style === 3) return seed < 0.74 ? 3 : 1
    return seed < 0.5 ? 5 : 1
  }
  if (outfit.style === 2 && !outfit.running) return seed < 0.71 ? 2 : 6
  return seed < 0.46 ? 0 : seed < 0.86 ? 6 : 2
}

/** A cast selects its closest people before assigning rows to this pool. */
export function createPortraits(faces: Face[], crowd: DataTexture, capacity = 8) {
  const pool = faces.map((face, i) => character(face, crowd, capacity, i))
  const extent = new Sphere(new Vector3(), 1.15)
  return {
    meshes: pool.map(({ mesh }) => mesh),
    reset() {
      for (const { mesh } of pool) {
        mesh.count = 0
        mesh.boundingSphere!.makeEmpty()
      }
    },
    add(
      outfit: Outfit,
      world: Matrix4,
      row: number,
      blink: number,
      smile: number,
      t: number,
      id = faceFor(outfit),
    ) {
      const { mesh, rows, glance } = pool[id]
      const i = mesh.count++
      const wave =
        Math.sin(outfit.phase * 6.28 + t * (outfit.running ? 6.3 : 3.1)) *
        (outfit.running ? 0.107 : 0.055)
      rows.setXYZW(i, row, blink, smile * 0.56, wave)
      // Short saccades with still intervals, evaluated on the same clock as
      // the gesture. Reusing the absolute phase avoids resets at LOD changes.
      const scan = t / (1.72 + outfit.manner * 0.92) + outfit.phase * 9
      const k = Math.floor(scan)
      const alpha = Math.min(1, (scan - k) * 19)
      const s = alpha * alpha * (3 - 2 * alpha)
      const at = k * 2.39 + 5.35 * outfit.phase
      glance.setXY(
        i,
        (Math.sin(at - 2.39) * (1 - s) + Math.sin(at) * s) * (outfit.running ? 0.05 : 0.089),
        (Math.cos(at - 2.39) * (1 - s) + Math.cos(at) * s) * 0.026 - 0.012,
      )
      mesh.setMatrixAt(i, world)
      extent.center.setFromMatrixPosition(world)
      extent.center.y += 1.36
      mesh.boundingSphere!.union(extent)
    },
    finish() {
      for (const { mesh, rows, glance } of pool) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        rows.needsUpdate = true
        glance.needsUpdate = true
        mesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      for (const character of pool) character.dispose()
      pool.length = 0
    },
  }
}
