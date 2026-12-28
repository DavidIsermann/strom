import {
  DataArrayTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshLambertMaterial,
  RedFormat,
  RepeatWrapping,
} from 'three'
import { riseVertex } from './rise'

const varying = /* glsl */ `
  varying vec4 buildingUV;
  flat varying vec4 elevation;
`

const surfaces = /* glsl */ `
  uniform highp sampler2DArray facadeMasks;
  uniform sampler2D sunAtlas;

  float hashRoom(vec2 id) {
    vec3 n=fract(id.xyx*vec3(.113,.137,.109));
    n+=dot(n,n.yzx+21.27);
    return fract((n.x+n.y)*n.z);
  }

  // The pane is opaque. Intersect the eye ray with a room behind it in bay units.
  vec3 roomLight(vec2 pane, vec3 ray, float room, float fine) {
    vec3 side = vec3(sign(ray.xy)*vec2(.52,.46),.94);
    vec3 travel = abs(side-vec3(pane,0.0))/max(abs(ray),vec3(.0001));
    float t = min(travel.z,min(travel.y,travel.x));
    vec3 hit = vec3(pane,0.0)+ray*t;
    vec3 wall = mix(vec3(.019,.032,.045),vec3(.17,.117,.077),room*room);
    wall *= 1.0-.44*step(hit.y,-.45)-.21*step(travel.x,travel.z);
    float lit=step(.93,room);
    float pendant=1.0-smoothstep(.04,.1,length(hit.xy-vec2(.08,.16)));
    wall += vec3(.6,.32,.13)*lit*(.35+pendant);
    float blind=step(.67,room)*smoothstep(room*1.3-1.11,room*1.3-1.09,pane.y);
    float curtain=smoothstep(.1+.41*room,.15+.41*room,abs(pane.x));
    vec3 cloth=vec3(.32,.288,.231)*(1.0+fine*.12*cos(127.*pane.x));
    return mix(wall,cloth,max(curtain*.78,blind));
  }

  void finishBuilding(inout vec3 base, inout vec3 glow, vec3 viewNormal) {
    float family=mod(elevation.x,64.);
    if(family==0.0) return;
    vec2 uv=buildingUV.xy;
    vec2 cell=floor(uv);
    float seed=elevation.y;
    float layer=family;
    bool facade=family>=8.;
    bool attic=facade && uv.y>=elevation.z;
    if(facade && uv.y<1.) {
      float door=floor(elevation.w*(.18+.64*fract(seed*.382)));
      bool gate=family==14. && elevation.w>=3. && mod(cell.x+seed,4.)==1.;
      layer+=((cell.x==door && elevation.x>=64.) || gate) ? 18. : 9.;
    }
    if(attic) layer=family==9. || family==15. ? 6. : 0.;
    if(facade && uv.y<0.) layer=35.;
    vec4 mask=texture(facadeMasks,vec3(uv,layer));
    float scale=max(length(fwidth(uv)),.0001);
    float fine=1.-smoothstep(.05,.21,scale);
    float room=hashRoom(cell+vec2(seed,seed*.39));
    if(facade && uv.y<0.) {
      base=mix(base,vec3(.256,.214,.185),.62)*mask.r*.85;
      base*=.72+.28*smoothstep(-1.,0.,uv.y);
      base*=1.-.36*smoothstep(-.095,-.025,uv.y);
      return;
    }
    vec3 paint=mix(vec3(.026,.075,.061),vec3(.13,.036,.03),step(.64,fract(seed*.719)));
    if(family>=12. && family!=15.) paint=vec3(.066,.082,.093);
    vec3 stone=vec3(.772,.72,.624);
    base=mix(mix(base,stone,mask.g),paint,mask.b)*mask.r*1.25;
    if(facade) {
      // Damp course, a narrow shadow under the eave and weathering between bays.
      base*=.58+.42*smoothstep(-.04,.46,uv.y);
      base*=.68+.32*smoothstep(.0,.13,abs(uv.y-elevation.z));
      base*=.96+.04*room*fine;
      if(fine>0.) {
        float grain=hashRoom(floor(uv*104.));
        float stain=hashRoom(vec2(floor(uv.x*27.),seed));
        base*=1.+fine*((grain-.5)*.069-.064*stain);
      }
    }
    if(mask.a<.004) return;
    vec3 eye=transformDirectionByInverseViewMatrix(normalize(vViewPosition),viewMatrix);
    vec3 outward=transformNormalByInverseViewMatrix(viewNormal,viewMatrix);
    vec3 reflected=reflect(-eye,outward);
    float facing=max(.001,dot(eye,outward));
    float incidence=1.-facing;
    float ridge=.025+.021*sin(reflected.x*39.+reflected.z*21.);
    float sky=smoothstep(ridge-.029,ridge+.039,reflected.y+(room-.5)*.032);
    vec3 landscape=mix(vec3(.031,.055,.042),vec3(.45,.569,.68),sky);
    vec3 interior=vec3(.043,.061,.079);
    if(fine>0. && family!=14.) {
      vec3 tangent=vec3(outward.z,0.,-outward.x);
      vec3 ray=vec3(-dot(tangent,eye),-eye.y,facing);
      interior=mix(interior,roomLight(fract(uv)-.5,ray,room,fine),fine);
    }
    float fresnel=(family==13. ? .38 : .13)+.52*incidence*incidence*incidence;
    base=mix(base,interior*mask.r*1.12,mask.a);
    glow+=landscape*fresnel*mask.a*(.78+.22*room);
  }
`

export function facadeMaterial(
  data: {
    masks: Uint8Array
    sunlight: Uint8Array
    size: number
    lightSize: number
  },
  levels: Float32Array,
) {
  const { masks, sunlight, size, lightSize } = data
  // Each repeating bay has an independent mip chain to avoid atlas seams.
  const array = new DataArrayTexture(masks, size, size, 36)
  array.wrapS = array.wrapT = RepeatWrapping
  array.magFilter = LinearFilter
  array.minFilter = LinearMipmapLinearFilter
  array.generateMipmaps = true
  array.anisotropy = 4
  array.needsUpdate = true
  const sun = new DataTexture(sunlight, lightSize, lightSize, RedFormat)
  sun.magFilter = sun.minFilter = LinearFilter
  sun.needsUpdate = true
  const material = new MeshLambertMaterial({ vertexColors: true })
  material.name = 'Nordstadt · Klinker, Putz und Schiefer'
  // Terrain exclusions can change the number of tiles on the same renderer.
  // Three caches the hook source, while the array size belongs to this bake.
  material.customProgramCacheKey = () => 'north-city-' + levels.length
  material.onBeforeCompile = (shader) => {
    shader.uniforms.facadeMasks = { value: array }
    shader.uniforms.sunAtlas = { value: sun }
    shader.uniforms.sunScale = { value: 1 / lightSize }
    shader.uniforms.riseLevels = { value: levels }
    shader.vertexShader =
      varying +
      riseVertex(levels.length) +
      `
      attribute vec4 northUV;
      attribute vec4 northFace;
      uniform float sunScale;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      riseFromGround(transformed);
      buildingUV=vec4(northUV.xy/128.,(northUV.zw+.5)*sunScale);
      elevation=northFace;
    `,
      )
    shader.fragmentShader =
      varying +
      shader.fragmentShader
        .replace('void main() {', surfaces + '\nvoid main() {')
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        finishBuilding(diffuseColor.rgb,totalEmissiveRadiance,normal);
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        #if NUM_DIR_LIGHTS > 0
          vec3 northSun=transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
          float sameLight=smoothstep(.94,.997,dot(northSun,normalize(vec3(-.88,.62,.59))));
          float lit=texture2D(sunAtlas,buildingUV.zw).r;
          reflectedLight.directDiffuse*=mix(1.,lit,.9*sameLight);
        #endif
      `,
        )
  }
  return {
    material,
    dispose() {
      material.dispose()
      array.dispose()
      sun.dispose()
    },
  }
}
