import { BufferAttribute } from 'three'
import type { PartTile } from './tiles'

/** Distance from the rider to the tile bounds in metres. Each level is complete
 * at the first value, exactly where whole tiles used to pop in, and still
 * fully hidden at the second. Bands must not overlap: a tile moves one level at a time. */
export const bands = [
  [1480, 1540], // Silhouette
  [940, 1080], // Regular houses
  [540, 595], // Outbuildings
  [255, 295], // Relief
] as const

/** Completed levels plus the eased share of the one currently rising, 0 to 4. */
export function levelAt(d2: number) {
  let level = 0
  for (const [near, far] of bands) {
    if (d2 >= far * far) break
    if (d2 <= near * near) {
      level++
      continue
    }
    const t = (far - Math.sqrt(d2)) / (far - near)
    return level + t * t * (3 - 2 * t)
  }
  return level
}

// The survey places each part on one terrain sample. Leave room for the
// lower ground on the downhill side.
const margin = 1.5

/** Per vertex: 4 * tile + level, then the height in decimetres to sink out of sight. */
export function addRise({ geometry, counts, parts }: PartTile, tile: number) {
  const { array: xyz, count } = geometry.getAttribute('position')
  const index = geometry.index!.array
  const data = new Uint16Array(2 * count)
  for (const { first, end, ground } of parts) {
    let top = ground
    for (let i = first; i < end; i++) top = Math.max(top, xyz[3 * i + 1])
    const drop = Math.ceil(10 * (top - ground + margin))
    for (let i = first; i < end; i++) data[2 * i + 1] = drop
  }
  let level = 0
  for (let i = 0; i < index.length; i++) {
    while (i >= counts[level]) level++
    data[2 * index[i]] = 4 * tile + level
  }
  geometry.setAttribute('northRise', new BufferAttribute(data, 2))
}

/** Four tiles share a vector, so the lap fits the smallest WebGL2 uniform budget. */
export const riseLevels = (tiles: number) => new Float32Array(4 * Math.max(1, Math.ceil(tiles / 4)))

export const riseVertex = (length: number) => /* glsl */ `
  attribute vec2 northRise;
  uniform vec4 riseLevels[${length / 4}];

  // Buildings come up out of the ground. Relief starts inside its own wall or
  // roof and moves out along the line of sight, so it does not slide down the facade.
  // No fragment is discarded, which keeps hidden surface removal on tile-based GPUs.
  void riseFromGround(inout vec3 p) {
    int id=int(northRise.x+.5);
    int tile=id>>2;
    int level=id&3;
    float hidden=1.-clamp(riseLevels[tile>>2][tile&3]-float(level),0.,1.);
    if(hidden==0.) return;
    if(level<3) p.y-=hidden*.1*northRise.y;
    else p+=hidden*(2.8*normalize(p-cameraPosition)-vec3(0.,1.6,0.));
  }
`
