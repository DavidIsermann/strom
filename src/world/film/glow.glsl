varying vec2 coord;
uniform sampler2D radiance;
uniform vec2 pixel;
vec3 bright(vec2 offset) {
  vec3 rgb = max(vec3(0.),texture2D(radiance, coord+offset*pixel).rgb);
  float y = dot(rgb,vec3(.2126,.7152,.0722));
  float w = smoothstep(.83,2.4,y);
  return min(rgb,vec3(8.)) * w;
}
void main() {
  vec3 c = bright(vec2(-1.,1.)) + bright(vec2(1.,1.)) + bright(vec2(-1.,-1.)) + bright(vec2(1.,-1.));
  gl_FragColor=vec4(c*.25,1.);
}
