const layers = ['major', 'minor', 'local', 'rail', 'parks', 'woods', 'water', 'urban'] as const
type Paths = Record<(typeof layers)[number], string>
type Group = Partial<Paths> & { bounds: number[] }

type Atlas = Record<'shared' | 'near' | 'overview', Group[]>

/**
 * SVG paths in course metres (+x east, +z south). Clip with the SVG viewport.
 * Use evenodd for fills. The Rhine also uses a separate strip between the surveyed banks.
 */
export function localMap(map: Atlas) {
  return function cartography(
    xMin: number,
    zMin: number,
    xMax: number,
    zMax: number,
    detail: 'near' | 'overview',
  ): Paths {
    const paths = {
      major: '',
      minor: '',
      local: '',
      rail: '',
      parks: '',
      woods: '',
      water: '',
      urban: '',
    }
    const span = Math.max(xMax - xMin, zMax - zMin)
    if (!Number.isFinite(span) || xMin >= xMax || zMin >= zMax) return paths

    // 1.6 km at 200 px and the city overview at 500 px are both about 8–10 m/px.
    const level = detail === 'overview' && span > 6000 ? map.overview : map.near
    for (const groups of [map.shared, level]) {
      for (const group of groups) {
        const b = group.bounds
        if (b[0] > xMax || b[1] > zMax || b[2] < xMin || b[3] < zMin) continue
        for (const layer of layers) {
          const d = group[layer]
          if (d) paths[layer] += d
        }
      }
    }
    return paths
  }
}
