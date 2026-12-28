/** Additional moving-lap probes. Keep review pacing separate from real-time measurements. */
export function coverageSettings(env, options) {
  const values = env.MARKS?.trim()
  const marks = values ? [...new Set(values.split(/[ ,]+/).map(Number))].sort((a, b) => a - b) : []
  if (
    marks.some((m) => !Number.isFinite(m) || m < 0) ||
    (marks.length && (options.stations || !options.readback || !(options.shotSpacing > 0)))
  ) {
    throw Error('MARKS needs a list of metres and JPEG readback on a moving ride')
  }
  const reviewHz = Number(env.REVIEW_HZ ?? 0)
  if (
    !Number.isInteger(reviewHz) ||
    reviewHz < 0 ||
    reviewHz > 60 ||
    (reviewHz && (options.stations || !options.advance || options.quality === 'auto'))
  ) {
    throw Error('REVIEW_HZ needs STEP > 0, fixed quality, a moving ride and a limit from 1 to 60')
  }
  return { marks, reviewHz }
}

// Several landmarks may fall in one simulation step. Save just one image.
export function markCrossings(marks, from) {
  let index = 0
  while (marks[index] <= from) index++
  return (at) => {
    const first = index
    while (marks[index] <= at) index++
    return first !== index
  }
}
