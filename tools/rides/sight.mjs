import { Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Offset on the moving bone, then clearance towards the lens in metres.
// The nearest of these five bounds includes room for the front tyre, torso
// and helmet. Looking at the front hub through the rider is not a collision.
const probes = [
  ['helmet', 'Head', 0.05, 0.2],
  ['back', 'Jersey', 0.34, 0.3],
  ['hips', 'Jersey', 0.03, 0.3],
  ['rear', 'Rear wheel', 0, 0.39],
  ['front', 'Front wheel', 0, 0.39],
]

// Only the synchronous first draw in a single test document is observed.
// No hook or diagnostic draw is added to the application or its normal benchmark.
function observe(draw) {
  const proto = Scene.prototype
  const original = proto.onAfterRender
  const own = Object.hasOwn(proto, 'onAfterRender')
  let result
  proto.onAfterRender = function (renderer, scene, camera) {
    original.call(this, renderer, scene, camera)
    if (!scene.userData.riverBanks || !camera.isPerspectiveCamera) return
    const rider = scene.getObjectByName('Rider')
    const depth = renderer.getRenderTarget()?.depthTexture
    if (depth && rider?.visible) result = { renderer, camera, rider, depth }
  }
  try {
    draw()
  } finally {
    if (own) proto.onAfterRender = original
    else delete proto.onAfterRender
  }
  if (!result) throw Error('SIGHT needs the visible rider and the HDR scene depth texture')
  return result
}

// Summarise runs instead of writing thousands of near-identical frames.
export function sightLog() {
  const report = { frames: 0, clipped: 0, blocked: 0, minEdge: 1, minEdgeAt: null, intervals: [] }
  let inRun = false
  function record(at, edge, bytes) {
    const hits = []
    let ahead = 0
    for (let i = 0; i < probes.length; i++) {
      const slot = i * 4
      if (bytes[slot + 3] !== 255) throw Error('Missing sightline readback')
      if (bytes[slot] < 128) continue
      hits.push(probes[i][0])
      ahead = Math.max(ahead, (bytes[slot + 1] * 4) / 255)
    }
    const blocked = hits.length > 0
    const clipped = edge < 0
    report.frames++
    if (edge < report.minEdge) {
      report.minEdge = edge
      report.minEdgeAt = at
    }
    if (blocked) report.blocked++
    if (clipped) report.clipped++
    const first = !inRun
    inRun = blocked || clipped
    if (!inRun) return false
    if (first) report.intervals.push({ at, to: at, hits, edge, ahead })
    else {
      const tail = report.intervals.at(-1)
      tail.to = at
      tail.edge = Math.min(tail.edge, edge)
      tail.ahead = Math.max(tail.ahead, ahead)
      for (const k of hits) if (!tail.hits.includes(k)) tail.hits.push(k)
    }
    return first
  }
  return { report, record }
}

export function startSightCheck(firstDraw) {
  const { renderer, camera, depth, rider } = observe(firstDraw)
  const bones = probes.map(([, name]) => rider.getObjectByName(name))
  if (!bones.every(Boolean)) throw Error('Missing cyclist landmark')
  const { report, record } = sightLog()
  const centres = probes.map(() => new Vector2())
  const local = new Vector3(),
    projected = new Vector3()
  const pixels = new Uint8Array(4 * probes.length)
  const mask = new WebGLRenderTarget(probes.length, 1, { depthBuffer: false })
  const uniforms = {
    image: { value: depth },
    rangeZ: { value: new Vector2(1 / camera.near, 1 / camera.far) },
    centre: { value: centres },
    offsetPx: { value: new Vector2() },
    safe: { value: 0 },
  }
  // Resolve a 3x3 neighbourhood from the same depth map as the light pass.
  // Read only five RGBA pixels. At least five of nine samples must agree.
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `
    uniform highp sampler2D image;
    uniform vec2 rangeZ;
    uniform vec2 centre[${probes.length}];
    uniform vec2 offsetPx;
    uniform float safe;
    float eye(vec2 uv) { return 1. / mix(rangeZ.x, rangeZ.y, texture2D(image, uv).r); }
    void main() {
      vec2 uv=centre[int(gl_FragCoord.x)];
      float count=0.;
      float nearest=1000.;
      for(int y=-1;y<2;y++) for(int x=-1;x<2;x++) {
        float d=eye(uv+vec2(float(x),float(y))*offsetPx);
        if(d<safe) count+=1.;
        nearest=min(nearest,d);
      }
      gl_FragColor=vec4(count/9.,clamp((safe-nearest)/4.,0.,1.),0.,1.);
    }`,
    }),
  )
  function take(at) {
    uniforms.offsetPx.value.set(2 / depth.image.width, 2 / depth.image.height)
    let safe = Infinity,
      edge = 1
    for (let i = 0; i < probes.length; i++) {
      const [tag, , height, margin] = probes[i]
      local.set(0, height, 0).applyMatrix4(bones[i].matrixWorld)
      projected.copy(local).applyMatrix4(camera.matrixWorldInverse)
      safe = Math.min(safe, -projected.z - margin)
      projected.applyMatrix4(camera.projectionMatrix)
      centres[i].set(0.5 * projected.x + 0.5, 0.5 * projected.y + 0.5)
      edge = Math.min(edge, 1 - Math.max(Math.abs(projected.x), Math.abs(projected.y)))
      // Also check the top of the helmet and the two tyre contacts.
      if (tag === 'helmet' || tag === 'front' || tag === 'rear') {
        local.y += tag === 'helmet' ? 0.12 : -0.34
        local.project(camera)
        edge = Math.min(edge, 1 - Math.max(Math.abs(local.x), Math.abs(local.y)))
      }
    }
    if (!Number.isFinite(safe + edge) || safe <= 0) throw Error('Invalid sightline at ' + at)
    const previous = renderer.getRenderTarget()
    uniforms.safe.value = safe
    try {
      renderer.setRenderTarget(mask)
      quad.render(renderer)
      pixels.fill(0)
      renderer.readRenderTargetPixels(mask, 0, 0, probes.length, 1, pixels)
    } finally {
      renderer.setRenderTarget(previous)
    }
    return record(at, edge, pixels)
  }
  function dispose() {
    quad.material.dispose()
    quad.dispose()
    mask.dispose()
  }
  return { take, report, dispose }
}
