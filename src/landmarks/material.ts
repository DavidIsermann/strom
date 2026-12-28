import { MeshStandardMaterial, type Uniform } from 'three'
import { bond, wall } from './geometry'

const float = (value: number) => value.toFixed(5)

// Sandstone from Cotta: slabs in running bond with fine open joints, warm iron
// bands and grey clay streaks. All of it fades before it falls below a pixel.
const stone = `
float grit(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9731.7); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f * (3. - 2. * f);
  return mix(mix(grit(i), grit(i + vec2(1., 0.)), f.x),
             mix(grit(i + vec2(0., 1.)), grit(i + 1.), f.x), f.y);
}
vec3 sandstone(vec2 q, vec2 pixel) {
  vec2 size = vec2(${float(bond.length)}, ${float(bond.height)});
  vec2 cell = (q - vec2(0., ${float(wall.shift + bond.datum)})) / size;
  cell.x += .5 * mod(floor(cell.y), 2.);
  vec2 id = floor(cell), at = fract(cell);
  vec2 edge = min(at, 1. - at) * size;
  vec2 soft = max(pixel, vec2(.003));
  vec2 gap = (1. - smoothstep(vec2(.004), .004 + soft, edge)) * min(vec2(1.), .012 / soft);
  float joint = max(gap.x, gap.y);
  float close = 1. - smoothstep(.012, .05, max(pixel.x, pixel.y));
  float tone = grit(id);
  // Bedding planes run nearly level and differ from slab to slab.
  float bed = cloud(vec2(q.x * 1.3 + tone * 37., q.y * 17. + 5. * tone));
  float pores = cloud(q * 31.) - .5;
  vec3 tint = mix(vec3(.94, .97, 1.01), vec3(1.05, .99, .9), grit(id + 7.3));
  tint *= .92 + .15 * tone;
  tint *= 1. + close * (.15 * (bed - .5) + .06 * pores);
  // The eased upper arris catches the sky, the lower one is in its own shade.
  float arris = at.y * size.y;
  tint *= 1. + close * (.09 * smoothstep(size.y - .035, size.y - .012, arris)
                      - .13 * (1. - smoothstep(.008, .034, arris)));
  return tint * (1. - .62 * joint);
}
`

// Keep Three's lighting, shadow, fog and ACES pipeline. Only the response of
// glass and folded steel to the horizon is synthetic (no environment texture).
export function architectureMaterial(dusk: Uniform<boolean>) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .74 })
  material.name = 'Rheinufer · Stein, Glas und Metall'
  material.onBeforeCompile = shader => {
    shader.uniforms.uDusk = dusk
    const varyings = 'varying float vSurface; varying float vLamp; varying vec3 vSite; varying vec2 vPanel;\n'
    shader.vertexShader = 'attribute float surface;\n' + varyings + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vSurface = floor(surface + .5);
       vLamp = 4. * (surface - vSurface);
       vSite = position;
       vPanel = uv;`,
    )
    shader.fragmentShader = 'uniform bool uDusk;\n' + varyings + stone + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `vec3 p = vSite;
       float dist = length(vViewPosition);
       // Slight ambient occlusion above the plinth.
       bool parliament = vSurface > 7.5;
       outgoingLight *= parliament ? mix(.8, 1., smoothstep(-2.6, .6, p.y))
                                   : mix(.64, 1., smoothstep(-.3, 3.4, p.y));
       // Derivatives have to be taken outside the branches.
       vec2 wallPixel = fwidth(vPanel) / ${float(wall.scale)};
       bool ashlar = parliament && vSurface < 8.5;
       if (ashlar) {
         outgoingLight *= sandstone(vPanel / ${float(wall.scale)}, wallPixel);
       } else if (vSurface > 6.5 && !parliament) {
         // Marks of the climbing formwork, spaced 2.5 m up the shaft.
         float joint = abs(fract((p.y - 8.65) * .4 + .5) - .5);
         float seam = 1. - smoothstep(.004, .014, joint);
         float grain = sin(p.y * 1.7 + p.x * 2.5) * sin(p.z * 11.7 - p.y * 8.4);
         outgoingLight *= 1. + (.024 * grain - .2 * seam) * (1. - smoothstep(90., 260., dist));
       } else if ((vSurface > .5 && vSurface < 2.5) || vSurface > 4.5) {
         vec3 ray = transformDirectionByInverseViewMatrix(-normalize(vViewPosition), viewMatrix);
         vec3 n = transformDirectionByInverseViewMatrix(normal, viewMatrix);
         bool steel = vSurface > 1.5 && vSurface < 2.5;
         float edge = 1. - abs(dot(ray, n));
         if (steel) {
           // Oil-canning of the thin, bolted stainless sheets on Haus B.
           vec2 sheet = vec2(p.x + p.z * .83, p.y) * vec2(1.15, .81);
           vec2 bend = sin(sheet * 3.14 + sheet.yx * 1.08) * cos(sheet.yx * 1.31);
           n = normalize(n + vec3(.08 * bend.x, .052 * bend.y, -.06 * bend.x));
         }
         vec3 r = reflect(ray, n);
         float sunset = pow(max(0., dot(r, normalize(vec3(-1., .17, .24)))), 10.);
         vec3 sky = mix(vec3(.86, .72, .58), vec3(.18, .38, .64), smoothstep(.02, .64, r.y));
         sky += sunset * vec3(1.3, .64, .21);
         float bank = .022 + .013 * sin(r.z * 57. + r.x * 47.);
         vec3 reflection = mix(vec3(.055,.078,.115), sky, smoothstep(bank - .095, bank + .12, r.y));
         if (uDusk) reflection *= vec3(.274,.346,.554);
         if (steel) {
           outgoingLight = outgoingLight * .12 + reflection * .92;
         } else if (vSurface > 9.5) {
           // Dark architectural bronze with a dull sheen at a glancing angle.
           outgoingLight = outgoingLight * .88 + reflection * vec3(.07,.06,.046) * (.35 + edge * edge);
         } else if (parliament) {
           // Coated double glazing. The room behind only shows face on.
           float coat = .13 + .8 * pow(edge, 4.);
           float reveal = smoothstep(0., .09, 1. - vPanel.y) * smoothstep(0., .05, min(vPanel.x, 1. - vPanel.x));
           outgoingLight *= (.5 + .25 * vPanel.y) * (.55 + .45 * reveal);
           if (uDusk) outgoingLight += vec3(1.,.557,.248) * max(vLamp, 0.) * (.5 + .5 * vPanel.y) * (1. - .6 * edge * edge);
           outgoingLight = mix(outgoingLight, reflection * vec3(.62,.8,1.), coat * (.7 + .3 * reveal));
         } else {
           outgoingLight = outgoingLight * .32 + reflection * vec3(.14,.235,.31) * (.55 + edge * edge);
           if (vSurface > 5.5) {
             // Different heights of the blinds behind the Stadttor double skin.
             float storey = p.y < 56. ? p.y / 3.5 : 16. + (p.y - 56.) / 4.9;
             float bay = floor((p.x * .63 + p.z) / (uDusk ? 8.3 : 2.5));
             float shade = fract(sin(bay * 7. + floor(storey) * 67.) * 117.);
             outgoingLight *= .69 + .5 * shade;
             outgoingLight += vec3(.08,.063,.043) * step(.93 - .56 * shade, fract(storey)) * shade;
             if (uDusk && abs(n.y) < .5) {
               float lit = smoothstep(.67,.87,shade) * (.44 + .56*fract(storey));
               outgoingLight += vec3(.36,.237,.131) * lit * (1.-.44*edge) * (1.-smoothstep(600.,1350.,dist));
             }
           } else if (vSurface > 4.5) {
             vec2 border = min(vPanel, 1. - vPanel);
             float frame = min(min(border.x, border.y), abs(vPanel.x - .5) * 1.7);
             float nearView = 1. - smoothstep(90., 240., dist);
             outgoingLight *= .68 + .32 * smoothstep(.01,.19, border.y);
             if (uDusk) {
               float lamp = vLamp * (.49 + .56*vPanel.y) * (1.-.57*edge*edge);
               outgoingLight += vec3(1.,.557,.248) * lamp * (.7+.3*smoothstep(.0,.13,border.x));
             }
             outgoingLight = mix(outgoingLight, uDusk ? vec3(.053,.07,.092) : vec3(.23,.24,.23),
                                 nearView * (1. - smoothstep(.024, .044, frame)));
           }
         }
       } else if (vSurface > 2.5 && vSurface < 3.5 && dist < 160.) {
         vec2 cell = vec2((p.x + p.z) * 3.6, p.y * 9.);
         cell.x += .5 * mod(floor(cell.y), 2.);
         vec2 mortar = smoothstep(vec2(.38), vec2(.5), abs(fract(cell) - .5));
         float variation = fract(sin(dot(floor(cell), vec2(31.7, 17.3))) * 512.);
         outgoingLight *= 1. + (.19 * max(mortar.x, mortar.y) + .24 * variation - .16)
                             * (1. - smoothstep(25., 145., dist));
       } else if (vSurface > 3.5) {
         float power = uDusk ? (diffuseColor.b > diffuseColor.r ? .94 : 1.55) : 2.2;
         outgoingLight = outgoingLight * .22 + diffuseColor.rgb * power;
       }
       if (uDusk && (vSurface < 3.5 || ashlar || vSurface > 9.5)) {
         vec3 warm = vec3(1.,.49,.187);
         outgoingLight += warm * (max(vLamp,0.) + max(-vLamp,0.)*diffuseColor.rgb);
       }
       #include <opaque_fragment>`,
    )
  }
  return material
}
