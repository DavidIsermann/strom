export type Ground = (x: number, z: number) => number
export type Point = [x: number, z: number]
export type Bed = 'soil' | 'sand' | 'grit' | 'tar' | 'slab' | 'sett'
export type Arm = [
  way: number,
  s: number,
  edge: number,
  width: number,
  bed: Bed,
  start: Point,
  ...axis: Point[],
]
export type Flight = [foot: Point, head: Point]
export type Feature =
  | 'shared'
  | 'cross'
  | 'fischer'
  | 'krone'
  | 'schwarz'
  | 'postfenn'
  | 'schildhorn'
  | 'trail'
  | 'mile'
  | 'stone'
  | 'wood'
  | 'ferry'
  | 'map'
  | 'havelMap'
  | 'cycle'
  | 'seat'
  | 'bench'
  | 'timber'
  | 'trunk'
  | 'postbox'
  | 'bin'
  | 'bollard'
  | 'bar'
  | 'gate'
export type Place = [
  osm: number,
  kind: Feature,
  s: number,
  x: number,
  z: number,
  yaw: number,
  span: number,
]
