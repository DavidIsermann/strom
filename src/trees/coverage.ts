import type { Material, Vector2, Vector3, Vector4 } from 'three'

// Clumps of foliage across the height of a tree while its two silhouettes
// trade places. They span several pixels at every handover distance. Shrubs
// trade places closer by their distance scale, but are smaller still. Divide
// by that scale, or the edges of ever smaller clumps would fill the plant.
const clumps = 20
// Each silhouette is complete before the other one starts to open. This keeps
// the crown closed throughout the handover.
const overlap = 2.18

// Tilt the grid of the noise, so neither trunks nor the flat far silhouette
// run along it and show straight, blocky openings.
export const leafSpot = (distanceScale: string) => /* glsl */ `
  leafSpot = mat3(0.,.8,.6, -.8,.36,-.48, -.6,-.48,.64) * joint * (${clumps}./${distanceScale});
`

// Functions for the fragment stage. Kept to scalars and vector components, so
// coverage.test.ts can run this very source on the CPU.
export const leafFront = /* glsl */ `
  float leafHash(float x, float y, float z) {
    float a = fract(x*.1031);
    float b = fract(y*.1031);
    float c = fract(z*.1031);
    float s = a*(c+31.32) + b*(b+31.32) + c*(a+31.32);
    return fract((a+b+2.*s)*(c+s));
  }
  // Share of the pixel behind the front that opens a crown clump by clump.
  // The front is one pixel wide. A constant alpha across a whole crown would
  // leave the pattern to the graphics card, and some draw a fixed dot screen.
  float leafFront(vec3 p, vec3 dx, vec3 dy, float phase) {
    float ix = floor(p.x);
    float iy = floor(p.y);
    float iz = floor(p.z);
    float x = p.x-ix;
    float y = p.y-iy;
    float z = p.z-iz;
    float u = x*x*(3.-2.*x);
    float v = y*y*(3.-2.*y);
    float w = z*z*(3.-2.*z);
    float a = leafHash(ix,iy,iz);
    float b = leafHash(ix+1.,iy,iz)-a;
    float c = leafHash(ix,iy+1.,iz)-a;
    float d = leafHash(ix,iy,iz+1.)-a;
    float e = leafHash(ix+1.,iy+1.,iz)-a-b-c;
    float f = leafHash(ix,iy+1.,iz+1.)-a-c-d;
    float g = leafHash(ix+1.,iy,iz+1.)-a-b-d;
    float h = leafHash(ix+1.,iy+1.,iz+1.)-a-b-c-d-e-f-g;
    float order = a + b*u + c*v + d*w + e*u*v + f*v*w + g*w*u + h*u*v*w;
    // Exact slope of the noise, for an even edge at any size on screen.
    float su = 6.*x*(1.-x)*(b + e*v + g*w + h*v*w);
    float sv = 6.*y*(1.-y)*(c + e*u + f*w + h*u*w);
    float sw = 6.*z*(1.-z)*(d + f*v + g*u + h*u*v);
    float edge = max(.02, abs(su*dx.x+sv*dx.y+sw*dx.z) + abs(su*dy.x+sv*dy.y+sw*dy.z));
    // Most of the noise lies around one half. Spread the change evenly.
    float t = 2.*phase-1.;
    float level = .5 + .5*t*(.47+.53*t*t*t*t);
    return clamp((level*(1.+2.*edge)-edge-order)/edge+.5, 0., 1.);
  }
`

// A settled plant passes unchanged. Only the few in a handover run the noise.
export const leafBlend = /* glsl */ `
  vec3 spotX = dFdx(leafSpot), spotY = dFdy(leafSpot);
  float phase = clamp(treeBlend*${overlap}, 0., 1.);
  if (phase < 1.) diffuseColor.a *= leafFront(leafSpot,spotX,spotY,phase);
  if (diffuseColor.a < .01) discard;
`

// Keep the mirror on the same live rider position and horizon as the colour pass.
// Grunewald has a different horizon at each root instead of one per material.
export const treeViews = new WeakMap<
  Material,
  { viewer: Vector3; horizon: Vector2 | null; ranges: Vector4 }
>()
export const forestHorizon = /* glsl */ `
    float edge = detail.z > 1. ? 240. : 220. + 880. * pow(fract(dot(instanceMatrix[3].xz,vec2(.34765625,.12890625))),3.);
    vec2 vanishing = vec2(edge*.76,edge);
`

// No second silhouette of the same plant closes the gaps at its last visible
// distance. Other plants or the skyline may well stand behind it, because sight
// distances differ from plant to plant, but a blend would stay see-through for
// up to hundreds of metres. Let the plant grow from its root with a solid
// outline instead. The square root keeps the area of the former blend.
export const treeGrowth = /* glsl */ `
  float grown = sqrt(clamp((1.-smoothstep(vanishing.x,vanishing.y,d))*${overlap}, 0., 1.));
  transformed *= grown;
`

// All inputs and close endpoints live in plant coordinates. Morph before
// applying fork lift, lean and wind, in both the depth and the colour pass.
export const endAttributes = /* glsl */ `
  attribute vec3 endPosition;
  attribute vec3 endNormal;
  attribute vec3 endColor;
  attribute vec4 endSurface;
`

export const foldShape = /* glsl */ `
  vec3 joint = mix(position,endPosition.xyz,fold);
  vec3 axisNormal = mix(normal,endNormal,fold);
  vMapUv = mix(vMapUv,endSurface.xy,fold);
`
