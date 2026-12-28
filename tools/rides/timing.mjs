/** Optional, test page only. Measure UI responsiveness independently of riding FPS.
 * Stop watching as soon as both the scene and the first watt value are visible. */
export function monitorBoot() {
  const events = {
    connect: 0,
    firstWatts: 0,
    requested: 0,
    ready: 0,
    longestTick: 0,
    prematureStart: false,
    stages: [],
  }
  window.stromBoot = events
  const now = () => Math.round(performance.now())
  let previous = now()
  function tick() {
    const time = now()
    events.longestTick = Math.max(events.longestTick, time - previous)
    previous = time
  }
  const beat = setInterval(tick, 35)
  const controller = new AbortController()
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('[aria-label="Smarttrainer"] .device-link')) events.connect = now()
    },
    { capture: true, signal: controller.signal },
  )
  const observer = new MutationObserver(() => {
    const stage = document.querySelector('.assembly')?.dataset.stage
    if (stage && events.stages.at(-1)?.name !== stage) events.stages.push({ name: stage, ms: now() })
    if (!events.requested && document.querySelector('main[data-world="loading"]'))
      events.requested = now()
    if (!events.ready && document.querySelector('main[data-world="ready"]')) {
      events.ready = now()
      clearInterval(beat)
      tick()
    }
    const reading = document.querySelector('[aria-label="Smarttrainer"] .sensor-data b')
    if (!events.firstWatts && /^\d+ W$/.test(reading?.textContent ?? '')) events.firstWatts = now()
    if (
      !events.ready &&
      document.querySelector('main:is([data-phase="riding"], [data-phase="waiting"])')
    )
      events.prematureStart = true
    if (events.ready && events.firstWatts) {
      controller.abort()
      observer.disconnect()
    }
  })
  observer.observe(document, {
    attributes: true,
    attributeFilter: ['data-stage', 'data-world', 'data-phase'],
    subtree: true,
    characterData: true,
    childList: true,
  })
}

/** Executed in the test page *after* saving. Keep the rig out of the
 * render loop. The samples already skip inactive and paused frames. */
export function drawnFrames(log = window.stromTest) {
  const { times, ...rest } = log
  const windows = []
  let elapsed = 0,
    start = 0,
    over20 = 0,
    over33 = 0
  for (let i = 0; i < times.length; i++) {
    const ms = times[i]
    elapsed += ms
    const index = Math.floor(start / 10000)
    const interval = (windows[index] ??= {
      fromMs: Math.round(start),
      toMs: 0,
      frames: 0,
      over20: 0,
      max: 0,
    })
    interval.toMs = Math.round(elapsed)
    interval.frames++
    if (ms > 20) {
      interval.over20++
      over20++
    }
    if (ms > 33.8) over33++
    if (ms > interval.max) interval.max = Math.round(ms * 10) / 10
    start = elapsed
  }
  const sorted = times.slice().sort((a, b) => a - b)
  const p = (q) =>
    Number((sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0).toFixed(2))
  return {
    ...rest,
    seconds: elapsed / 1000,
    fps: elapsed > 0 ? Math.round((1e5 * times.length) / elapsed) / 100 : 0,
    intervals: times.length,
    p50: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    max: p(1),
    over20,
    over33,
    over50: rest.missed.length,
    windows: windows.filter(Boolean),
  }
}

/** Approximate positions of frame intervals from the *same* ride's CSV.
 * A one-second sample is not a GPS fix. Screen timestamps start at the
 * first rendered frame and can trail the first or resumed sensor reading. */
export function locateIntervals(metrics, samples) {
  if (!samples.length) throw Error('Missing samples for frame analysis')
  const metres = (atMs) => {
    const at = atMs / 1000
    let i = 0,
      end = samples.length - 1
    while (i < end) {
      const m = (end + i) >> 1
      if (Number(samples[m][3]) < at) i = m + 1
      else end = m
    }
    const before = i ? Number(samples[i - 1][3]) : 0
    const start = i ? Number(samples[i - 1][9]) : 0
    const t = Math.max(0, Math.min(1, (at - before) / (Number(samples[i][3]) - before)))
    return Math.round(start + t * (Number(samples[i][9]) - start))
  }
  for (const band of metrics.windows) {
    band.fromM = metres(band.fromMs)
    band.toM = metres(band.toMs)
  }
  for (const gap of metrics.missed) {
    gap.startM = metres(gap.activeMs - gap.ms)
    gap.endM = metres(gap.activeMs)
  }
}
