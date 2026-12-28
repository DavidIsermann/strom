#version 330
// Weathered volcanic setts, Rhine quay wall and blue wave paving, units in metres.
uniform float size;
uniform int samples;
uniform int variant;
layout(location=0) out vec4 colour;
layout(location=1) out vec4 normal;
float hash(vec2 p) {
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
}
float noise(vec2 p,float count) {
    vec2 grid=p*count;
    vec2 f=fract(grid);
    f=f*f*(3.-2.*f);
    vec2 a=mod(floor(grid),count), b=mod(a+1.,count);
    return mix(mix(hash(a),hash(vec2(b.x,a.y)),f.x),mix(hash(vec2(a.x,b.y)),hash(b),f.x),f.y);
}
vec2 surface(vec2 p) {
    float wide=noise(p,7.);
    float medium=noise(p,40.);
    float grit=noise(p,440.);
    float sand=noise(p,1200.);
    float tiny=noise(p,2000.);
    float weather=.37*medium+.28*noise(p,16.)+.2*wide+.15*noise(p,96.);
    float speck=.56*(sand-.5)+.39*(grit-.5)+.38*(tiny-.5);
    float base=.1*(wide-.5)+.1*(medium-.5)+.59*speck;
    float height=.0007*grit+.001*medium+.00085*sand+.00038*tiny;
    if(variant==2) {
        float seam=abs(p.x-.44-.027*(noise(p,22.)-.5)-.007*medium-.045*wide-.0035*grit);
        float crack=(1.-smoothstep(.00035,.0016,seam))*smoothstep(.42,.66,wide);
        float black=.18*crack+.055*smoothstep(.71,.81,grit);
        return vec2(base*.58-black+.039*(weather-.5),height-.0012*crack);
    }
    vec2 gridSize=variant==0?vec2(16.,8.):variant==1?vec2(6.,12.):vec2(35.,34.);
    vec2 grid=p*gridSize;
    if (variant==0)grid.y+=.163*sin(6.2831853*grid.x*.5);
    grid.x+=mod(floor(grid.y),2.)*.5;
    float block=hash(mod(floor(grid),gridSize));
    vec2 boundary=(.5-abs(fract(grid)-.5))/gridSize*4.;
    float d=min(boundary.x,boundary.y);
    float wear=(grit-.5)*.004+(sand-.5)*.002+(.5-medium)*.004;
    float m=variant==1?.008:variant==0?.003:.005;
    float face=smoothstep(.0001,m*1.65,d+wear);
    float bevel=smoothstep(m*.4,m*3.,d+wear);
    float local=.78*face+.22*bevel;
    float age=variant==1?.19:.115;
    return vec2(age*(block-.5)+.14*(weather-.5)+base*.66-.14*(1.-local),
                height+.002*(block-.5)+local*(variant==1?.011:.0055));
}
void main() {
    vec2 p=gl_FragCoord.xy/size;
    float c=0.;
    vec2 slope=vec2(0.);
    float stepSize=.6/size;
    for(int y=0;y<samples;y++) for(int x=0;x<samples;x++){
        vec2 q=p+((vec2(x,y)+.5)/float(samples)-.5)/size;
        vec2 m=surface(q);
        c+=m.x;
        slope.x+=surface(q+vec2(stepSize,0.)).y-m.y;
        slope.y+=surface(q+vec2(0.,stepSize)).y-m.y;
    }
    float total=float(samples*samples);
    slope/=total*4.*stepSize;
    vec3 stone=variant==0?vec3(.385,.42,.465):variant==1?vec3(.53,.515,.476):
               variant==2?vec3(.355,.353,.35):vec3(.49,.47,.44);
    colour=vec4(stone+c/total,1.);
    normal=vec4(.5*normalize(vec3(-slope,1.))+.5,1.);
}
