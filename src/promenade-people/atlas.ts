import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three'
import type { Print } from './loft'

// Linear RGB modulates the cloth/skin. A is the coverage of the second yarn
// on a shirt, or of absolute colours (sclera, pupil, glint) on the face.
// The first texel stays neutral for unprinted parts and the distant LOD.
const size = 512
export const shirtPrint: Print = (u, y) => [(8 + 496 * u) / size, (265 + 430 * y) / size]
export const hairPrint: Print = (u, y) => [(7 + (y - 0.52) * 166) / size, (14 + 222 * u) / size]
export const facePrint: Print = (u, y, x = 0) => [
  (u > 0.5 ? 498 : 254 + x * 2200) / size,
  (12 + 1050 * (y - 0.53)) / size,
]

// Outside the classic atlas, U measures turns and V follows bind height.
// V bands 0–3 identify tops. Straps and sleeves use the plain knit at
// 5 and 6. The mirrored legs cross from 7 to 8 at the waist.
export const sportsPrint =
  (cut: number, offset = 0): Print =>
  (u, y) => [2 + u + offset, cut + y]

const sat = (n: number) => Math.min(1, Math.max(0, n))
const falloff = (n: number) => Math.max(0, 1 - n * n) ** 2

function paintAtlas() {
  const pixels = new Uint8Array(size * size * 4)
  function paint(i: number, r: number, g = r, b = r, a = 0) {
    pixels[i] = Math.round(sat(r) * 255)
    pixels[i + 1] = Math.round(sat(g) * 255)
    pixels[i + 2] = Math.round(sat(b) * 255)
    pixels[i + 3] = Math.round(sat(a) * 255)
  }
  for (let i = 0; i < pixels.length; i += 4) paint(i, 1)

  // A narrow strip to the left of the face stores hair along the vertical
  // axis of the map. Swept ridges converge as the cross-sections contract.
  for (let col = 3; col < 60; col++) {
    for (let row = 8; row < 243; row++) {
      const along = col / 54
      const angle = ((row - 14) * 2 * Math.PI) / 222
      const sweep = angle + 0.14 * Math.sin(angle * 5 + along * 3.1) + along * 0.49
      const light =
        0.82 +
        0.094 * Math.cos(21 * sweep) +
        0.076 * Math.sin(53 * sweep + 1.6) +
        0.05 * Math.cos(87 * sweep)
      paint((row * size + col) * 4, light)
    }
  }

  // Coordinates on the unwrapped facial arc in mm. Keep the fine eyelid,
  // soft creases and catchlight in one filtered sample at riding distance.
  for (let col = 68; col <= 440; col++) {
    const x = (col + 0.5 - 254) / 2.2
    const u = Math.abs(x)
    const eye = u - 31.7
    for (let row = 19; row < 229; row++) {
      const i = 4 * (row * size + col)
      const y = 530 + (row - 11.5) / 1.05
      const lid = y - 653 - 0.044 * eye
      const cheek = falloff((u - 45) / 29) * falloff((y - 629) / 26)
      const socket = falloff(eye / 28) * falloff((lid - 3) / 23)
      const lip = y - 592 - Math.min(5, 0.008 * u * u)
      const mouth = falloff(u / 27)
      const warmth = 0.11 * cheek + 0.06 * mouth * falloff(lip / 9)
      const brow = (u - 32) / 23
      const arch = 671 + 0.22 * brow - 3.4 * brow * brow + 1.05 * Math.sin(x * 0.113)
      const root =
        falloff((y - arch) / (4.2 - 0.9 * brow + 0.38 * Math.sin(x * 4))) * sat(6 - 6 * brow * brow)
      const shade =
        1 -
        0.27 * socket -
        0.06 * cheek -
        0.46 * falloff((u - 10) / 5.2) * falloff((y - 618 - 0.18 * (u - 9)) / 2.7) -
        0.14 * falloff((u - 15) / 4) * falloff((y - 622) / 7) -
        0.12 * falloff(u / 15) * falloff((y - 578) / 5) -
        0.16 * falloff((u - 5) / 4) * falloff((y - 605) / 8) -
        0.21 * falloff((u - 22) / 4) * falloff(lip / 5) -
        0.12 * falloff((lid + 7) / 3) * falloff(eye / 17) -
        0.24 * falloff((lid - 7 + 0.024 * eye ** 2) / 1.9) * falloff(eye / 17)
      const lipBody = sat((1 - (u / 23) ** 2) * 1.6) * falloff((lip - 0.6) / (7.7 + Math.sin(u * 0.48)))
      const crease = 0.57 * falloff((lip + 0.67 * Math.cos(u * 0.37)) / 1.85) * sat((24 - u) / 5)
      const tone = shade * (1 - 0.91 * root) * (1 - crease)
      paint(
        i,
        tone * (1 - 0.28 * lipBody),
        tone * (1 - 0.47 * lipBody) - warmth,
        tone * (1 - 0.44 * lipBody) - 0.6 * warmth,
      )
      const opening = 1 - (eye / 14.3) ** 2
      if (opening <= 0) continue
      const top = 4.6 * opening * (1 - 0.014 * eye)
      const bottom = -3.4 * opening
      if (lid > bottom && lid < top) {
        const white = 0.29 + 0.16 * opening - 0.14 * sat(lid / 3)
        const iris = Math.hypot(eye + 0.65, lid - 0.63)
        if (iris > 5.3) paint(i, white, white * 0.93, white * 0.88, 0.49)
        else if (iris < 2.45 || iris > 4.65) paint(i, 0.013, 0.01, 0.01, 0.12)
        else paint(i, 0.097, 0.066, 0.042, 0.22)
        if (Math.hypot(x - Math.sign(x) * 31.05 - 1.5, lid - 1.8) < 1.02)
          paint(i, 0.92, 0.86, 0.78, 0.56)
      }
      if (Math.abs(lid - top) < 1.06) paint(i, 0.077, 0.055, 0.046)
      if (Math.abs(lid - bottom) < 0.52) paint(i, 0.58, 0.41, 0.32)
    }
  }

  // Knit grain, raglan seams, a two-tone yoke and a small river motif.
  // Continuous at the side seam. Vary contrast independently for each look.
  let seed = 127
  for (let col = 0; col < size; col++) {
    const u = (col + 0.5 - 8) / 496
    const front = Math.abs(u - 0.25)
    const side = Math.abs(u * 2 - Math.round(u * 2)) / 2
    for (let row = 256; row < size; row++) {
      const y = (row + 0.5 - 265) / 430
      seed = (Math.imul(1664525, seed) + 1013904223) | 0
      const seam = side - (0.023 + 0.57 * Math.max(0, y - 0.36))
      const pull = falloff((y - 0.15) / 0.108) * (1 - 0.7 * side)
      const wrinkle = Math.sin(164 * y + 5 * Math.sin(u * 25 + y * 8) + u * 58)
      const yoke = y - 0.36 - 0.04 * side - 0.021 * Math.cos(u * 12.566)
      let shade =
        0.96 +
        seed * 1.7e-11 +
        0.018 * (col % 2) -
        0.29 * falloff(seam / 0.0035) -
        0.16 * falloff((seam - 0.008) / 0.002) -
        0.12 * pull * (wrinkle + 1) -
        0.29 * falloff(side / 0.055)
      let ink = 0.37 * sat((yoke - 0.018) * 400) + 0.96 * sat(2 - Math.abs(yoke - 0.0035) * 430)
      if (seam < 0) ink = 0.1
      const wave = 2.45 - Math.abs(y - 0.413 - 0.006 * Math.sin((u - 0.25) * 160)) * 430
      if (front < 0.022 && wave > 0) {
        ink += (1 - ink) * sat(wave)
        shade = 1
      }
      paint((row * size + col) * 4, shade, shade, shade, ink)
    }
  }
  return pixels
}

/** Held only by the textures that show it, like the cuts of the tailor. */
let painted: WeakRef<ReturnType<typeof paintAtlas>> | undefined

/** Prints a texture. All of them share the pixels, but each has a source and graphics memory of its own. */
export function makeAtlas(map = new DataTexture()) {
  let data = painted?.deref()
  if (!data) {
    data = paintAtlas()
    painted = new WeakRef(data)
  }
  map.image = { data, width: size, height: size }
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

// Animate the painted eyelids and lip corners in the same millimetre space
// used by the painter. UV (0,0), hair and shirts are outside the face area.
export const printFragment = /* glsl */ `
  vec2 sampleUv = vMapUv;
  vec2 mm = (vMapUv * 512.0 - vec2(254.,12.)) / vec2(2.2,1.05) + vec2(0.,530.);
  float x = abs(mm.x);
  float lash = 0.0;
  if (x < 62.0 && mm.y > 572.0 && mm.y < 695.0) {
    float mouth = smoothstep(4.,22.,x)*(1.-smoothstep(22.,31.,x))*(1.-smoothstep(5.,14.,abs(mm.y-592.)));
    sampleUv.y -= vExpression.y * mouth * 0.008;
    float eye = (x - 31.7) / 14.3;
    float slit = max(0., 1.-eye*eye);
    float edge = 653. + 0.63 * eye + slit * (4.6 - 8.3 * vExpression.x);
    float lowerLid = smoothstep(0.,0.3,vExpression.x) * (1.-smoothstep(0.9,1.,abs(eye)))
      * smoothstep(edge-0.6,edge+0.5,mm.y) * (1.-smoothstep(658.,662.,mm.y));
    sampleUv.y = mix(sampleUv.y,0.298 + (mm.y-edge)*0.00055,lowerLid);
    lash = vExpression.x*(1.-smoothstep(0.65,1.8,abs(mm.y-edge)))*smoothstep(0.,0.4,slit);
  }
  if (vMapUv.x > 1.) {
    float cut = floor(vMapUv.y);
    float u = vMapUv.x - 2.;
    float y = fract(vMapUv.y);
    // Filter the yarn and offset eyelets separately. Analytical weave
    // leaves every mip level of the portrait atlas intact.
    vec2 weave = vMapUv * vec2(cut < 4. ? 768. : 352., 830.);
    float footprint = length(fwidth(weave));
    vec2 grain = fract(floor(weave)*vec2(.1031,.11369));
    grain += dot(grain,grain.yx+19.19);
    float fleck = fract(grain.x*grain.y);
    float yarn = cos(3.14159*weave.x + 1.5708*weave.y);
    float shade = .98 + (.11*(fleck-.5) + .064*yarn)*(1.-smoothstep(.85,2.1,footprint));
    weave.x += 2.*floor(.25*weave.y);
    float eyelet = length(fract(.25*weave)-.5);
    float hole = mix(1.-smoothstep(.10,.24,eyelet),.09,smoothstep(1.,3.8,footprint));
    float ink = 0.;
    float glint = 0.;
    float px = max(.0009, .62*fwidth(vMapUv.y) + .32*fwidth(u));
    float detail = 1.-smoothstep(.003,.012,px);
    if (cut < 4.) {
      float across = fract(2.*u)*.5-.25;
      float side = abs(across);
      // Curved flatlock stitching follows the insets from hip to armhole.
      float inset = side - .181 + .023*smoothstep(.15,.32,y) + .099*max(0., y-.34);
      float panel = smoothstep(-px,px,inset);
      shade *= 1.-panel*(.15+.34*hole);
      shade *= 1.-detail*.34*(1.-smoothstep(.0008,.0016+px,abs(inset)));
      shade += detail*.074*(1.-smoothstep(.0004,.0014+px,abs(inset+.003)));
      ink = panel*.22;
      // The singlet sweeps across the chest, the tee carries a woven
      // border. The shell opens into a vented storm flap at the back.
      float line = y-.34 - .026*cos(across*12.56637);
      if (cut == 3.) line += .48*across;
      if (cut == 2.) line -= .065;
      float stripe = detail*(1.-smoothstep(.002,.003+px,abs(line)));
      float upper = smoothstep(.011-px,.011+px,line);
      float amount = cut == 1. ? .62 : cut == 3. ? .35 : .14;
      ink += (1.-panel)*(stripe*.84+amount*upper);
      shade *= 1. - (1.-panel)*(.18*stripe+(cut == 2. ? .16 : .078)*upper);
      if (cut == 2.) {
        if (u > .5) shade *= .74+.26*smoothstep(-.012,.003,line);
        else {
          // Paired slash pockets and the narrow tape along the centre zip.
          float welt = side-.133+.58*(y-.151);
          float lengthMask = 1.-smoothstep(.047,.052+px,abs(y-.151));
          shade *= 1.-.52*lengthMask*(1.-smoothstep(.003,.006+px,abs(welt)));
          shade *= .73+.27*smoothstep(.008,.015+px,side);
        }
      }
      if (cut == 3.) shade *= 1.-.28*hole*upper;
      // A twin river bend embroidered on the left chest and a nape tab.
      vec2 mark = vec2(u-.325,y-.404);
      float river = abs(abs(mark.y-.0038*sin(169.*mark.x))-.0037);
      glint = (1.-smoothstep(.0012,.0019+px,river))*(1.-smoothstep(.016,.017+px,abs(mark.x)));
      glint += (1.-smoothstep(.003,.004+px,abs(u-.75)))*(1.-smoothstep(.013,.014+px,abs(y-.447)));
      glint *= detail;
    } else if (cut >= 7.) {
      // The seam curves slightly forward of the leg, at the hip.
      float h = vMapUv.y-8.;
      float lateral = abs(fract(u+.5)-.5);
      float seam = lateral-.078-.023*smoothstep(-.24,-.11,h)+.033*smoothstep(-.099,-.057,h);
      shade *= .82+.18*smoothstep(-px,px,seam);
      shade *= 1.-.35*detail*(1.-smoothstep(.001,.004+px,abs(seam)));
      glint = .48*detail*(1.-smoothstep(.004,.006+px,abs(h+.157)))*(1.-smoothstep(.031,.035+px,lateral));
    }
    vec3 dyed = mix(vColor.rgb,vInk,min(1.,ink))*shade;
    vec3 thread = mix(vec3(.76,.78,.74),vec3(.11,.14,.18),smoothstep(.44,.67,dyed.g));
    float grazing = 1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
    diffuseColor.rgb *= mix(dyed,thread,glint*.82) + .039*grazing*grazing;
  } else {
    vec4 printInk = texture2D(map, sampleUv, -0.75);
    diffuseColor.rgb *= printInk.rgb * mix(vColor.rgb, vInk, printInk.a)*(1.-0.87*lash);
  }
`
