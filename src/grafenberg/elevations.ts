import { BufferAttribute, type BufferGeometry, type MeshLambertMaterial, type Uniform } from 'three'
import { palette } from './palette'
import { reliefDistance } from '../twin/material'
import { glass } from '../city/glass'

// Read a small copy once, before the atlas is released after upload.
// Never project the imagery of a neighbouring roof or tree onto a window.
const size = 1024
export function sampleAtlas(material: MeshLambertMaterial) {
  const image = material.map?.image
  if (!image || typeof OffscreenCanvas === 'undefined') return
  const ctx = new OffscreenCanvas(size, size).getContext('2d')
  if (!ctx) return
  ctx.drawImage(image as ImageBitmap, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size).data
}

const groundStep = 0.5
const vertical = 0.015
const maxTwist = (5 * Math.PI) / 180
const diagonalCos = Math.cos(maxTwist)
const maxLean = Math.sin(maxTwist)
const minHeight = 2.65

// TWN1 is an unindexed triangle list. Join only edges shared by the same
// photo island. A shared party wall must never join two different houses.
export function courses(
  g: BufferGeometry,
  pixels?: Uint8ClampedArray,
  ground?: (x: number, z: number) => number,
) {
  const { position: p, normal: n, uv, lightUV } = g.attributes
  const normals = new Int8Array(p.count * 3)
  const bays = new Int16Array(p.count * 4)
  const parents = new Int32Array(p.count / 3)
  const interior = new Uint8Array(p.count)
  const keys = new Uint32Array(p.count)
  const previous = new Int32Array(p.count)
  const seams = new Map<number, number>()
  function root(i: number): number {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]]
      i = parents[i]
    }
    return i
  }
  const next = (i: number) => (i % 3 === 2 ? i - 2 : i + 1)
  function same(i: number, j: number) {
    return p.getX(i) === p.getX(j) && p.getY(i) === p.getY(j) && p.getZ(i) === p.getZ(j)
  }
  for (let i = 0; i < p.count; i++) {
    normals[i * 3] = Math.round(127 * n.getX(i))
    normals[i * 3 + 1] = Math.round(127 * n.getY(i))
    normals[i * 3 + 2] = Math.round(127 * n.getZ(i))
    keys[i] = Math.round(uv.getX(i) * 65535) * 65536 + Math.round(uv.getY(i) * 65535)
  }
  for (let i = 0; i < p.count; i++) {
    const tri = Math.floor(i / 3)
    if (i % 3 === 0) parents[tri] = tri
    if (Math.abs(n.getY(i)) > maxLean) continue
    // Find the reversed edge in the same photo. Skirts repeat the UVs
    // of their top edge below ground, so check both endpoints in 3D too.
    const end = next(i)
    for (let j = seams.get(keys[end]) ?? -1; j >= 0; j = previous[j]) {
      if (!same(end, j) || !same(i, next(j)) || keys[i] !== keys[next(j)]) continue
      const dot = n.getX(i) * n.getX(j) + n.getZ(i) * n.getZ(j)
      if (dot <= 0.9998 || Math.max(Math.abs(n.getY(i)), Math.abs(n.getY(j))) > vertical) {
        // Warped walls can turn a few degrees across a diagonal. Keep
        // upright corners and horizontal roof edges separate.
        const rise = Math.abs(p.getY(end) - p.getY(i))
        const run = Math.hypot(p.getX(end) - p.getX(i), p.getZ(end) - p.getZ(i))
        if (dot < diagonalCos || rise < 0.1 || run < rise * 0.1) continue
      }
      interior[i] = interior[j] = 1
      const a = root(tri),
        b = root(Math.floor(j / 3))
      // A sloping triangle may complete a wall, never start one on its own.
      if (Math.abs(n.getY(3 * a)) < Math.abs(n.getY(3 * b))) parents[b] = a
      else parents[a] = b
    }
    previous[i] = seams.get(keys[i]) ?? -1
    seams.set(keys[i], i)
  }
  const colour = pixels && palette(g, pixels, size)
  const faces = new Map<number, number[]>()
  for (let i = 0; i < p.count; i += 3) {
    const id = root(i / 3)
    if (Math.abs(n.getY(id * 3)) > vertical) {
      // The material is constant across the whole roof, including its folds.
      const tone = colour?.(i)
      if (tone && tone.red - tone.blue > 39) for (let j = i; j < i + 3; j++) bays[4 * j + 3] = -1
      continue
    }
    const face = faces.get(id)
    if (face) face.push(i)
    else faces.set(id, [i])
  }
  for (const [id, tris] of faces) {
    const k = Math.abs(n.getY(tris[0])) <= vertical ? tris[0] : 3 * id,
      dx = n.getZ(k),
      dz = -n.getX(k)
    const along = (i: number) => p.getX(i) * dx + p.getZ(i) * dz
    let l = Infinity,
      r = -Infinity,
      base = Infinity,
      start = k,
      end = k
    let relief = false
    for (const i of tris) {
      // Skirts have zero area in the photograph. Do not count them as floors.
      const area =
        (uv.getX(i + 1) - uv.getX(i)) * (uv.getY(i + 2) - uv.getY(i)) -
        (uv.getY(i + 1) - uv.getY(i)) * (uv.getX(i + 2) - uv.getX(i))
      for (let j = i; j < i + 3; j++) {
        if (lightUV?.getX(j) >= 0.5) relief = true
        const s = along(j)
        if (s < l) {
          l = s
          start = j
        }
        if (s > r) {
          r = s
          end = j
        }
        if (area !== 0) base = Math.min(base, p.getY(j))
      }
    }
    const w = r - l
    const count = Math.max(1, Math.round(w / 3.05))
    // In the local wall plane the lower boundary runs left to right and
    // the upper one right to left. Use the band common to the whole wall,
    // below both eaves and any valley. Ignore near-vertical returns in the
    // outer blank margin (even the widest sill leaves 0.15 of a bay).
    const margin = (0.12 * w) / count
    let bottom = base,
      top = Infinity
    for (const i of tris)
      for (let j = i; j < i + 3; j++) {
        if (interior[j]) continue
        const a = along(j),
          b = along(next(j))
        if (Math.max(a, b) < l + margin || Math.min(a, b) > r - margin) continue
        if (b > a + 0.08) bottom = Math.max(bottom, p.getY(j), p.getY(next(j)))
        if (b < a - 0.08) top = Math.min(top, p.getY(j), p.getY(next(j)))
      }
    // One horizontal datum above the bank, even if its crest is between
    // the wall ends. Sample only walls tall and wide enough for a window.
    const windows = !relief && Number.isFinite(top) && top - bottom > minHeight && w > 2.45
    if (ground && windows) {
      const steps = Math.ceil(w / groundStep)
      for (let i = 0; i <= steps && top - bottom > minHeight; i++) {
        const t = i / steps
        const x = p.getX(start) + (p.getX(end) - p.getX(start)) * t
        const z = p.getZ(start) + (p.getZ(end) - p.getZ(start)) * t
        bottom = Math.max(bottom, ground(x, z))
      }
    }
    const h = top - bottom
    const floors = windows && h > minHeight ? Math.max(1, Math.round(h / 3.25)) : 0
    // Group the tint by brightness and warmth, keeping the style separate.
    const tint = colour?.(k)
    const value = tint ? Math.min(7, Math.max(0, Math.round((tint.green - 70) / 25))) : 4
    const warmth = tint
      ? Math.min(3, Math.max(0, Math.round((tint.red - tint.green * 0.8 - tint.blue * 0.2) / 15)))
      : 1
    const seed = 1 + (Math.abs(Math.round(l * 91 + (Number.isFinite(base) ? base : 0) * 31)) % 1021)
    const code = seed + 1024 * (value + 8 * warmth)
    for (const i of tris)
      for (let j = i; j < i + 3; j++) {
        bays[4 * j] = Math.round((128 * (along(j) - l) * count) / Math.max(0.01, w))
        bays[4 * j + 1] = floors ? Math.round((128 * (p.getY(j) - bottom) * floors) / h) : 0
        bays[4 * j + 2] = floors
        bays[4 * j + 3] = code
      }
  }
  // 3 signed bytes and 4 shorts replace 3 floats per vertex. All positions,
  // UVs, actual roof profiles and the independent close-up relief stay intact.
  g.setAttribute('normal', new BufferAttribute(normals, 3, true))
  g.setAttribute('courses', new BufferAttribute(bays, 4))
}

const fragment = /* glsl */ `
  float cityNoise(vec2 p) {
    vec3 n=fract(p.xyx*vec3(.113,.137,.109));
    n+=dot(n,n.yzx+21.27);
    return fract((n.x+n.y)*n.z);
  }
  float cityBand(float d,float w,float aa) { return 1.-smoothstep(w-aa,w+aa,abs(d)); }
  ${glass}
  void localSurface(inout vec3 base,inout vec3 glow,vec3 normal){
    vec2 uv=vCourse.xy;
    vec2 stepSize=max(fwidth(uv),vec2(.0001));
    float pixel=max(stepSize.x,stepSize.y);
    float detail=1.-smoothstep(.035,.18,pixel);
    float code=floor(vCourse.w+.5);
    float seed=mod(code,1024.);
    vec3 photo=clamp(base,vec3(.04),vec3(.78));
    if(code<=0.){
      // Preserve hip and ridge geometry. Limit sky bleed and tree shadows.
      vec3 face=transformNormalByInverseViewMatrix(normal,viewMatrix);
      vec2 roof=vec2(dot(vPoint.xz,normalize(vec2(face.z,-face.x)+vec2(.0001))),vPoint.y);
      float rows=roof.y*5.2;
      float aa=max(.008,fwidth(rows));
      float joint=cityBand(fract(rows)-.5,.08,aa)*(1.-smoothstep(.2,.52,aa))*(1.-smoothstep(.88,.97,abs(face.y)));
      vec3 tile=mix(vec3(.113,.103,.097),vec3(.278,.112,.066),-code);
      base=(tile+photo*.10)*(1.-.26*joint);
      return;
    }
    float floors=vCourse.z;
    vec2 cell=floor(uv);
    vec2 q=fract(uv)-.5;
    float style=fract(seed*.382);
    float room=cityNoise(cell+vec2(seed,seed*.39));
    float tone=mod(floor(code/1024.),8.)/7.;
    float warm=floor(code/8192.)/3.;
    bool brick=warm>.58 && tone<.72;
    vec3 tint=mix(vec3(.32,.306,.28),vec3(.79,.762,.70),tone);
    tint*=mix(vec3(.995,1.,1.02),vec3(1.13,.77,.56),warm);
    if(brick)tint=mix(vec3(.247,.103,.071),vec3(.46,.228,.129),tone);
    base=tint*(.97+photo*.08);
    float fine=cityNoise(floor(vPoint.xz*73.)+floor(vPoint.yy*81.));
    base*=1.+detail*.073*(fine-.5);
    if(brick){
      float a=vPoint.y*12.;
      float b=dot(vPoint.xz,transformNormalByInverseViewMatrix(normal,viewMatrix).zx*vec2(1.,-1.))*3.9+.5*mod(floor(a),2.);
      float seam=max(cityBand(fract(a)-.5,.046,.09),cityBand(fract(b)-.5,.018,.055));
      base*=1.+(.16*seam+.1*(cityNoise(floor(vec2(b,a)))-.5))*(1.-smoothstep(.005,.04,pixel));
    }
    #ifdef GRAFENBERG_RELIEF
    if(vLightUV.z>.5){
      // In the distance the original photograph resolves the openings
      // again. The light mask already uses the same measured coordinates.
      base=mix(base,photo,smoothstep(${reliefDistance - 95}.,${reliefDistance - 60}.,length(vViewPosition)));
      return;
    }
    #endif
    if(floors<.5)return;
    base*=.67+.33*smoothstep(.02,.2,uv.y);
    base*=.64+.36*smoothstep(.0,.13,abs(uv.y-floors));
    if(uv.y<.09){base=mix(base,vec3(.175,.145,.12),.66);return;}
    if(uv.y>=floors)return;
    // Vary divisions by facade, never by triangle or by pane.
    bool wide=style>.72;
    bool single=style<.18;
    vec2 extent=vec2(single?.159:(wide?.302:.218),.227+.045*fract(seed*.237));
    if(style>.34 && style<.65 && floors>2.5){
      float trim=cityBand(fract(uv.y+.53)-.5,.021,stepSize.y);
      base*=1.-.17*trim*detail;
    }
    vec2 edge=abs(q)-extent;
    vec2 aa=clamp(stepSize*.6,.001,.12);
    vec2 outside=smoothstep(-aa,aa,edge);
    float pane=(1.-outside.x)*(1.-outside.y);
    vec2 rim=smoothstep(-aa,aa,edge-.029);
    vec3 trim=style>.62 && !brick ? vec3(.108,.113,.11) : vec3(.795,.76,.675);
    base=mix(base,trim,(1.-rim.x)*(1.-rim.y));
    float sill=cityBand(q.y+extent.y+.037,.016,aa.y)*cityBand(q.x,extent.x+.048,aa.x);
    base=mix(base,trim*.7,sill);
    if(pane<.001)return;
    vec3 view=normalize(vViewPosition);
    vec3 eye=transformDirectionByInverseViewMatrix(view,viewMatrix);
    vec3 outward=transformNormalByInverseViewMatrix(normal,viewMatrix);
    float facing=clamp(dot(view,normal),.025,1.);
    vec3 ray=vec3(-dot(vec3(outward.z,0.,-outward.x),eye),-eye.y*.89,facing);
    vec3 interior=vec3(.056,.067,.078);
    if(detail>0.)interior=mix(interior,cityRoom(q/extent*vec2(1.31,1.08),ray,room,false,detail),detail);
    float bar=wide?cityBand(abs(q.x)-.108,.008,aa.x):cityBand(q.x,.009,aa.x);
    if(single)bar=0.;
    if(style<.5 || style>.84)bar=max(bar,cityBand(q.y-.119,.01,aa.y));
    float mask=pane*(1.-bar);
    float shade=.55+.45*smoothstep(.0,.073,min(extent.y-q.y,extent.x-abs(q.x)));
    base=mix(base,interior*shade,mask);
    glow+=mask*(cityReflection(reflect(-eye,outward),room,pow(1.-facing,3.),false)*(districtDusk?.14:.74));
    if(districtDusk && room>.68)glow+=mask*vec3(.96,.53,.26)*(.19+interior*1.65);
  }
`

export function elevations(material: MeshLambertMaterial, dusk: Uniform<boolean>) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.districtDusk = dusk
    if (shader.uniforms.uWindows)
      shader.fragmentShader = '#define GRAFENBERG_RELIEF\n' + shader.fragmentShader
    const varying = 'varying vec4 vCourse; varying vec3 vPoint;\n'
    shader.vertexShader =
      varying +
      'attribute vec4 courses;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vPoint=position;vCourse=vec4(courses.xy/128.,courses.zw);',
      )
    shader.fragmentShader =
      varying +
      'uniform bool districtDusk;\n' +
      shader.fragmentShader
        .replace('void main() {', fragment + '\nvoid main() {')
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nlocalSurface(diffuseColor.rgb,totalEmissiveRadiance,normal);',
        )
  }
}
