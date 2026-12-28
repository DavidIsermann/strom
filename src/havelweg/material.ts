import { MeshStandardMaterial } from 'three'
import { grain } from '../deichweg/grain'
import { cycleMark } from '../deichweg/cycleMark'
import { forestLitter } from './litter'

const varying = /* glsl */ `
  varying vec2 travelCoord, localXZ, siteXZ;
  varying vec4 carriage;
`
const helpers = /* glsl */ `
  uniform sampler2D minerals, routeStencil, windfall;
  float coverage(float d, float halfWidth, float pixel) {
    vec2 ends=clamp((vec2(halfWidth,-halfWidth)-d)/max(pixel,.001)+.5,0.,1.);
    return ends.x-ends.y;
  }
`
const albedo = /* glsl */ `
  float metres = length(vViewPosition);
  float nearWeight = 1. - smoothstep(7., 27., metres);
  // All fine frequencies have an integer number of turns per 32 m.
  vec4 chips = texture2D(minerals,localXZ*(25./32.));
  vec4 stone = texture2D(minerals,mat2(5.,3.,-3.,5.)*localXZ/32.);
  vec4 repairs = texture2D(minerals,mat2(2.,-3.,3.,2.)*localXZ/32.);
  vec4 litter = texture2D(windfall,mat2(8.,6.,-6.,8.)*localXZ/32.);
  float age = texture2D(minerals,siteXZ*.018).g;
  float grit = (chips.r-.48)*1.58+(chips.b-.50)*.45+(stone.r-.48)*.60;
  float u = travelCoord.x, s = travelCoord.y;
  float edge = abs(u)-carriage.x;
  vec2 pixel=max(fwidth(travelCoord),vec2(.0001));
  float town=carriage.y, avenue=carriage.z, forest=1.-town-avenue;
  float bridge=max(0.,-carriage.w);
  float paintZone=max(0.,carriage.w);
  float rim=edge+(stone.g-.5)*.11+grit*.038;
  float debris=smoothstep(-.63,.24,rim+.41*(repairs.g-.5)+.37*(age-.5));
  float dry=smoothstep(.43,.88,.44*age+.56*stone.g);
  float wheel=abs(u)-mix(.97,1.9,avenue);
  float trough=1.-smoothstep(.025,.56,abs(wheel+.27*(stone.g-.5)));
  float cracks=repairs.a*smoothstep(.35,.76,age)*(1.-bridge)*(1.-forest*.67);
  float weathering=(chips.g-.5)*.19+(stone.g-.5)*.36+(age-.5)*.28;
  vec3 colour = mix(vec3(.109,.109,.108),vec3(.113,.109,.107),avenue);
  colour = mix(colour,vec3(.084,.085,.085),forest);
  colour = mix(colour,vec3(.089,.096,.102),bridge);
  colour += vec3(.034,.024,.014)*debris*(1.-town);
  colour *= max(.19,1.+grit*.84+weathering-.112*trough+.12*dry);
  colour *= 1.-.52*cracks;
  float relief=.00195*grit-.0029*cracks+.0012*weathering;
  float grainRoughness=.93-.08*trough-.165*cracks+grit*.12;

  // Worn paint sits flush with the road. Fade down to mean coverage
  // where several dashes fall into a single pixel.
  float wobble=.015*(chips.g-.5)+.011*(chips.r-.5);
  float dash=coverage(mod(s+3.,6.)-3.,.775+wobble,pixel.y);
  dash=mix(dash,.258,smoothstep(.75,3.,pixel.y));
  float divider=coverage(u,.058+wobble,pixel.x)*paintZone*dash;
  float stripe=coverage(edge+.175,.045+wobble,pixel.x)*bridge;
  vec2 symbol=vec2((abs(u)-.91)/1.18,mod(s-531.+425.,850.)-425.);
  symbol.y*=sign(u)/2.16;
  float stencil=texture2D(routeStencil,symbol+.5).r;
  stencil*=1.-smoothstep(.485,.5,max(abs(symbol.x),abs(symbol.y)));
  stencil*=(1.-smoothstep(15.,35.,metres))*(1.-avenue)*(1.-bridge);
  // Crossing 254992634, Schmetterlingsplatz. Align with the two
  // roadside signs and keep the stripes clear of the granite gutters.
  float bars = coverage(mod(u+.5,1.)-.5,.245+wobble,pixel.x);
  float crossing = coverage(s-22063.,2.+wobble,pixel.y)*coverage(u,2.185,pixel.x);
  crossing *= mix(bars,.49,smoothstep(.15,.55,pixel.x));
  float ink=clamp(stripe+divider+stencil+crossing,0.,1.)*(.92-.44*smoothstep(.59,.87,stone.g+grit*.38));
  colour=mix(colour,vec3(.78,.765,.689)*(.86+.48*grit),ink);
  relief+=.0015*ink;
  grainRoughness-=.13*ink;

  // A low granite gutter, small paving blocks in town, then a soft
  // sandy shoulder giving way to fallen leaves in the Grunewald.
  float lip=smoothstep(-.012,.013,edge+.28*wobble)*(1.-bridge);
  float beyond=smoothstep(.17,.192,edge+wobble);
  float mortar=coverage(mod(s+.5,1.)-.5,.005+abs(wobble*.46),pixel.y);
  mortar+=coverage(edge-.177,.005,pixel.x);
  float row=floor(edge/.13);
  float cobble=mod(s+row*.073,.149);
  float joint=max(coverage(cobble-.0745,.006,pixel.y),coverage(mod(edge,.13)-.065,.005,pixel.x));
  float cobbleTone=fract((floor((s+row*.073)/.149)+row*.125)*.618034);
  vec3 curb=vec3(.216,.207,.19)*(.97-.63*mortar);
  vec3 stonework=vec3(.157,.153,.148)*(.8+.38*cobbleTone-.46*joint);
  vec3 soil=mix(vec3(.084,.056,.029),vec3(.164,.116,.061),stone.g);
  vec3 bank=mix(curb,mix(soil,stonework,town),beyond);
  bank*=clamp(1.+weathering+grit*(.84+.3*beyond),.23,1.95);
  colour=mix(colour,bank,lip);
  relief+=lip*(grit*.0027-.005*mix(mortar,joint*town,beyond));
  grainRoughness=mix(grainRoughness,.96,lip);

  float scatter=clamp(debris*(.57+age*.75)+.32*smoothstep(.63,.81,repairs.g),0.,1.);
  scatter*=(1.-town*.86)*(1.-bridge)*(1.-smoothstep(22.,53.,metres));
  colour*=1.-.66*litter.r*scatter;
  colour=mix(colour,mix(vec3(.091,.036,.009),vec3(.397,.233,.057),litter.b),litter.g*scatter);
  colour=mix(colour,vec3(.28,.158,.057),litter.a*scatter);
  relief+=scatter*.003*(litter.g-litter.r*.54);
  diffuseColor.rgb*=colour;
`

const bump = /* glsl */ `
  vec3 gx=dFdx(-vViewPosition), gy=dFdy(-vViewPosition);
  vec3 tx=cross(gy,normal), ty=cross(normal,gx);
  float det=dot(gx,tx);
  vec3 gradient=dFdx(relief)*tx+dFdy(relief)*ty;
  normal=normalize(normal-nearWeight*sign(det)*gradient/max(abs(det),1.e-6));
`

export function forestAsphalt() {
  const aggregate = grain(),
    stencil = cycleMark(),
    leaves = forestLitter()
  const material = new MeshStandardMaterial()
  material.name = 'Berlin · Walzasphalt, Granitrinne und Waldrand'
  material.userData.roadLight = true
  material.onBeforeCompile = (shader) => {
    shader.uniforms.minerals = { value: aggregate }
    shader.uniforms.routeStencil = { value: stencil }
    shader.uniforms.windfall = { value: leaves }
    shader.vertexShader =
      varying +
      'attribute vec4 paving;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      localXZ=position.xz-floor(cameraPosition.xz/32.)*32.;
      siteXZ=position.xz;
      travelCoord=uv;
      carriage=paving;`,
      )
    shader.fragmentShader =
      varying +
      helpers +
      shader.fragmentShader
        .replace('#include <map_fragment>', albedo)
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(grainRoughness,.62,1.);',
        )
        .replace('#include <normal_fragment_maps>', bump)
  }
  material.addEventListener('dispose', () => {
    aggregate.dispose()
    stencil.dispose()
    leaves.dispose()
  })
  return material
}
