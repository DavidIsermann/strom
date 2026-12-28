// Absolute millimetres, delta encoded to keep both courses small.
export function unpack(deltas: number[][]) {
  let x = 0,
    z = 0,
    y = 0
  return deltas.map(([east, south, rise]) => {
    x += east
    z += south
    y += rise
    return { x: x / 1000, z: z / 1000, y: y / 1000 }
  })
}
