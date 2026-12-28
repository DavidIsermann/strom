import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { shader } from '../../src/world/lamplight'

// Project the nominal samples of film.py onto the real triangles once. A few
// centimetres above the ground would move the sample along a grazing ray.
function locate(scene) {
  const floor = scene.getObjectByName('Unteres Rheinwerft')
  const path = ['Radweg', 'Promenade'].map((name) => scene.getObjectByName(name))
  const wall = scene.getObjectByName('Hochwassermauer')
  return window.patches.flatMap(({ surface, places }) =>
    places.map((xyz) => {
      const ground = surface === 'boden'
      const dir = ground ? new T.Vector3(0, -1, 0) : new T.Vector3(1, 0, 0)
      const start = new T.Vector3(...xyz).addScaledVector(dir, -0.5)
      const ray = new T.Raycaster(start, dir, 0, 1)
      const hit =
        ray.intersectObject(ground ? floor : wall, false)[0] ??
        (ground && ray.intersectObjects(path, false)[0])
      if (!hit) return null
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      if (n.dot(dir) > 0) n.negate()
      return [...hit.point.toArray(), ...n.toArray()]
    }),
  )
}

function instrument() {
  const { main, scene, camera, renderer, ao } = window.hdr
  const points = locate(scene)
  const width = points.length
  const texture = new T.DataTexture(new Float32Array(width * 8), width, 2, T.RGBAFormat, T.FloatType)
  points.forEach((point, i) => {
    if (!point) return
    texture.image.data.set([...point.slice(0, 3), 1], 4 * i)
    texture.image.data.set(point.slice(3), 4 * (width + i))
  })
  texture.needsUpdate = true
  const colour = new T.FramebufferTexture(main.width, main.height)
  const matrix = new T.Matrix4()
  const quad = new FullScreenQuad(
    new T.ShaderMaterial({
      uniforms: {
        ...window.probes,
        sites: { value: texture },
        projection: { value: matrix },
        eye: { value: camera.position },
        nearFar: { value: new T.Vector2(1 / camera.near, 1 / camera.far) },
        depth: { value: main.depthTexture },
        diagnostic: { value: main.texture },
        original: { value: colour },
        contact: { value: ao.texture },
      },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
      uniform mat4 projection;
      uniform vec3 eye;
      uniform vec2 nearFar;
      uniform highp sampler2D sites, depth, diagnostic, original, contact;
      ${shader.replaceAll('cameraPosition', 'eye')}
      void main(){
        int i=int(gl_FragCoord.x);
        vec4 p=texelFetch(sites,ivec2(i,0),0);
        vec3 n=texelFetch(sites,ivec2(i,1),0).xyz;
        vec4 clip=projection*p;
        gl_FragColor=vec4(0.);
        if(p.w==0.)return;
        if(gl_FragCoord.y<1.){
          lightOnPath(p.xyz,n,n);
          gl_FragColor=vec4(qaWarm,qaBeam,0.,clip.w);
          if(clip.w>0. && all(lessThan(abs(clip.xy),vec2(clip.w)))){
            vec2 uv=clip.xy/clip.w*.5+.5;
            gl_FragColor.z=texelFetch(diagnostic,ivec2(uv*vec2(textureSize(depth,0))),0).a;
          }
          return;
        }
        if(clip.w<=0.||any(greaterThanEqual(abs(clip.xy),vec2(clip.w))))return;
        vec2 uv=clip.xy/clip.w*.5+.5;
        ivec2 px=ivec2(uv*vec2(textureSize(depth,0)));
        float z=1./mix(nearFar.x,nearFar.y,texelFetch(depth,px,0).r);
        if(gl_FragCoord.y<2.)
          gl_FragColor=vec4(texelFetch(diagnostic,px,0).rgb,z);
        else
          gl_FragColor=vec4(texelFetch(original,px,0).rgb,texture2D(contact,uv).r);
      }`,
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
    }),
  )
  const target = new T.WebGLRenderTarget(width, 3, { type: T.FloatType, depthBuffer: false })
  const values = new Float32Array(width * 12)
  function sample() {
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    renderer.setRenderTarget(target)
    quad.render(renderer)
    renderer.setRenderTarget(null)
    renderer.readRenderTargetPixels(target, 0, 0, width, 3, values)
    if (!values.some((v) => v > 0) || renderer.getContext().isContextLost())
      throw Error('Keine GPU-Daten')
    const bytes = new Uint8Array(values.buffer)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 16384)
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384))
    return btoa(binary)
  }
  return { points, colour, sample }
}

// A ray through the warm flecks below the nominal wall samples, and
// through the nearby pier and stone, at native 1600 x 900 resolution.
function wallRays(scene, camera) {
  return [
    [147, 464],
    [256, 447],
    [343, 434],
    [209, 398],
    [235, 425],
  ].map(([x, y]) => {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((x + 0.5) / 800 - 1, 1 - (y + 0.5) / 450), camera)
    const meshes = []
    scene.traverseVisible((object) => {
      if (object.isMesh && object.material?.userData?.roadLight) meshes.push(object)
    })
    const hits = ray
      .intersectObjects(meshes, false)
      .slice(0, 2)
      .map(({ object, point, distance }) => ({
        name: object.name || object.material.name,
        point: point.toArray(),
        distance,
      }))
    return { x, y, hits }
  })
}

let meter
const stills = new Set([
  85, 121, 161, 185, 196, 197, 198, 209, 403, 420, 438, 439, 440, 460, 475, 560, 571, 689, 905, 1081,
])
const controls = new Set([121, 197, 403, 439, 475, 560, 571])
export function record(i, canvas) {
  const { main, renderer, scene, camera, redraw } = window.hdr
  const { qaMode } = window.probes
  meter ??= instrument()
  const png = () => canvas.toDataURL('image/png').split(',')[1]
  const pictures = {}
  renderer.copyFramebufferToTexture(meter.colour)
  if (stills.has(i)) {
    pictures.spiel = png()
    qaMode.value = 1
    redraw()
    pictures.ohne = png()
  }
  if (controls.has(i)) {
    qaMode.value = 3
    redraw()
    pictures.matt = png()
    qaMode.value = 4
    redraw()
    pictures.schattlos = png()
  }
  if (i === 197) window.pose.rays = wallRays(scene, camera)
  qaMode.value = 2
  renderer.setRenderTarget(main)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  const data = meter.sample()
  qaMode.value = 0
  return { pose: window.pose, data, pictures, points: i === 0 ? meter.points : null }
}
