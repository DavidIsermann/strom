// Half-resolution ambient obscurance. Reconstruct in camera space to keep
// the sampling radius in metres, including during off-axis lobby shots.
varying vec2 coord;
uniform highp sampler2D depth;
uniform vec2 pixel;
uniform vec2 zRange;
uniform vec4 frustum;
float eyeDepth(vec2 uv) {
  return 1. / mix(zRange.x, zRange.y, texture2D(depth,uv).r);
}
vec3 locate(vec2 uv) {
  return vec3(uv*frustum.xy+frustum.zw, -1.) * eyeDepth(uv);
}
vec3 slope(vec3 p, vec2 uv, vec2 duv) {
  vec3 left = p - locate(uv - duv);
  vec3 right = locate(uv + duv) - p;
  return abs(left.z)<abs(right.z) ? left : right;
}
void main() {
  vec2 uv = (floor(coord / pixel)+.5)*pixel;
  vec3 p = locate(uv);
  float z = -p.z;
  if (z > 90.) {
    gl_FragColor = vec4(0.,z,0.,1.);
    return;
  }
  vec3 n = normalize(cross(slope(p,uv,vec2(pixel.x,0.)), slope(p,uv,vec2(0.,pixel.y))));
  float angle = 6.2831853 * fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 dir = vec2(cos(angle),sin(angle));
  // Golden-angle sequence. Aim at seams and contact with the ground, not outlines.
  const mat2 turn = mat2(-.73737,.67549,-.67549,-.73737);
  float radius = clamp(z * .080, .28, 1.48);
  float size = min(.085, radius / (z * frustum.y));
  float occ = 0.;
  for(int i=0;i<12;i++){
    dir = turn * dir;
    float f = (float(i)+1.)/12.;
    vec2 sampleUv = uv + dir * (size * (f * .6 + .4*f*f) / pixel.y + 1.25) * pixel;
    vec3 d = locate((floor(sampleUv/pixel)+.5)*pixel) - p;
    float d2 = max(dot(d,d),1.e-6);
    float facing = (dot(n,d) - .0025 - z*.00022) * inversesqrt(d2);
    occ += max(0.,facing-.07)*max(0.,1.-d2/(radius*radius));
  }
  float occlusion = min(.61,occ * (.20 - .09*smoothstep(12.,60.,z)));
  gl_FragColor = vec4(occlusion*(1.-smoothstep(50.,90.,z)),z,0.,1.);
}
