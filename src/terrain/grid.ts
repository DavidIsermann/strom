/** The offline builder imports these extents as well. Grid spacing is one metre. */
function grid(file: string, X: number, Z: number, columns: number, rows: number, texel: number, chunksX: number) {
  const W = columns * 128, H = rows * 128
  return {
    file, X, Z, W, H, texel, stride: W + 1, vertices: (W + 1) * (H + 1),
    chunkWidth: W / chunksX, chunkDepth: H / 5,
    textureWidth: W / texel, textureHeight: H / texel,
  }
}

export const rhine = grid('rhine.bin', -2304, -2816, 24, 40, 1, 4)
export const north = grid('north.bin', -3584, -3584, 35, 45, 1.25, 5)

// In metres. Parent discs contain the entire blend band of both children.
export const blendWidth = 6
export const rebuildStep = 5
