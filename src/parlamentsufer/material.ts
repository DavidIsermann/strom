import { MeshLambertMaterial, type Texture } from 'three'

const surface = /* glsl */ `
  int kind = int(bankFinish + .5);
  vec2 plan = bankPlan;
  // Sample before branching so every lookup keeps valid derivatives.
  vec4 broad = texture2D(rockMap, bankSite.xz * .021);
  vec4 middle = texture2D(rockMap, mat2(.17,.06,-.06,.17) * bankSite.xz + bankSite.y * .11);
  vec4 fine = texture2D(rockMap, plan * vec2(.83,.79));
  float pixel = max(length(dFdx(plan)), length(dFdy(plan)));
  float near = 1. - smoothstep(.03, .17, pixel);
  float wear = .55*broad.b + .45*middle.b;
  vec3 tone = vec3(1.);
  vec3 sod = mix(vec3(.079,.151,.049), vec3(.151,.161,.066), smoothstep(.34,.68,wear));
  sod *= .72 + .34*middle.a*near + .17*(1.-near) + .36*fine.b;
  if (kind == 1) {
    // Trodden, dry patches break up the lawn at two scales.
    float bare = smoothstep(.62,.79, .5*middle.b + .3*fine.b + .3*broad.b);
    tone = mix(sod, vec3(.176,.143,.093)*(.8+.4*fine.a), .55*bare);
  } else if (kind == 2) {
    // Dutch clinker in running bond across the walk, 21 x 10.5 cm.
    vec2 q = plan / vec2(.105,.21);
    q.y += .5*mod(floor(q.x),2.);
    vec2 cell = floor(q);
    float id = fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
    float joint = bankJoint(fract(q)*vec2(.105,.21), vec2(.105,.21), .005, pixel);
    tone = vec3(.221,.097,.064) * mix(1., .73+.5*id, near);
    tone = mix(tone, vec3(dot(tone,vec3(.3,.6,.1)))*1.25, .16+.42*smoothstep(.45,.75,wear));
    tone *= .84 + .3*fine.b;
    float moss = smoothstep(.5,.72,middle.b);
    tone = mix(tone, mix(vec3(.066,.056,.044),vec3(.058,.082,.032),moss), joint*.8);
  } else if (kind == 3) {
    // Sawn granite, cut every 1.25 m, with lichen and rain streaks.
    float slab = floor(plan.x/1.25);
    float id = fract(sin(slab*91.17)*4375.85);
    float cut = min(mod(plan.x,1.25), 1.25-mod(plan.x,1.25));
    float joint = (1.-smoothstep(.007,.007+pixel,cut)) * min(1.,.014/max(pixel,.001));
    tone = vec3(.292,.284,.262) * (.79+.17*id+.2*fine.b+.09*fine.a*near);
    tone = mix(tone, vec3(.196,.2,.142), .5*smoothstep(.52,.74,middle.b));
    tone = mix(tone, vec3(.058,.061,.041), joint*.85);
  } else if (kind == 4 || kind == 5) {
    bool wall = kind == 4;
    // Coursed greywacke in the wall, small setts on the sloping apron.
    float course = wall ? .27 : .17;
    float row = floor(plan.y/course);
    float shift = fract(sin(row*37.31)*917.3);
    float width = wall ? .34+.19*shift : .19;
    vec2 q = vec2(plan.x/width + shift*3.1, plan.y/course);
    vec2 cell = floor(q);
    float id = fract(sin(dot(cell,vec2(41.73,17.19)))*24634.63);
    float joint = bankJoint(fract(q)*vec2(width,course), vec2(width,course), wall?.011:.016, pixel);
    tone = mix(vec3(.128,.131,.13), vec3(.197,.172,.137), mix(.5,id,near));
    tone *= .7 + .55*fine.b + .12*fine.a*near;
    if (wall) {
      // Pale mineral runs under the coping, algae towards the foot.
      tone *= 1.+.34*smoothstep(.55,.8,middle.b)*(1.-smoothstep(.1,.7,plan.y));
      tone = mix(tone, vec3(.061,.079,.036), .5*smoothstep(.25,1.1,plan.y+.7*(wear-.5)));
      tone = mix(tone, vec3(.052,.05,.043), joint*.8);
    } else {
      tone = mix(tone, vec3(.05,.066,.029), joint*.85);
      float overgrown = smoothstep(.43,.6, .55*middle.b + .3*broad.b + .17*fine.b);
      tone = mix(tone, sod*.93, .9*overgrown);
    }
  } else {
    tone = vec3(.88+.24*fine.b);
  }
  // Same damp band as the terrain just above the simulated river level.
  tone *= mix(.5,1.,smoothstep(.02,1.2,bankSite.y));
  diffuseColor.rgb *= tone;
`

/** All mineral and planted surfaces above the rubble. `rock` is the shared
 * procedural 256² field of the revetments and stays owned by the caller. */
export function bankMaterial(rock: Texture) {
  const material = new MeshLambertMaterial({ vertexColors: true })
  material.name = 'Parlamentsufer · Klinker, Granit und Rasen'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: rock }
    const varying = 'varying vec2 bankPlan; varying vec3 bankSite; varying float bankFinish;\n'
    shader.vertexShader =
      varying +
      'attribute float finish;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        bankPlan = uv;
        bankSite = position;
        bankFinish = finish;`,
      )
    shader.fragmentShader =
      varying +
      /* glsl */ `uniform sampler2D rockMap;
      // Fade thin joints to their average coverage below one pixel.
      float bankJoint(vec2 p, vec2 size, float halfWidth, float pixel) {
        vec2 d = min(p, size-p);
        float line = 1.-smoothstep(halfWidth, halfWidth+pixel, min(d.x,d.y));
        return line*min(1., 2.*halfWidth/max(pixel,.0001));
      }
      ` +
      shader.fragmentShader.replace('#include <map_fragment>', surface)
  }
  return material
}
