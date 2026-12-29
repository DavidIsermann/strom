import {
  BufferAttribute,
  DataArrayTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  RedFormat,
  RepeatWrapping,
  Uniform,
} from 'three'
import { glass } from '../city/glass'
import { riseVertex } from '../nordstadt/rise'
import type { readTiles } from '../nordstadt/tiles'
import { BRICK_RISE, masonry, REPEAT } from './masonry'

/** Metres per screen pixel up to which single stones, reveals and stains are drawn. The
 * pair is start and end of the fade. A stronger picture quality can raise it. */
export const GRAIN = [0.02, 0.06] as const
const DEPTH = 6 // Walls are buried this far, see tools/paderborn-city/house.py

const varying = /* glsl */ `
  varying vec4 facadeUV;
  varying vec3 facadePlace;
  varying float facadeRise;
  flat varying vec4 facadeKind;
`

const fragment = /* glsl */ `
  uniform highp sampler2DArray facadeAtlas;
  uniform mediump sampler2DArray masonrySheets;
  uniform sampler2D sunAtlas;
  uniform bool facadeDusk;
  float sunInReveal=1.;

  float cityNoise(vec2 p) {
    vec3 n=fract(p.xyx*vec3(.113,.137,.109));
    n+=dot(n,n.yzx+21.27);
    return fract((n.x+n.y)*n.z);
  }
  float cityBand(float d,float w,float aa) {
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
  ${glass}

  // Half width, sill and head of the glazed opening in units of one bay. The same
  // numbers draw the masks in tools/paderborn-city/masks.py.
  vec3 openingOf(float style,float level) {
    if(level==35.) return vec3(.2,.6,.87);
    if(style==5.) return vec3(.353,.165,.886);
    if(style==8.) return level==2. ? vec3(.209,.013,.805) : vec3(.217,.236,.805);
    if(style==9.) return level==2. ? vec3(.209,.013,.805) : vec3(.191,.236,.805);
    if(style==10.) return level==0. ? vec3(.212,.236,.805) : vec3(.452,.075,.785);
    if(style==11.) return level==2. ? vec3(.196,.0,.79) : vec3(.184,.296,.756);
    if(style==12.) return level==2. ? vec3(.27,.0,.86) : vec3(.292,.248,.8);
    if(style==13.) return vec3(.474,level==2. ? .015 : .17,.897);
    if(style==15. && level<2.) return vec3(.129,.52,.78);
    return vec3(0.);
  }
  bool within(vec2 p,vec3 o) {
    return abs(p.x-.5)<o.x && p.y>o.y && p.y<o.z;
  }
  float proud(vec4 mask,float style) {
    return mask.g+.6*mask.b+(style==11. ? 1.-smoothstep(.2,.55,mask.r) : 0.);
  }

  void facadeSurface(inout vec3 base,inout vec3 emission,inout vec3 n,float evening,vec3 sun) {
    float style=mod(facadeKind.x,64.);
    float seed=facadeKind.y;
    if(style==36.) {
      emission+=evening*vec3(1.38,.68,.26);
      return;
    }
    vec2 uv=facadeUV.xy;
    vec2 bay=floor(uv);
    bool wall=style>=8.;
    bool roof=style>=1. && style<=3.;

    // Metres along the wall and up the wall or slope.
    vec3 outward=transformNormalByInverseViewMatrix(n,viewMatrix);
    float flatness=length(outward.xz);
    bool level=flatness<.12;
    vec3 along=level ? vec3(1.,0.,0.) : vec3(outward.z,0.,-outward.x)/flatness;
    vec3 rising=level ? vec3(0.,0.,1.) : cross(outward,along);
    vec2 metre=level ? facadePlace.xz : vec2(dot(along,facadePlace),facadePlace.y/flatness);
    vec2 mx=dFdx(metre),my=dFdy(metre);
    float pixel=max(length(mx),length(my));
    float close=1.-smoothstep(${GRAIN[0].toFixed(3)},${GRAIN[1].toFixed(3)},pixel);
    vec2 ux=dFdx(uv),uy=dFdy(uv);
    vec3 eye=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
    float facing=max(.06,dot(eye,outward));

    float layer=style;
    float part=0.;
    if(wall && bay.y<1.) {
      float door=floor(facadeKind.w*(.18+.64*fract(seed*.382)));
      bool entry=facadeKind.x>=64. && bay.x==door;
      bool gate=style==14. && facadeKind.w>=3. && mod(bay.x+seed,4.)==1.;
      part=(entry || gate) ? 2. : 1.;
      layer+=9.*part;
    }
    bool gable=wall && uv.y>=facadeKind.z;
    if(gable) layer=0.;
    bool plinth=wall && uv.y<0.;
    if(plinth) layer=35.;

    // Look into the opening: a point on the glass lies behind the face of the wall.
    vec2 q=fract(uv);
    vec3 opening=gable || (plinth && bay.y<-1.) ? vec3(0.) : openingOf(style,plinth ? 35. : part);
    vec2 scale=vec2(
      dot(vec2(dFdx(uv.x),dFdy(uv.x)),vec2(mx.x,my.x))/max(1e-9,dot(vec2(mx.x,my.x),vec2(mx.x,my.x))),
      dot(vec2(dFdx(uv.y),dFdy(uv.y)),vec2(mx.y,my.y))/max(1e-9,dot(vec2(mx.y,my.y),vec2(mx.y,my.y))));
    vec2 pane=q;
    bool reveal=false;
    float shade=1.;
    if(close>0. && opening.x>0. && within(q,opening)) {
      float depth=close*(style==10. ? .22 : style==12. || style==5. ? .11 : .17);
      vec2 slide=-vec2(dot(along,eye),eye.y)/facing*scale;
      pane=q+slide*depth;
      if(!within(pane,opening)) {
        // The ray meets the side of the opening before it reaches the glass.
        reveal=true;
        vec2 far=vec2(slide.x>0. ? .5+opening.x : .5-opening.x,slide.y>0. ? opening.z : opening.y);
        vec2 t=(far-q)/(slide*depth+vec2(1e-6));
        bool side=t.x<t.y;
        n=side ? -sign(slide.x)*along : vec3(0.,-sign(slide.y),0.);
        shade=side ? .8 : slide.y>0. ? .52 : 1.;
        shade*=1.-.3*min(t.x,t.y);
        // A jamb only catches the sun if it shines on the front of the wall.
        sunInReveal=smoothstep(0.,.12,dot(sun,outward));
        outward=n;
        n=normalize((viewMatrix*vec4(n,0.)).xyz);
      } else {
        // Shadow of the lintel and one jamb, then the darker rim along the frame.
        float front=dot(sun,outward);
        vec2 reach=pane+vec2(dot(along,sun),sun.y)/max(.08,front)*scale*depth;
        vec2 soft=vec2(.02);
        vec2 lit=smoothstep(-soft,soft,vec2(opening.x-abs(reach.x-.5),opening.z-reach.y));
        sunInReveal=lit.x*lit.y;
        shade=1.-close*.34*(1.-smoothstep(0.,.1,opening.z-pane.y));
        shade*=1.-close*.2*(1.-smoothstep(0.,.035,opening.x-abs(pane.x-.5)));
      }
    }
    vec2 seen=bay+pane;

    vec4 mask=roof ? vec4(.8,0.,0.,0.) : textureGrad(facadeAtlas,vec3(seen,layer),ux,uy);
    if(reveal) mask=vec4(.8,style==10. || style==8. ? .75 : .25,0.,0.);
    float room=cityNoise(bay+vec2(seed,seed*.39));

    // Which covering lies on this surface, and how large its repeat is.
    float sheet=2.;
    vec2 size=vec2(${REPEAT[2].toFixed(2)});
    float quarry=mod(seed,7.);
    bool stony=plinth || style==16. || (style==15. && quarry<3.) ||
      (style==10. && (quarry==0. || (part>0. && quarry<5.)));
    bool bricks=!plinth && (style==9. || style==6. || (style==15. && !stony) ||
      (style==10. && !stony && quarry==6.) || (style==11. && mod(seed,3.)==1.));
    if(style==1. || style==2.) { sheet=3.; size=vec2(${REPEAT[3].toFixed(2)}); }
    else if(stony) { sheet=1.; size=vec2(${REPEAT[1].toFixed(2)}); }
    else if(bricks) { sheet=0.; size=vec2(${REPEAT[0].toFixed(2)},${BRICK_RISE.toFixed(2)}); }

    vec3 stone=vec3(.603,.546,.440);
    if(plinth) {
      // Local limestone or a painted base, never the same band along the street.
      vec3 own=mod(seed,3.)==0. ? stone*.92 : mod(seed,3.)==1. ? vec3(.479,.371,.254) : vec3(.309,.255,.181);
      base=mix(base,own,.86);
    } else if(style==10. && stony) base=mix(base,stone,.62);
    if(style==11. && bricks && mask.r>.6 && mask.g<.1) base=vec3(.41,.175,.115);

    vec3 wood=mix(vec3(.032,.077,.064),vec3(.16,.047,.03),step(.71,fract(seed*.52)));
    if(style==11.) wood=vec3(.031,.094,.069);
    if(style>=12. && style!=15.) wood=vec3(.073,.092,.103);
    bool beam=style==11. && mask.r<.55 && mask.g<.1;

    vec4 grain=vec4(.5,.5,.5,0.);
    vec4 wash=vec4(.5);
    if(pixel<.5) {
      vec2 st=metre/size+vec2(fract(seed*.37),0.);
      grain=textureGrad(masonrySheets,vec3(st,sheet),mx/size,my/size);
      // Large clouds and rain streaks break up the repeat.
      wash=textureGrad(masonrySheets,vec3(metre/vec2(19.,27.),2.),mx/23.,my/23.);
    }
    float cover=1.-max(mask.a,max(mask.b,mask.g*.75));
    if(reveal) cover=.7;
    vec3 mortar=stony ? vec3(.40,.352,.275) : vec3(.44,.385,.30);
    float tone=2.*grain.b;
    if(sheet==2.) tone=1.+(tone-1.)*(style==0. ? .5 : .8);
    if(beam) tone=1.+(tone-1.)*1.5;
    base*=mix(1.,tone,roof ? 1. : cover);
    if((bricks || stony) && !beam) base=mix(base,mortar*(.55+.9*dot(base,vec3(.33))),grain.a*cover*(stony ? .5 : .62));
    if(sheet==3.) base*=1.-.62*grain.a;

    base=mix(mix(base,vec3(.70,.655,.565),mask.g),wood,mask.b)*mask.r*1.25*shade;

    // Slopes of stones, tiles and of everything that stands proud of the wall.
    if(close>0. && !reveal) {
      vec2 slope=(grain.rg-.498)*2.*(roof ? 1. : cover)*(sheet==2. ? .5 : 1.);
      if(!roof && style>=5.) {
        vec2 e=vec2(.012)*scale;
        float here=proud(mask,style);
        float right=proud(textureGrad(facadeAtlas,vec3(seen+vec2(e.x,0.),layer),ux,uy),style);
        float above=proud(textureGrad(facadeAtlas,vec3(seen+vec2(0.,e.y),layer),ux,uy),style);
        slope+=vec2(here-right,here-above)*.75;
      }
      slope*=close;
      vec3 bent=normalize(outward+along*slope.x+rising*slope.y);
      n=normalize((viewMatrix*vec4(bent,0.)).xyz);
      // The same relief shows without sun, when only the sky lights the wall.
      base*=clamp(1.+.34*slope.y-.12*abs(slope.x),.5,1.3);
    }

    if(roof) {
      // Lichen and soot, more of it on the lower courses.
      base*=.86+.28*wash.b;
      base=mix(base,base*vec3(.82,.88,.68),smoothstep(.52,.66,wash.b)*.55);
      return;
    }
    if(wall || style==6. || style==0.) {
      float height=facadeRise+(wash.b-.5)*1.5;
      base*=1.+(wash.b-.5)*(sheet==2. ? .45 : .8)*cover;
      // Rain splash and moss at the foot, then the dark seam where wall and ground meet.
      float foot=1.-smoothstep(.1,1.15,height);
      base=mix(base,base*vec3(.76,.74,.66),foot*.7);
      base*=.5+.5*smoothstep(-.05,.55,facadeRise);
    }
    if(wall) {
      base*=.68+.32*smoothstep(.0,.13,abs(uv.y-facadeKind.z));
      // Streaks run down from the sills and from under the eaves.
      if(close>0. && !plinth && opening.x>0. && q.y<opening.y) {
        float run=smoothstep(opening.x*1.25,opening.x*.9,abs(q.x-.5))*smoothstep(0.,opening.y,q.y);
        float drop=cityNoise(vec2(floor(metre.x*23.),seed));
        base*=1.-close*.2*run*drop;
      }
    }

    if(mask.a<.004 || reveal) return;
    vec3 ray=vec3(-dot(along,eye),-eye.y*.89,facing);
    vec3 reflection=cityReflection(reflect(-eye,outward),room,pow(1.-facing,3.),style==13.);
    vec3 interior=vec3(.059,.069,.081);
    if(close>0. && style!=14.) {
      vec2 spot=(pane-vec2(.5,.51))*vec2(3.9,3.35);
      interior=mix(interior,cityRoom(spot,ray,room,style==10. && part>0.,close),close);
    }
    base=mix(base,interior*mask.r*shade,mask.a);
    emission+=reflection*mask.a*mix(.83,.15,evening)*(.4+.6*shade);
    if(evening>0. && style!=14. && style!=15.) {
      // Group adjacent panes into flats. Shops keep their windows lit in the evening.
      float flatId=cityNoise(vec2(floor((bay.x+mod(seed,2.))*.5)+seed,bay.y-seed));
      float occupied=style==10. && part>0. ? step(.22,flatId) : step(style==13. ? .87 : .70,flatId);
      vec3 lamp=mix(vec3(1.,.51,.205),vec3(1.,.67,.41),fract(seed*.387+room*.44));
      emission+=evening*occupied*lamp*(.19+1.93*interior)*mask.a*mask.r*(.64+.62*room);
    }
  }
`

type City = ReturnType<typeof readTiles>

const LOOSE = 65535

/** Height above the buried foot of each wall in steps of 5 cm. A wall comes as four
 * corners, first the two buried ones. Everything else has no contact with the ground. */
export function addFoot({ geometry }: City['tiles'][number]) {
  const xyz = geometry.getAttribute('position') as BufferAttribute
  const kind = geometry.getAttribute('northFace')
  const foot = new Uint16Array(xyz.count).fill(LOOSE)
  for (let i = 0; i + 3 < xyz.count; i++) {
    if (kind.getX(i) < 128) continue
    for (const [low, high] of [
      [i, i + 3],
      [i + 1, i + 2],
    ]) {
      foot[low] = 0
      foot[high] = Math.max(0, Math.round((xyz.getY(high) - xyz.getY(low)) * 20))
    }
    i += 3
  }
  geometry.setAttribute('foot', new BufferAttribute(foot, 1))
}

export async function facadeMaterial(
  { masks, size, sunlight, lightSize }: City,
  levels: Float32Array,
  step: () => Promise<void>,
) {
  const sheets = await masonry(step)
  const atlas = new DataArrayTexture(masks, size, size, 36)
  atlas.wrapS = atlas.wrapT = RepeatWrapping
  atlas.magFilter = LinearFilter
  atlas.minFilter = LinearMipmapLinearFilter
  atlas.anisotropy = 4
  atlas.generateMipmaps = true
  atlas.needsUpdate = true
  const shadow = new DataTexture(sunlight, lightSize, lightSize, RedFormat)
  shadow.minFilter = shadow.magFilter = LinearFilter
  shadow.needsUpdate = true
  const dusk = new Uniform(false)
  const material = new MeshLambertMaterial({ vertexColors: true })
  material.name = 'Paderborn · Putz, Fachwerk, Klinker und Kalkstein'
  // The street lamps graze the walls at dusk and bring out their relief.
  material.userData.roadLight = 'figure'
  material.customProgramCacheKey = () => 'paderborn-city-' + levels.length
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, {
      facadeAtlas: { value: atlas },
      masonrySheets: { value: sheets },
      sunAtlas: { value: shadow },
      facadeDusk: dusk,
      sunlightScale: { value: 1 / lightSize },
      riseLevels: { value: levels },
    })
    program.vertexShader =
      varying +
      riseVertex(levels.length) +
      `
      attribute vec4 northUV;
      attribute vec4 northFace;
      attribute float foot;
      uniform float sunlightScale;
    ` +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      facadePlace=position;
      facadeRise=foot<${LOOSE - 1}. ? foot*.05-${DEPTH.toFixed(1)} : 99.;
      riseFromGround(transformed);
      facadeUV=vec4(northUV.xy/128.,(northUV.zw+.5)*sunlightScale);
      facadeKind=vec4(mod(northFace.x,128.),northFace.yzw);
    `,
      )
    program.fragmentShader =
      varying +
      program.fragmentShader
        .replace('void main() {', fragment + '\nvoid main() {')
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        float evening=facadeDusk ? 1. : 0.;
        vec3 citySun=vec3(0.,1.,0.);
        #if NUM_DIR_LIGHTS > 0
          citySun=transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
          evening=max(evening,.28*(1.-smoothstep(.16,.29,citySun.y)));
        #endif
        facadeSurface(diffuseColor.rgb,totalEmissiveRadiance,normal,evening,citySun);
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        #if NUM_DIR_LIGHTS > 0
          float sameSun=smoothstep(.94,.993,dot(citySun,normalize(vec3(-.88,.62,.59))));
          reflectedLight.directDiffuse*=sunInReveal*mix(1.,texture2D(sunAtlas,facadeUV.zw).r,.89*sameSun);
        #endif
      `,
        )
  }
  return {
    material,
    dusk,
    dispose() {
      material.dispose()
      shadow.dispose()
      atlas.dispose()
      sheets.dispose()
    },
  }
}
