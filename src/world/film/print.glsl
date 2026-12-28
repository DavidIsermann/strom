varying vec2 coord;
uniform highp sampler2D depth;
uniform sampler2D radiance;
uniform sampler2D ambient;
uniform sampler2D glow;
uniform vec2 pixel;
uniform vec2 zRange;
uniform float evening;
uniform float portrait;

// Combine neighbouring occlusion values without spreading shadows across a silhouette.
vec2 sampleAO(vec2 offset, float z) {
  vec2 ao = texture2D(ambient,coord + pixel*offset).rg;
  float dz = abs(ao.y-z);
  float w = 1. - smoothstep(.014*z+.016,.055*z+.06,dz);
  return vec2(ao.x * w,w);
}
float contact(float z) {
  if (z > 90.) return 1.;
  vec2 ao = sampleAO(vec2(0.),z)*2.;
  ao += sampleAO(vec2(1.70,.52),z);
  ao += sampleAO(vec2(-1.70,-.52),z);
  ao += sampleAO(vec2(.52,-1.70),z);
  ao += sampleAO(vec2(-.52,1.70),z);
  return 1.-ao.x/max(.1,ao.y);
}
vec3 scatter(vec2 c) {
  vec2 r = pixel * 6.;
  vec3 b = texture2D(glow,c).rgb * .18;
  b += (texture2D(glow,c+vec2(r.x,r.y)).rgb+texture2D(glow,c-vec2(r.x,r.y)).rgb
      +texture2D(glow,c+vec2(-r.x,r.y)).rgb+texture2D(glow,c+vec2(r.x,-r.y)).rgb)*.135;
  b += (texture2D(glow,c+vec2(r.x*2.7,0.)).rgb+texture2D(glow,c-vec2(r.x*2.7,0.)).rgb
      +texture2D(glow,c+vec2(0.,r.y*2.7)).rgb+texture2D(glow,c-vec2(0.,r.y*2.7)).rgb)*.07;
  return b;
}
void main() {
  float z = 1./mix(zRange.x, zRange.y, texture2D(depth,coord).r);
  vec3 rgb = max(texture2D(radiance,coord).rgb,vec3(0.));
  float ao = contact(z);
  rgb *= mix(vec3(ao),vec3(ao*ao,ao*ao,ao),.22);
  rgb += scatter(coord) * mix(.052,.105,evening);
  // A short, fixed focus falloff on the start screen only. The riding view
  // remains crisp at all distances, even on a crest or a sharp turn.
  if(portrait > .5 && z>7.) {
    vec2 r = pixel * min(2.5, (z-7.)*.09);
    vec3 soft = texture2D(radiance,coord+vec2(.27,1.)*r).rgb+
      texture2D(radiance,coord-vec2(.27,1.)*r).rgb+
      texture2D(radiance,coord+vec2(1.,-.27)*r).rgb+
      texture2D(radiance,coord-vec2(1.,-.27)*r).rgb;
    rgb = mix(rgb, soft*.25*ao, .69*smoothstep(7.,23.,z));
  }
  // Cool open shade, warmer sun, smooth shoulder. Work in scene-linear light
  // until the final output transform, which also leaves the React HUD alone.
  float y = dot(rgb,vec3(.2126,.7152,.0722));
  vec3 shade = mix(vec3(.85,.962,1.055),vec3(.88,.947,1.12),evening);
  rgb *= mix(shade, vec3(1.048,1.017,.985), smoothstep(.025,.56,y));
  rgb = mix(vec3(dot(rgb,vec3(.2126,.7152,.0722))),rgb,1.092);
  gl_FragColor = vec4(max(rgb,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 c = gl_FragColor.rgb;
  c = clamp(c+(.082 * (c-.465))*(1.-(2.*c-1.)*(2.*c-1.)),0.,1.);
  vec2 vignette = (coord-.5)*vec2(1.,.92);
  c *= 1. - .21*dot(vignette,vignette);
  float noise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor.rgb = c+(.5-noise)*.0042;
}
