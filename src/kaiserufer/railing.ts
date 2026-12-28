// Upright bars between a base and two rails, drawn on one flat card. x counts
// bars along the card and y runs from 0 to 1 over its height. The coverage is
// the exact mean over a box as wide as the pixel's footprint, so bars narrower
// than a pixel keep their share of iron instead of flickering in and out.
// Scalar GLSL only: tools/kaiserufer/railing.test.ts runs this very source.
export const railCover = /*glsl*/ `
  float railBars(float x){
    return floor(x)*.224+clamp(fract(x)-.388,0.,.224);
  }
  float railSpan(float from,float to,float y,float w){
    return clamp((min(y+.5*w,to)-max(y-.5*w,from))/w,0.,1.);
  }
  float railCover(float x,float y,float wx,float wy){
    float bars=clamp((railBars(x+.5*wx)-railBars(x-.5*wx))/wx,0.,1.);
    float frame=clamp(1.-railSpan(.09,.95,y,wy)+railSpan(.782,.858,y,wy),0.,1.);
    return bars+frame-bars*frame;
  }
`

// Without MSAA a pixel is iron or not. Bars of two pixels or more keep their
// crisp edge at one half. Below that the limit spreads into a fixed screen
// pattern (interleaved gradient noise) that averages to the right share.
export const railLimit = /*glsl*/ `
  float railLimit(float px,float py,float wx,float wy){
    float fine=max(smoothstep(.112,.224,wx),smoothstep(.038,.076,wy));
    float grain=fract(52.9829189*fract(.06711056*px+.00583715*py));
    return mix(.5,.004+.992*grain,fine);
  }
`
