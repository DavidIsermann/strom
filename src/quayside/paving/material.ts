import { MeshStandardMaterial } from 'three'
import { aggregate } from './aggregate'
import { ironRelief } from './iron'

const varyings = /* glsl */ `
  varying vec2 site;
  varying vec4 margins;
`

const helpers = /* glsl */ `
  uniform sampler2D casting;
  uniform sampler2D minerals;

  // Integrate a thin joint across the pixel instead of sampling a hard edge.
  float seal(float distanceToLine, float halfWidth, float pixel) {
    vec2 ends = clamp((vec2(halfWidth,-halfWidth)-distanceToLine) / pixel + .5, 0., 1.);
    return ends.x - ends.y;
  }
`

const surface = /* glsl */ `
  vec2 st = vMapUv;
  vec2 pixel = max(fwidth(st),vec2(.0001));
  float metres = length(vViewPosition);
  float nearWeight = 1.-smoothstep(6.,24.,metres);
  float middle = 1.-smoothstep(15.,60.,metres);

  // The mineral map stores chips, weathering, fines and hairline cracks.
  // Sample the continuous site coordinates, not four-metre mesh panels.
  const mat2 fine = mat2(.940,.342,-.342,.940);
  const mat2 coarse = mat2(.778,-.628,.628,.778);
  vec4 sand = texture2D(minerals, fine * site / 2.56);
  vec4 gritstone = texture2D(minerals, coarse * site / 7.27);
  vec2 slope = transpose(fine)*(sand.ba-128./255.)*.45
             + transpose(coarse)*(gritstone.ba-128./255.)*.21;
  vec4 chips = texture2D(map, mat2(.113,-.151,.151,.113) * site);
  vec4 mottles = texture2D(map, mat2(.036,.054,-.054,.036) * site);
  vec4 age = texture2D(map, vec2(.021,.013) * site);
  float grit = (sand.r-.49)*1.52 + (gritstone.r-.49)*.48 + (chips.r-.49)*.41;
  float dust = .50*(age.g-.5) + .38*(mottles.g-.5) + .22*(chips.g-.5);
  float broken = (sand.g-.5)*.032 + (chips.r-.48)*.017;
  float crack = chips.a * smoothstep(.49,.74,mottles.g+.22*(age.g-.5));
  // Pale chips and a few small deposits caught along the edges.
  float flecks = smoothstep(.708,.82,mottles.r) * smoothstep(.50,.73,chips.g);
  float deposit = smoothstep(.71,.81,mottles.r) * smoothstep(.55,.74,sand.g);
  float spot = smoothstep(.68,.79,gritstone.g) * smoothstep(.53,.73,chips.g);
  float scuff = smoothstep(.63,.77,mottles.g+.13*(chips.g-.5)) * (1.-smoothstep(.38,.60,age.g));

  // The paler apron by the steps and the old, flush asphalt pour that
  // meets it. The seal is interrupted where the surface has weathered.
  float joint = st.x + 1.17 + .39*sin(st.y*.057) + .05*(mottles.g-.5) + broken;
  float apron = 1.-smoothstep(-.095,.055,joint);
  float binder = seal(joint,.009,pixel.x) * smoothstep(.3,.63,age.g+.28*(chips.g-.5));
  float polish = smoothstep(.40,.81,.56*age.g+.44*mottles.g+.11*(sand.g-.5));
  float toe = min(margins.x,margins.y-.47);
  float wash = 1.-smoothstep(.06,.68,toe+.31*(mottles.g-.5)+broken);
  float contact = 1.-smoothstep(0.,.115,toe);
  float edge = seal(toe-.065+broken*.33,.013,pixel.x);

  // Irregular lengths of saw-cut reinstatement along the quay.
  float bay = floor((st.y+7.)/37.);
  vec3 seed = fract(vec3(.75487,.56984,.43164)*bay + vec3(.23,.09,.63));
  float across = st.x - (seed.x-.48)*6.8;
  float along = mod(st.y+7.,37.)-10.5-15.*seed.y + across*(seed.z-.45)*.13;
  vec2 d = abs(vec2(across,along))-vec2(1.05+seed.x*1.72,.47+.91*seed.z);
  float cut = max(d.x,d.y) + broken + (chips.g-.5)*.034;
  float width = d.x > d.y ? pixel.x : pixel.y;
  float laid = smoothstep(.08,.44,seed.z);
  float infill = (1.-smoothstep(-width,width,cut))*middle*laid;
  float tar = seal(cut,.012,width)*nearWeight*laid*(.52+.78*chips.g);

  float wear = middle*(dust+.12*apron+.09*wash-.09*polish-.11*scuff);
  float level = max(.19,1.+wear+grit*(1.+.20*wash)+.63*flecks-.24*spot);
  level *= 1.-deposit*(.39+.32*wash);
  level *= 1.-.49*crack-.43*binder-.54*edge;
  level *= 1.-.43*tar-(.10+.16*seed.x)*infill;
  vec3 colour = vec3(.096,.102,.107)*level;
  colour += vec3(.032,.015,.003)*deposit*(.28+wash);
  colour *= mix(vec3(1.),vec3(.95,.969,1.02),infill);
  colour += vec3(.011,.007,.002)*max(0.,(age.g-.35)+wash*.35);
  colour *= .47+.53*smoothstep(-1.3,.14,margins.x);
  colour *= 1.-.36*contact;
  float finish = .84 - nearWeight*(.145*polish+.115*scuff+.19*binder+.16*tar+.08*infill-.07*grit);
  float relief = .0015*(chips.g-.5) + .007*(mottles.g-.5) + .0014*deposit
               - .0025*crack - .002*binder - .003*tar - .004*edge;

  // A 760 mm casting, recessed in a roughly circular asphalt repair.
  // Compute gradients before entering the non-uniform branch.
  vec2 local = margins.zw;
  vec2 dx = dFdx(st)/.8, dy = dFdy(st)/.8;
  float radius = length(local);
  float iron = 0.;
  if (radius < .72 && middle > 0.) {
    float gap = radius - .38;
    float aa = min(.15,max(pixel.x,pixel.y));
    float collar = (1.-smoothstep(.06,.14,gap+broken*1.6+.1*(chips.g-.5))) * middle;
    float joint = seal(gap-.009,.012,aa)*middle;
    colour *= 1.-collar*.19-joint*.64;
    finish -= .08*collar;
    relief -= .003*joint;
    iron = (1.-smoothstep(-aa,aa,gap))*middle;
    float patina = textureGrad(casting,local/.8+.5,dx,dy).r;
    vec3 metal = vec3(.092,.087,.081)*(.04+.42*patina+1.23*patina*patina);
    colour = mix(colour,metal*(1.+grit*.38+.54*(chips.g-.5)),iron);
    finish = mix(finish,.87-.52*patina,iron);
    relief = mix(relief,.004*(patina-.60)-.001,iron);
    slope *= 1.-.85*iron;
  }
  diffuseColor.rgb *= colour;
`

const perturb = /* glsl */ `
  // Surface gradient in view space, with relief specified in metres.
  vec3 tx = cross(dFdy(-vViewPosition),normal);
  vec3 ty = cross(normal,dFdx(-vViewPosition));
  float det = dot(dFdx(-vViewPosition),tx);
  vec3 gradient = dFdx(relief)*tx + dFdy(relief)*ty;
  vec3 rockSlope = mat3(viewMatrix)*vec3(slope.x,0.,slope.y);
  normal = normalize(normal + nearWeight*(rockSlope-sign(det)*gradient/max(abs(det),1.e-7)));
`

export function wearingCourse() {
  const casting = ironRelief()
  const { bed, rock } = aggregate()
  const material = new MeshStandardMaterial({ map: bed })
  material.userData.roadLight = true
  material.name = 'Rheinwerft · Asphalt und Gusseisen'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.minerals = { value: rock }
    shader.uniforms.casting = { value: casting }
    shader.vertexShader =
      varyings +
      'attribute vec4 quay;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        site = position.xz;
        margins = quay;`,
      )
    shader.fragmentShader =
      varyings +
      helpers +
      shader.fragmentShader
        .replace('#include <map_fragment>', surface)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(finish,.33,1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = iron*.51;')
        .replace('#include <normal_fragment_maps>', perturb)
  }
  material.addEventListener('dispose', () => {
    casting.dispose()
    rock.dispose()
  })
  return material
}
