// Compare the green channel of the upper canopy. Track local changes as well
// as isolated pixels: a dissolving branch can be small next to the whole sky.
export function compareCanopy(before, after, width, height) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    before?.length !== 4 * width * height ||
    after?.length !== 4 * width * height
  )
    throw Error('Expected two equally sized non-empty RGBA crops')
  const columns = Math.ceil(width / 32)
  const blocks = new Uint32Array(columns * Math.ceil(height / 32))
  let changed = 0,
    large = 0,
    total = 0
  for (let y = 0, i = 1; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      const delta = Math.abs(before[i] - after[i])
      if (delta > 10) changed++
      if (delta > 60) large++
      total += delta
      blocks[(y >> 5) * columns + (x >> 5)] += delta
    }
  }
  // A partial border tile is padded with zero changes, like a complete 32 by 32 tile.
  let peak = 0
  for (let i = 1; i < blocks.length; i++) if (blocks[i] > blocks[peak]) peak = i
  return {
    changed,
    large,
    mean: total / (width * height),
    block: blocks[peak] / 1024,
    x: (peak % columns) * 32,
    y: Math.floor(peak / columns) * 32,
  }
}

// Use one camera pose, simulation tick, sun angle and wind phase for both
// images. Only the position used by tree batches advances on the second pass.
// This also exercises real instance uploads and shadow material variants.
export function comparePasses(pixels) {
  const groups = []
  const pending = []
  let enabled = false,
    previous,
    pair
  return {
    trees(stage) {
      const update = stage.update.bind(stage)
      groups.push(stage.root.name)
      stage.update = (x, z, time, station) => {
        if (!enabled) return update(x, z, time, station)
        pending.push(() => update(x, z, time, station))
        update(previous.x, previous.z, time, station)
      }
      return stage
    },
    film(film) {
      const render = film.draw.bind(film)
      film.draw = (...args) => {
        render(...args)
        if (!enabled) return
        if (!pending.length || pair) throw Error('Expected advancing trees and one film pass')
        const before = pixels()
        for (const update of pending) update()
        pending.length = 0
        render(...args)
        pair = [before, pixels()]
      }
      return film
    },
    sample(from, draw) {
      if (enabled) throw Error('A canopy comparison cannot contain another sample')
      previous = from
      pair = null
      enabled = true
      try {
        draw()
        if (!pair) throw Error('Canopy comparison needs the graded scene')
        return pair
      } finally {
        enabled = false
        pending.length = 0
      }
    },
    groups,
  }
}
