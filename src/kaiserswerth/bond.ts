import { DataTexture, type MeshStandardMaterial, NearestFilter, RepeatWrapping } from 'three'

/** Stone courses are 40 cm high on average throughout the palace. */
export const course = 0.4
/** Mean stone lengths in metres: broken basalt and dressed trachyte. */
export const lengths = { drums: 0.46, ashlar: 0.62 } as const
export type Bond = keyof typeof lengths
/** Half a mortar joint between two basalt stones. Wider wedges of mortar only
 * show where the broken corners of neighbouring stones leave a gap. */
export const joint = 0.009
const size = 64

// Joint position, tone and tilt of every stone. The shader and the raised
// stones beside the path read the same bytes, so both agree on each joint.
const table = (() => {
  const data = new Uint8Array(4 * size * size)
  let seed = 1193
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  return data
})()

const wrap = (i: number) => ((i % size) + size) % size

/** Four fixed random values from 0 to 1 for a stone. */
export function chance(i: number, row: number) {
  const k = 4 * (wrap(row) * size + wrap(i))
  return [0, 1, 2, 3].map((c) => table[k + c] / 255)
}

const fract = (v: number) => v - Math.floor(v)

/** Position in metres of the joint to the left of stone i. Trachyte alternates
 * by half a block, broken basalt never repeats its offset from row to row. */
export function jointAt(bond: Bond, i: number, row: number) {
  const stagger = bond === 'drums' ? fract(row * 0.382) : 0.5 * (((row % 2) + 2) % 2)
  return (i + (chance(i, row)[0] - 0.5) * 0.5 - stagger) * lengths[bond]
}

/** Bed joints of the basalt wander by a few centimetres. Those that meet the
 * ground or the pale band stay level. */
export function bedAt(row: number, x: number) {
  if (row === 0 || row === 6 || row === 10) return row * course
  return (
    row * course +
    0.03 * Math.sin(row * 2.4) +
    0.022 * Math.sin(x * 1.9 + row * 2.7) +
    0.014 * Math.sin(x * 4.3 + row * 5.1)
  )
}

type Point = [number, number]
/** Outline of a broken basalt stone with eight corners, counter-clockwise from
 * the lower left. Every fourth place holds two flat stones instead of one. */
export function basaltStones(i: number, row: number) {
  const dice = chance(i, row),
    next = chance(i + 1, row),
    chips = chance(i + 23, row + 31)
  const left = (t: number) => jointAt('drums', i, row) + (dice[1] - 0.5) * 0.22 * t
  const right = (t: number) => jointAt('drums', i + 1, row) + (next[1] - 0.5) * 0.22 * t
  const split = dice[3] < 0.28
  const middle = (chips[0] - 0.5) * 0.3
  return (split ? [0, 1] : [0]).map((part) => {
    const from = split && part ? middle : -0.5,
      to = split && !part ? middle : 0.5
    const at = (side: (t: number) => number, t: number, inward: number): Point => {
      const x = side(t) + inward * joint
      const y =
        t === -0.5
          ? bedAt(row, x) + joint
          : t === 0.5
            ? bedAt(row + 1, x) - joint
            : (row + 0.5 + t) * course + (part ? joint : -joint)
      return [x, y]
    }
    const quad = [at(left, from, 1), at(right, from, -1), at(right, to, -1), at(left, to, 1)]
    const outline = quad.flatMap((p, k): Point[] => {
      const cut = Math.max(0.012, chip(chips[k], split) - 0.586 * joint)
      const towards = (q: Point): Point => {
        const f = Math.min(0.45, cut / Math.hypot(q[0] - p[0], q[1] - p[1]))
        return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]
      }
      return [towards(quad[(k + 3) % 4]), towards(quad[(k + 1) % 4])]
    })
    return { quad, outline }
  })
}

/** Size of a broken corner in metres. */
const chip = (dice: number, split: boolean) => (split ? 0.6 : 1) * (0.05 + 0.13 * dice)

/** The joint closest to a desired edge keeps a toothed quoin free of slivers. */
export function snap(bond: Bond, x: number, row: number) {
  const near = Math.round(x / lengths[bond])
  let best = Infinity
  for (let i = near - 2; i <= near + 3; i++) {
    const at = jointAt(bond, i, row)
    if (Math.abs(at - x) < Math.abs(best - x)) best = at
  }
  return best
}

/** Stones of a course that lie completely between two positions. */
export function between(bond: Bond, from: number, to: number, row: number) {
  const stones: { left: number; right: number; i: number }[] = []
  for (let i = Math.floor(from / lengths[bond]) - 1; ; i++) {
    const left = jointAt(bond, i, row),
      right = jointAt(bond, i + 1, row)
    if (right > to) return stones
    if (left >= from) stones.push({ left, right, i })
  }
}

function bondMap() {
  const map = new DataTexture(table, size, size)
  map.wrapS = map.wrapT = RepeatWrapping
  map.minFilter = map.magFilter = NearestFilter
  map.needsUpdate = true
  return map
}

/** Declarations. UVs of both palace finishes are metres along and up the wall. */
const header = /* glsl */ `
  uniform sampler2D bonds;
  vec3 stoneRelief = vec3(0.);

  vec4 stoneDice(float i, float row) {
    return texture2D(bonds, (vec2(i,row)+.5)/${size}.);
  }

  float basaltBed(float row, float x) {
    if (row == 0. || row == 6. || row == 10.) return row*${course};
    return row*${course} + .03*sin(row*2.4) + .022*sin(x*1.9+row*2.7) + .014*sin(x*4.3+row*5.1);
  }

  // Part of a pixel of the given width that falls on mortar, whose edges lie
  // at -far and +near. A joint thinner than the pixel fades, it never widens.
  float mortarShare(float d, float near, float far, float wide) {
    float w = max(wide,.008);
    return clamp(min(d+.5*w,near)-max(d-.5*w,-far), 0., w)/w;
  }

  // The footprint is kept apart along and up the wall. At a grazing angle the
  // upright joints melt together long before the courses do.
  vec3 palaceStone(vec3 paint, vec2 p, vec2 footprint, bool dressed) {
    float len = dressed ? ${lengths.ashlar} : ${lengths.drums};
    float row = floor(p.y/${course});
    if (!dressed) {
      if (p.y < basaltBed(row,p.x)) row -= 1.;
      else if (p.y > basaltBed(row+1.,p.x)) row += 1.;
    }
    float t = p.y/${course}-row-.5;
    float lean = dressed ? 0. : .22*t;
    float stagger = dressed ? .5*mod(row,2.) : fract(row*.382);
    float i = floor(p.x/len + stagger);
    vec4 dice = stoneDice(i,row), next = stoneDice(i+1.,row);
    float a = (i+(dice.r-.5)*.5-stagger)*len + (dice.g-.5)*lean;
    float b = (i+1.+(next.r-.5)*.5-stagger)*len + (next.g-.5)*lean;
    if (p.x < a) {
      i -= 1.; b = a; dice = stoneDice(i,row);
      a = (i+(dice.r-.5)*.5-stagger)*len + (dice.g-.5)*lean;
    } else if (p.x > b) {
      i += 1.; a = b; dice = next; next = stoneDice(i+1.,row);
      b = (i+1.+(next.r-.5)*.5-stagger)*len + (next.g-.5)*lean;
    }
    vec4 chips = stoneDice(i+23.,row+31.);
    float low = dressed ? row*${course} : basaltBed(row,p.x);
    float high = dressed ? (row+1.)*${course} : basaltBed(row+1.,p.x);
    // Some places hold two flat stones instead of one.
    bool split = dice.a < (dressed ? .3 : .28);
    float tone = dice.b;
    if (split) {
      float level = (chips.r-.5)*.3;
      if (t > level) { low = (row+.5+level)*${course}; tone = fract(tone+.41); }
      else high = (row+.5+level)*${course};
    }

    // Four scales of weathering from 2 cm grit to stains metres wide,
    // spread to the full range from 0 to 1 around a mean of one half.
    vec4 weather = vec4(texture2D(courses, p*vec2(.37,.31)).a,
      texture2D(courses, p.yx*vec2(.83,.71)+.37).a,
      texture2D(courses, p*vec2(.043,.029)).a,
      texture2D(courses, p*vec2(.097,.017)).a);
    weather = clamp(.5+2.3*(weather-.482),0.,1.);
    float grain = weather.x, grit = weather.y, wash = weather.z, streak = weather.w;

    // Distance to the nearest joint or broken corner in metres.
    float across = min(p.x-a,b-p.x), upward = min(p.y-low,high-p.y);
    vec2 lower = p.x-a < b-p.x ? chips.ra : chips.gb;
    float chip = p.y-low < high-p.y ? lower.x : lower.y;
    chip = dressed ? .034*chip*chip : (split ? .6 : 1.)*(.05+.13*chip);
    float corner = .707*(across+upward-chip);
    float gap = (dressed ? .004 : ${joint}) + (dressed ? .007*(grain-.5) : .015*(grit-.5));
    float side = min(across,upward);
    bool wedge = corner < side;
    float edge = min(side,corner) - gap;
    float wide = wedge ? .7*(footprint.x+footprint.y) : across < upward ? footprint.x : footprint.y;
    float stone = 1. - mortarShare(edge+gap, gap, wedge ? .06 : gap, wide);
    // Upright joints and single stones fade out before a pixel spans half of
    // one, the courses later. Otherwise they flicker in passing.
    vec2 blur = smoothstep(vec2(.05,.03), vec2(.2,.12), footprint);
    float bed = 1. - mortarShare(upward, gap, gap, footprint.y);
    stone = mix(stone, (dressed ? .985 : .82)*bed, blur.x);
    stone = mix(stone, dressed ? .965 : .78, blur.y);
    float merge = max(blur.x,blur.y);
    tone = mix(tone,.5,merge);
    float rare = mix(chips.g,.5,merge);
    // Shading within a few centimetres of a joint goes first.
    float fine = smoothstep(.015,.06,wide);
    float worn = mix(smoothstep(0.,.05,edge),.8,fine);

    vec3 head, lime;
    if (dressed) {
      // Trachyte weathers across its joints: rain keeps some of it pale, the
      // rest turns grey, ochre or black. Single blocks differ only slightly.
      head = paint * (.78+.44*tone) * (.76+.48*grain) * (.6+.8*wash);
      head *= rare < .1 ? .62 : 1.;
      head *= mix(vec3(1.), vec3(1.,.9,.72), smoothstep(.5,.9,.7*streak+.3*tone));
      head *= 1. - .42*smoothstep(.6,1.,grit);
      head *= .8 + .2*worn;
      lime = vec3(.105,.096,.078) * (.4+1.2*wash);
    } else {
      head = paint * (.6+.8*tone) * (.52+.96*grain) * (.48+1.04*grit);
      // Brown stones come in patches, a few single ones are bleached.
      head *= mix(vec3(1.), vec3(1.34,1.11,.9), smoothstep(.55,.9,.7*wash+.3*tone));
      head *= rare > .9 ? 1.7 : 1.;
      head *= .62 + .38*worn;
      // Mortar lies deep in narrow joints and only sees the sky in the wedges.
      lime = vec3(.2,.186,.155) * (.45+.7*grain+.4*grit);
      lime *= mix(.4+.6*smoothstep(0.,.035,-edge), .64, fine);
      lime = mix(lime, vec3(.06,.064,.03), .65*smoothstep(.4,.75,.6*wash+.4*grain));
    }
    vec3 colour = mix(lime,head,stone);

    // Rain and soot below the coping, ochre lichen higher up, a damp foot.
    colour *= .66 + .68*streak;
    float bloom = smoothstep(.55,.95,.62*wash+.38*grain) * smoothstep(7.6,11.4,p.y);
    colour = mix(colour, vec3(.2,.13,.036)*(.5+grain), (dressed ? .72 : .4)*bloom);
    float crown = smoothstep(10.4,13.2,p.y+1.3*(wash-.5));
    colour = mix(colour, vec3(.1,.083,.056)*(.4+1.2*grain), .62*crown);
    float damp = 1.-smoothstep(.05,1.15,p.y+.7*(wash-.5));
    colour *= mix(vec3(1.), vec3(.56,.64,.42), damp);

    // Broken basalt is rough all over. Dressed blocks are only pitted.
    vec2 slope = (dressed ? .07 : .3)*(dice.ba-.5)
      + (dressed ? .13 : .42)*(vec2(grain,grit)-.5);
    stoneRelief = vec3(slope*stone*(1.-merge), 1.);
    return colour;
  }
`

/** Tilt the flat wall normal along the two wall directions in view space. */
const tilt = /* glsl */ `
  if (stoneRelief.z > .5) {
    vec3 wallX = dFdx(-vViewPosition), wallY = dFdy(-vViewPosition);
    float area = stepX.x*stepY.y - stepX.y*stepY.x;
    if (abs(area) > 1e-12) {
      vec3 along = normalize((wallX*stepY.y - wallY*stepX.y)/area);
      vec3 upward = normalize((wallY*stepX.x - wallX*stepY.x)/area);
      normal = normalize(normal - along*stoneRelief.x - upward*stoneRelief.y);
    }
  }
`

/** Extend only the old-town instance of the shared masonry shader. Pixels of
 * every other surface skip the branch and keep their appearance. */
export function palaceMasonry(material: MeshStandardMaterial) {
  const map = bondMap()
  const masonry = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    masonry.call(this, shader, renderer)
    shader.uniforms.bonds = { value: map }
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform sampler2D courses;', '$&\n' + header)
      .replace(
        'float kind = vMasonry.z;',
        `$&
      vec2 stepX = dFdx(vMasonry.xy), stepY = dFdy(vMasonry.xy);
      if (kind > 4.5) {
        vec2 footprint = abs(stepX)+abs(stepY);
        diffuseColor.rgb = palaceStone(diffuseColor.rgb, vMasonry.xy, footprint, kind > 5.5);
      }`,
      )
      .replace('#include <normal_fragment_maps>', '$&\n' + tilt)
      // The two new finishes lie above glass, which keeps its reflection.
      .replace('if (vMasonry.z > 3.5) {', 'if (vMasonry.z > 3.5 && vMasonry.z < 4.5) {')
  }
  return map
}
