export const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vToWater, vMirror;

  uniform mat4 mirrorProjection;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position,1.);
    vToWater = worldPosition.xyz - cameraPosition;
    vMirror = (mirrorProjection * vec4(vToWater * vec3(1.,-1.,1.),0.)).xyw;
    vec4 mvPosition = vec4(mat3(viewMatrix)*vToWater, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <shadowmap_vertex>
    #include <logdepthbuf_vertex>
    #include <fog_vertex>
  }
`

export const fragmentShader = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  #include <logdepthbuf_pars_fragment>
  #include <fog_pars_fragment>

  varying vec3 vToWater, vMirror;
  uniform sampler2D slopes, mirrorColor, mirrorDepth;
  uniform mat4 mirrorProjection;
  uniform vec4 mirrorShift;
  uniform vec2 inverseRange;
  uniform vec3 sunlight;
  uniform bool twilight;
  uniform float seconds;
  #ifdef LAKES
    uniform float waterLevel;
  #endif
  uniform vec4 wake;
  uniform float hullLength;

  // Disturb normals around the nearest wake without another layer of foam.
  // Local +z points to the bow, matching riverlife/wake.ts.
  vec2 wakeSlope(vec2 p, float range) {
    if (hullLength <= 0. || range > 210.) return vec2(0.);
    vec2 side = vec2(wake.w,-wake.z);
    vec2 delta = p - wake.xy;
    float x = dot(side,delta);
    float aft = .5*hullLength - .78 - dot(wake.zw,delta);
    float d = abs(x) - 5. - .183*aft;
    if (aft < 0. || aft > 104. || abs(d)>7.) return vec2(0.);
    float envelope = (1.-smoothstep(80.,210.,range)) * smoothstep(0.,14.,aft)
                   * (1.-smoothstep(14.,104.,aft)) * (1.-smoothstep(0.,7.,abs(d)));
    float train = sin(3.21*d + .37*sin(aft*.67 - seconds*2.7 + abs(x)*.44));
    return side * (.086 * sign(x) * envelope * train);
  }

  // Directional gravity waves with a downriver drift. Separate phase speeds
  // (roughly sqrt(g * wavelength / 2pi)) continually reshape the crests.
  vec2 waves(vec2 p) {
    mat2 wind = mat2(.8,.6,-.6,.8);
    mat2 crossWind = mat2(.28,.96,-.96,.28);
    vec2 current = p + seconds * vec2(.37,1.04);
    // A long, narrow footprint seen from the bank still resolves ripples
    // across its width. Keep those, fading their variance over distance.
    vec2 dx = dFdx(current), dz = dFdy(current);
    float footprint = max(length(dx),length(dz));
    float soften = inversesqrt(1.+footprint*.32);
    vec2 a = textureGrad(slopes,(wind * current - vec2(2.43,.2)*seconds)/84.,
                         wind*dx/84.,wind*dz*min(1.,2./footprint)/84.).rg - .5;
    vec2 b = textureGrad(slopes,(crossWind * current - vec2(1.46,-.15)*seconds)/29.,
                         crossWind*dx/29.,crossWind*dz*min(1.,.88/footprint)/29.).ba - .5;
    current += (.16*a)*wind + (.082*b)*crossWind;
    vec2 c = texture2D(slopes,(wind * current - vec2(.81,-.13)*seconds)/9.3).ba - .5;
    vec2 d = texture2D(slopes,(crossWind * current - vec2(.48,.08)*seconds)/3.17).rg - .5;
    return (.094*a*soften + .137*c) * wind + (.138*b*soften + .113*d) * crossWind;
  }

  vec4 reflectionAt(vec3 tilt, float range, float lod) {
    vec2 ndc = vMirror.xy / max(.01,vMirror.z);
    float depth = textureLod(mirrorDepth,ndc*.5+.5,0.).x;
    // 1/z is linear in window depth. Moving the old virtual eye by delta
    // displaces near hulls more than the skyline. No history blending.
    float invZ = mix(inverseRange.x,inverseRange.y,depth);
    // A hull touching the plane has no lever arm. Its contact stays fixed,
    // while higher decks and distant objects undulate with the full slope.
    float arm = 1. - saturate((vMirror.z + mirrorShift.w) * invZ);
    vec3 warp = (mirrorProjection * vec4(tilt,0.)).xyw * (range * arm);
    vec2 coord = (vMirror.xy + warp.xy) / max(.01,vMirror.z + warp.z);
    coord += (mirrorShift.xy - coord * mirrorShift.w) * invZ;
    float edge = 1. - smoothstep(.91,1.,max(abs(coord.x),abs(coord.y)));
    return textureLod(mirrorColor,coord*.5+.5,lod) * edge;
  }

  float fresnel(float cosine) {
    float x = 1. - saturate(cosine);
    return .0204 + .9796 * pow4(x) * x;
  }

  // GGX normal distribution with correlated visibility. Use N dot H, not
  // screen coordinates, so the path of glitter follows the sun at any pitch.
  float glitter(vec3 n, vec3 v, float roughness) {
    vec3 h = normalize(v + sunlight);
    float nh = saturate(dot(n,h));
    float nv = max(.01,dot(n,v));
    float nl = max(0.,dot(n,sunlight));
    float a2 = roughness * roughness;
    float denom = 1. - nh*nh*(1.-a2);
    float distribution = a2 / (PI * denom * denom);
    float visibility = .5 / max(.0001,nl*sqrt(nv*nv*(1.-a2)+a2) + nv*sqrt(nl*nl*(1.-a2)+a2));
    return distribution * visibility * nl * fresnel(dot(v,h));
  }

  void main() {
    #include <logdepthbuf_fragment>
    float range = length(vToWater);
    vec3 view = -vToWater / range;
    vec2 p = cameraPosition.xz + vToWater.xz;
    vec2 slope = waves(p) + wakeSlope(p,range);
    vec3 n = normalize(vec3(slope.x,1.,slope.y));
    vec3 ray = reflect(-view,n);
    float day = smoothstep(.09,.49,sunlight.y);
    float shadow = getShadowMask();
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec2 edge = abs(vDirectionalShadowCoord[0].xy - .5);
      shadow = mix(shadow,1.,smoothstep(.34,.5,max(edge.x,edge.y)));
    #endif
    float grazing = 1. - smoothstep(.02,.18,view.y);

    // Low facets mostly see other waves. Soften their reflected angle and
    // integrate unresolved ripples with the capture's mip chain.
    vec3 flatRay = vec3(-view.x,view.y,-view.z);
    vec3 lookup = mix(flatRay,ray,mix(.47,.27,grazing));
    lookup.y = max(.002,lookup.y);
    float lod = .82 + .86*grazing + .9*smoothstep(120.,480.,range);
    vec4 reflected = reflectionAt(lookup-flatRay,range,lod);
    #ifdef LAKES
      // A neighbouring sheet can be several metres higher. Use the sky
      // instead of reflecting a boat or a tree in the wrong pond.
      if (abs(cameraPosition.y + vToWater.y - waterLevel) > .12) reflected = vec4(0.);
    #endif
    vec3 sky = mix(vec3(.39,.316,.264),vec3(.266,.366,.448),day);
    sky = mix(sky,vec3(.067,.162,.29),sqrt(saturate(ray.y)));
    float toward = saturate(dot(ray,sunlight));
    sky += mix(vec3(.28,.124,.045),vec3(.14,.125,.103),day) * pow(toward,12.);
    if (twilight) {
      sky = mix(vec3(.151,.182,.326),vec3(.018,.046,.138),smoothstep(.0,.49,ray.y));
      sky += vec3(.51,.208,.082)*(.16+pow(toward,4.))*exp(-abs(ray.y-.042)*9.);
    }
    // The sub-pixel portion of the spectrum sees both sky and bank.
    vec3 environment = mix(reflected.rgb + sky * (1.-reflected.a), sky,.16*grazing);

    float nv = saturate(dot(view,n));
    float f = fresnel(sqrt(nv*nv+.011));
    vec3 body = mix(vec3(.029,.057,.055),vec3(.034,.079,.077),day);
    body *= .63 + .37 * shadow;
    body *= 1. + 1.6 * dot(slope,sunlight.xz) - .9 * dot(slope,view.xz);
    if(twilight)body *= vec3(.23,.31,.48);
    vec3 water = mix(body,environment,f);

    vec3 direct = mix(vec3(1.,.475,.165),vec3(1.,.81,.59),day);
    float sun = glitter(n,view,.015 + .033*grazing);
    if (!twilight) water += direct * min(12.,sun*mix(.044,.15,day)) * shadow * (1.-reflected.a*.91);

    gl_FragColor = vec4(water,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`
