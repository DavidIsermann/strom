import {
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
import type { readTiles } from '../nordstadt/tiles'

const varying = /* glsl */ `
  varying vec4 vHavelUV;
  flat varying vec4 vHavelFace;
`

const fragment = /* glsl */ `
  uniform highp sampler2DArray facadeAtlas;
  uniform sampler2D sunAtlas;
  uniform bool havelDusk;
  float cityNoise(vec2 p) {
    vec3 n=fract(p.xyx*vec3(.113,.137,.109));
    n+=dot(n,n.yzx+21.27);
    return fract((n.x+n.y)*n.z);
  }
  float cityBand(float d,float w,float aa) {
    return 1.-smoothstep(w-aa,w+aa,abs(d));
  }
  ${glass}

  void havelSurface(inout vec3 base, inout vec3 emission, vec3 n, float evening) {
    vec2 uv=vHavelUV.xy;
    vec2 bay=floor(uv);
    float style=mod(vHavelFace.x,64.);
    float seed=vHavelFace.y;
    if(style==36.) {
      emission+=evening*vec3(1.38,.68,.26);
      return;
    }
    float layer=style;
    bool wall=style>=8.;
    if (wall && bay.y<1.) {
      float door=floor(vHavelFace.w*(.18+.64*fract(seed*.382)));
      bool entry=vHavelFace.x>=64. && bay.x==door;
      bool gate=style==14. && vHavelFace.w>=3. && mod(bay.x+seed,4.)==1.;
      layer+=(entry || gate) ? 18. : 9.;
    }
    if (wall && uv.y>=vHavelFace.z) layer=style==9. || style==15. ? 6. : 0.;
    if (wall && uv.y<0.) layer=35.;

    vec4 mask=texture(facadeAtlas,vec3(uv,layer));
    float pixel=length(fwidth(uv));
    float fine=1.-smoothstep(.045,.17,pixel);
    float room=cityNoise(bay+vec2(seed,seed*.39));
    vec3 wood=mix(vec3(.032,.077,.064),vec3(.16,.047,.03),step(.71,fract(seed*.52)));
    if (style==11.) wood=vec3(.031,.094,.069);
    if (style>=12. && style!=15.) wood=vec3(.073,.092,.103);
    if (layer==35.) base=mix(base,vec3(.269,.223,.181),.69);
    base=mix(mix(base,vec3(.775,.74,.66),mask.g),wood,mask.b)*mask.r*1.25;

    if(wall) {
      // Vertical stains, a shaded sill course and contact below the eaves.
      base*=.53+.47*smoothstep(-.19,.39,uv.y);
      base*=.67+.33*smoothstep(.0,.13,abs(uv.y-vHavelFace.z));
      if (fine>0.) {
        float grain=cityNoise(floor(uv*89.));
        float stain=cityNoise(vec2(floor(uv.x*33.),seed));
        base*=1.+fine*((grain-.51)*.066-.044*stain);
      }
    }
    if(mask.a<.004) return;
    vec3 view=normalize(vViewPosition);
    vec3 eye=transformDirectionByInverseViewMatrix(view,viewMatrix);
    vec3 outward=transformNormalByInverseViewMatrix(n,viewMatrix);
    float facing=clamp(dot(view,n),.025,1.);
    vec3 tangent=vec3(outward.z,0.,-outward.x);
    vec3 ray=vec3(-dot(tangent,eye),-eye.y*.89,facing);
    vec3 reflection=cityReflection(reflect(-eye,outward),room,pow(1.-facing,3.),style==13.);
    vec3 interior=vec3(.059,.069,.081);
    if(fine>0. && style!=14.) {
      vec2 pane=(fract(uv)-vec2(.5,.51))*vec2(3.9,3.35);
      interior=mix(interior,cityRoom(pane,ray,room,false,fine),fine);
    }
    base=mix(base,interior*mask.r,mask.a);
    emission+=reflection*mask.a*mix(.83,.15,evening);
    if(evening>0. && style!=14. && style!=15.) {
      // Group adjacent panes into flats. Occupancy does not change while
      // cycling and is independent of the apparent size of each window.
      float flatId=cityNoise(vec2(floor((bay.x+mod(seed,2.))*.5)+seed,bay.y-seed));
      float occupied=step(style==13. ? .87 : .70,flatId);
      vec3 lamp=mix(vec3(1.,.51,.205),vec3(1.,.67,.41),fract(seed*.387+room*.44));
      emission+=evening*occupied*lamp*(.19+1.93*interior)*mask.a*mask.r*(.64+.62*room);
    }
  }
`

export function materials(
  data: Pick<ReturnType<typeof readTiles>, 'masks' | 'size' | 'sunlight' | 'lightSize'>,
) {
  const { masks, size, sunlight, lightSize } = data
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
  material.name = 'Berlin · Putz, Klinker und Loggien'
  material.onBeforeCompile = (program) => {
    Object.assign(program.uniforms, {
      facadeAtlas: { value: atlas },
      sunAtlas: { value: shadow },
      havelDusk: dusk,
      sunlightScale: { value: 1 / lightSize },
    })
    program.vertexShader =
      varying +
      `
      attribute vec4 northUV;
      attribute vec4 northFace;
      uniform float sunlightScale;
    ` +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vHavelUV=vec4(northUV.xy/128.,(northUV.zw+.5)*sunlightScale);
      vHavelFace=vec4(mod(northFace.x,128.),northFace.yzw);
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
        float evening=havelDusk ? 1. : 0.;
        #if NUM_DIR_LIGHTS > 0
          vec3 berlinSun=transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
          evening=max(evening,.28*(1.-smoothstep(.16,.29,berlinSun.y)));
        #endif
        havelSurface(diffuseColor.rgb,totalEmissiveRadiance,normal,evening);
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        #if NUM_DIR_LIGHTS > 0
          float sameSun=smoothstep(.94,.993,dot(berlinSun,normalize(vec3(-.88,.62,.59))));
          reflectedLight.directDiffuse*=mix(1.,texture2D(sunAtlas,vHavelUV.zw).r,.89*sameSun);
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
    },
  }
}
