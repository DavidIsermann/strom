import {
  DataTexture,
  DynamicDrawUsage,
  FloatType,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  RGBADepthPacking,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Texture,
} from 'three'
import { makeAtlas, printFragment } from './atlas'
import { completePortraits, createPortraits, type Face } from '../portraits'
import { tailor, type Detail } from './model'
import { bone, jointCount, seat, sideOffset } from './rig'
import { fabric, type Outfit } from './wardrobe'
import type { Motion } from './motion'

export const capacity = 60
const pigments = jointCount * 3
const columns = pigments + Object.keys(fabric).length

// Each visible person occupies one row: three RGBA texels per affine joint,
// followed by the linear RGB palette. Light and depth passes use the same pose.
const declarations = /* glsl */ `
  attribute vec4 figureJoints;
  // Pose texture row, local height of seat (zero for standing), blink and smile.
  attribute vec4 personInfo;
  uniform highp sampler2D crowd;
  mat3x4 jointRows(int joint) {
    ivec2 at = ivec2(joint * 3, int(personInfo.x));
    return mat3x4(texelFetch(crowd, at, 0), texelFetch(crowd, at + ivec2(1,0), 0),
      texelFetch(crowd, at + ivec2(2,0), 0));
  }
`

export function createBatches(pages?: Face[]) {
  const faces = completePortraits(pages)
  function model(detail: Detail, style: number, casts = true) {
    const portrait = !!faces && detail === 2
    return {
      geometry: tailor(detail, style, portrait),
      portrait,
      name: `Rheinwerft LOD${2 - detail}.${style}`,
      casts,
    }
  }
  return createFigureBatches(
    [model(2, 0), model(2, 1), model(2, 2), model(2, 3), model(1, 0), model(0, 0), model(0, 0, false)],
    capacity,
    makeAtlas(),
    1.44,
    true,
    faces,
  )
}

export function createFigureBatches(
  models: { geometry: BufferGeometry; name: string; casts: boolean; portrait?: boolean }[],
  capacity: number,
  map: Texture | null = null,
  radius = 1.44,
  printed = false,
  faces?: Face[],
  portraitCapacity = 8,
) {
  const values = new Float32Array(columns * capacity * 4)
  const texture = new DataTexture(values, columns, capacity, RGBAFormat, FloatType)
  const heads = faces && createPortraits(faces, texture, portraitCapacity)
  const fabricMaterial = new MeshStandardMaterial({ roughness: 0.9, vertexColors: true, map })
  fabricMaterial.userData.roadLight = 'figure'
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  for (const material of [fabricMaterial, depth]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.crowd = { value: texture }
      shader.vertexShader =
        declarations +
        shader.vertexShader
          .replace(
            'void main() {',
            `void main() {
          mat3x4 pose = jointRows(int(figureJoints.x));
          if (figureJoints.z > 0.0) {
            pose += (jointRows(int(figureJoints.y)) - pose) * figureJoints.z;
          }`,
          )
          .replace(
            '#include <begin_vertex>',
            `vec3 transformed = vec4(position, 1.0) * pose;
          // Linear skinning contracts the outside of a bent elbow or knee.
          // Restore the lost depth from the length of the blended Z basis.
          int joint = int(figureJoints.x);
          if (figureJoints.z > 0.0 && figureJoints.z < 1.0 &&
              (joint == ${bone.elbow} || joint == ${bone.elbow + sideOffset} ||
               joint == ${bone.shin} || joint == ${bone.shin + sideOffset})) {
            vec3 axis = vec4(0.,0.,1.,0.) * pose;
            transformed += position.z * axis * (1.0 / max(0.58, length(axis)) - 1.0);
          }
          // Compress the fabric touching the chair without lifting either foot.
          if (personInfo.y > 0.0 && int(figureJoints.w) == ${fabric.trouser} && transformed.z > -0.24) {
            transformed.y = max(transformed.y, personInfo.y);
          }`,
          )
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec4(normal, 0.0) * pose;')
          .replace(
            '#include <color_vertex>',
            `#include <color_vertex>
          vColor.rgb *= texelFetch(crowd, ivec2(${pigments} + int(figureJoints.w), int(personInfo.x)), 0).rgb;`,
          )
      if (printed && material === fabricMaterial) {
        shader.vertexShader =
          'varying vec3 vInk; varying vec2 vExpression;\n' +
          shader.vertexShader.replace(
            '#include <color_vertex>',
            `#include <color_vertex>
            vExpression = personInfo.zw;
            vInk = int(figureJoints.w) == ${fabric.shirt}
              ? texelFetch(crowd, ivec2(${pigments + fabric.accent}, int(personInfo.x)), 0).rgb * color
              : vec3(1.0);`,
          )
        shader.fragmentShader =
          'varying vec3 vInk; varying vec2 vExpression;\n' +
          shader.fragmentShader
            .replace('#include <map_fragment>', '')
            .replace('#include <color_fragment>', printFragment)
      }
    }
    material.customProgramCacheKey = () => (printed ? 'promenade-print' : 'promenade-people-v3')
  }

  const batches = models.map(({ geometry, name, casts }) => {
    const rows = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
      DynamicDrawUsage,
    )
    geometry.setAttribute('personInfo', rows)
    const mesh = new InstancedMesh(geometry, fabricMaterial, capacity)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.name = name
    mesh.castShadow = casts
    mesh.receiveShadow = true
    mesh.customDepthMaterial = depth
    mesh.count = 0
    mesh.visible = false
    // Include the animated head, stride and arm swing in the shadow camera test.
    mesh.boundingSphere = new Sphere()
    return { mesh, rows }
  })
  const world = new Matrix4()
  const extent = new Sphere(new Vector3(), radius)

  function add(
    row: number,
    group: number,
    state: Motion,
    outfit: Outfit,
    joints: Matrix4[],
    time = 0,
    portraitId?: number,
  ) {
    const { mesh, rows } = batches[group]
    const slot = mesh.count++
    const blinkClock = (time + 7 * outfit.phase) % (3.4 + 2.5 * outfit.manner)
    const blink = Math.max(0, 1 - Math.abs(blinkClock - 0.16) * 11)
    const smile = outfit.manner - 0.55 + 0.32 * Math.sin(time * 1.35 + outfit.phase * 6.28)
    rows.setXYZW(slot, row, outfit.sitting ? seat / outfit.height : 0, blink, smile)
    const { x, y, z, heading } = state
    const { width, height, palette } = outfit
    world.makeRotationY(heading)
    world.elements[0] *= width
    world.elements[2] *= width
    world.elements[5] = height
    world.elements[8] *= height
    world.elements[10] *= height
    mesh.setMatrixAt(slot, world.setPosition(x, y, z))
    if (models[group].portrait) heads?.add(outfit, world, row, blink, smile, time, portraitId)
    extent.center.set(x, y + 0.85, z)
    mesh.boundingSphere!.union(extent)
    let k = row * columns * 4
    for (const joint of joints) {
      const m = joint.elements
      for (let r = 0; r < 3; r++) {
        values[k++] = m[r]
        values[k++] = m[r + 4]
        values[k++] = m[r + 8]
        values[k++] = m[r + 12]
      }
    }
    values.set(palette, k)
  }
  return {
    meshes: [...batches.map((batch) => batch.mesh), ...(heads?.meshes ?? [])],
    portraits: heads?.meshes ?? [],
    add,
    reset() {
      heads?.reset()
      for (const { mesh } of batches) {
        mesh.count = 0
        mesh.boundingSphere!.makeEmpty()
      }
    },
    finish() {
      heads?.finish()
      let active = false
      for (const { mesh, rows } of batches) {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) continue
        active = true
        rows.needsUpdate = true
        mesh.instanceMatrix.needsUpdate = true
      }
      if (active) texture.needsUpdate = true
    },
    dispose() {
      heads?.dispose()
      for (const { mesh } of batches) {
        mesh.dispose()
        mesh.geometry.dispose()
      }
      texture.dispose()
      map?.dispose()
      fabricMaterial.dispose()
      depth.dispose()
    },
  }
}
