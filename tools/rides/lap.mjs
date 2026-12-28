// Browser-side full-scene test. No BLE, media input, user profile or journal.
import { createWorld } from '../../src/world/renderer'
import { circuits, limitFrom } from '../../src/world/course'
import { defaults } from '../../src/training/profile'
import { RideEngine } from '../../src/ride'
import { DrinkSequence } from '../../src/training/drink'
import { startSightCheck } from './sight.mjs'
import { markCrossings } from './coverage.mjs'

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const round = (x) => Math.round(x * 100) / 100
function describe(samples) {
  const values = samples.slice().sort((a, b) => a - b)
  const p = (q) => round(values[Math.min(values.length - 1, Math.floor(values.length * q))] ?? 0)
  return {
    frames: values.length,
    p50: p(0.5),
    p95: p(0.95),
    p99: p(0.99),
    max: p(1),
    over33: values.filter((t) => t > 33.8).length,
    over50: values.filter((t) => t > 50.5).length,
    over100: values.filter((t) => t > 100.5).length,
  }
}

function cameraAudit(canvas, shotSpacing) {
  const preview = document.createElement('canvas'),
    probe = document.createElement('canvas')
  preview.width = 560
  preview.height = Math.round((preview.width * innerHeight) / innerWidth)
  probe.width = 72
  probe.height = 42
  const p = preview.getContext('2d', { alpha: false }),
    ctx = probe.getContext('2d', { willReadFrequently: true, alpha: false })
  const readings = [],
    unexpected = []
  let last = -Infinity,
    saved = -Infinity,
    previous
  const output = []
  let lastImage = -Infinity
  return {
    readings,
    unexpected,
    output,
    take(s, force = false) {
      if (!force && s - last < 20) return false
      last = s
      ctx.drawImage(canvas, 0, 0, probe.width, probe.height)
      const pixel = ctx.getImageData(0, 0, probe.width, probe.height).data
      let min = 255,
        max = 0,
        sum = 0,
        total2 = 0,
        delta = 0
      for (let i = 0; i < pixel.length; i += 4) {
        const value = (pixel[i] + 2 * pixel[i + 1] + pixel[i + 2]) / 4
        min = Math.min(min, value)
        max = Math.max(max, value)
        sum += value
        total2 += value * value
        if (previous) delta += Math.abs(pixel[i + 1] - previous[i + 1])
      }
      previous = pixel
      const count = pixel.length / 4
      const avg = sum / count,
        contrast = Math.sqrt(Math.max(0, total2 / count - avg ** 2))
      const report = {
        at: round(s),
        avg: round(avg),
        contrast: round(contrast),
        delta: round(delta / count),
        min,
        max,
      }
      readings.push(report)
      const suspicious = avg < 17 || avg > 245 || max - min < 26 || contrast < 8 || delta / count > 79
      if (suspicious) unexpected.push(report)
      if (suspicious || force || s - saved >= shotSpacing) {
        saved = s
        p.drawImage(canvas, 0, 0, preview.width, preview.height)
        // File names are integral metres. A second request in the same
        // metre would otherwise race the first write and inflate the count.
        if (shotSpacing > 0 && lastImage !== Math.round(s)) {
          lastImage = Math.round(s)
          output.push(window.saveShot(lastImage, preview.toDataURL('image/jpeg', 0.88)))
        }
      }
      return true
    },
  }
}

export async function lap({
  stations,
  stationTime,
  renderSamples,
  route,
  camera,
  quality,
  light,
  advance,
  from,
  until,
  shotSpacing,
  marks = [],
  reviewHz = 0,
  kit,
  athlete,
  watts,
  readback,
  sight,
}) {
  const profile = {
    ...defaults,
    route,
    camera,
    quality,
    light,
    rider: { ...defaults.rider, kit, athlete },
  }
  const course = circuits[route]
  const engine = new RideEngine(profile, (d) => course.grade(d + from), limitFrom(course, from))
  const drink = new DrinkSequence()
  drink.reset(0, true)
  const canvas = document.querySelector('canvas')
  const view = cameraAudit(canvas, stations ? 0 : shotSpacing)
  const start = performance.now()
  const world = await createWorld(canvas, profile)
  const created = round(performance.now() - start)
  let inspection
  try {
    const gl = canvas.getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const device = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    if (stations) {
      // Jump cuts have their own clock. Each gap resets the chase camera and the
      // world clock is explicit, so A/B captures also align on software renderers.
      const frames = []
      for (const distanceM of stations) {
        if (distanceM > course.length) throw Error('Position outside ' + route)
        const motion = {
          distanceM,
          worldSeconds: stationTime ?? 24 + distanceM / 7,
          speedMps: 7,
          cadenceRpm: 82,
          effort: 0.47,
          moving: true,
        }
        const now = 1000 + frames.length * (1000 + (1000 * (renderSamples || 0)) / 30)
        // Exclude the deliberately long gaps from adaptive resolution.
        world.draw(now, motion, 'ride', 0, true)
        await nextFrame()
        world.draw(now + 16, motion, 'ride', 0, true)
        const { resolution, calls, triangles } = world.stats
        if (!calls || triangles < 400 || gl.isContextLost()) throw Error('Invalid frame at ' + distanceM)
        const png = canvas.toDataURL('image/png')
        view.take(distanceM, true)
        await window.saveShot(distanceM, png)
        const frame = { distanceM, worldSeconds: motion.worldSeconds, resolution, calls, triangles }
        if (renderSamples) {
          // A synchronous one-pixel read makes the driver finish each complete
          // render before we stop the timer. These are isolated job latencies,
          // distinct from requestAnimationFrame cadence in an interactive ride.
          const pixel = new Uint8Array(4)
          const drawMs = []
          const live = { ...motion }
          const steps = renderSamples + 2
          for (let i = 1; i <= steps; i++) {
            live.worldSeconds = motion.worldSeconds + i / 30
            live.distanceM = motion.distanceM + (motion.speedMps * i) / 30
            const t0 = performance.now()
            world.draw(now + 16 + (1000 * i) / 30, live, 'ride', 0, true)
            gl.readPixels(canvas.width >> 1, canvas.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
            const elapsed = performance.now() - t0
            if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('Readback failed')
            if (i > 2) drawMs.push(round(elapsed))
            if (i % 8 === 0) await nextFrame()
          }
          frame.render = { ...describe(drawMs), drawMs }
        }
        console.info(JSON.stringify(frame))
        frames.push(frame)
      }
      return { route, device, frames, created, readings: view.readings, unexpected: view.unexpected }
    }
    const finish = Math.min(until || Infinity, course.length + 2)
    if (!Number.isFinite(finish) || finish <= from) throw Error('Streckenabschnitt ungültig')
    const all = [],
      clean = [],
      submit = [],
      frameGaps = [],
      sizes = [],
      drinks = []
    const blocks = [],
      buckets = {}
    let lastSize = '',
      lastAt = from,
      last = 0,
      largestStep = 0
    let peakCalls = 0,
      peakTriangles = 0,
      startLap = 0,
      withRead = false,
      inDrink = false,
      elapsed = 0,
      nextReport = from + 500
    const draw = (time, step) => {
      const powerW = watts + Math.round(13 * Math.sin(elapsed * 0.21))
      const cadenceRpm = 83 + 5 * Math.sin(elapsed * 0.18)
      const f = step ? engine.advance(step, { powerW, cadenceRpm }) : engine.frame
      elapsed = f.seconds
      const distanceM = from + f.distanceM
      drink.advance(f.seconds, f.speedMps, powerW / profile.ftp, distanceM, course)
      const phase = drink.phase(f.seconds)
      if (phase > 0 && !inDrink) drinks.push(round(distanceM))
      inDrink = phase > 0
      const before = performance.now()
      world.draw(time, {
        speedMps: f.speedMps,
        worldSeconds: elapsed,
        distanceM,
        cadenceRpm,
        effort: (powerW / profile.ftp) * 0.67,
        drinkPhase: phase,
        moving: true,
      })
      const { resolution, calls, triangles } = world.stats
      const runtime = performance.now() - before
      if (
        !Number.isFinite(f.distanceM + f.speedMps + f.gradePercent) ||
        !calls ||
        triangles < 400 ||
        gl.isContextLost()
      )
        throw Error('Invalid frame at ' + distanceM + ' m')
      if (resolution !== lastSize) {
        sizes.push([round(distanceM), resolution])
        lastSize = resolution
      }
      peakCalls = Math.max(calls, peakCalls)
      peakTriangles = Math.max(triangles, peakTriangles)
      if (step) submit.push(runtime)
      return distanceM
    }
    const firstCall = performance.now()
    const first = () => draw(firstCall, 0)
    if (sight) inspection = startSightCheck(first)
    else first()
    gl.finish()
    const firstSubmit = round(performance.now() - firstCall)
    if (readback) view.take(from, true)
    for (let i = 0; i < 36; i++) draw(await nextFrame(), 0)
    last = startLap = await nextFrame()
    console.info(
      JSON.stringify({ route, created, firstSubmit, startup: round(startLap - start), device, sizes }),
    )
    const crossed = markCrossings(marks, from)
    let at = from
    for (;;) {
      // Fixed simulation seconds per frame for accelerated coverage, wall time for real-time rides.
      const dt = advance || Math.min(0.5, (all.at(-1) ?? 16.67) / 1000)
      at = draw(last, dt)
      largestStep = Math.max(largestStep, at - lastAt)
      const incident = inspection?.take(at)
      const landmark = crossed(at)
      withRead = (readback && view.take(at, incident || landmark || at >= finish)) || sight
      if (at >= nextReport) {
        console.info(
          JSON.stringify({
            route,
            at: round(at),
            seconds: round(elapsed),
            p95: describe(all.slice(-500)).p95,
            frames: all.length,
            size: lastSize,
          }),
        )
        nextReport += 500
      }
      let now = await nextFrame()
      // Yield extra refresh periods between frames on the shared review GPU.
      // Virtual time and the number of distance samples stay unchanged.
      while (reviewHz && now - last < 1000 / reviewHz - 0.5) now = await nextFrame()
      const delay = now - last
      last = now
      lastAt = at
      if (delay <= 0) continue
      all.push(delay)
      if (!withRead) clean.push(delay)
      if (delay > 50.5)
        frameGaps.push({
          at: round(at),
          start: round(now - delay),
          dt: round(delay),
          submitted: round(submit.at(-1)),
          read: withRead,
        })
      const km = Math.floor(at / 1000)
      ;(buckets[km] ??= []).push(delay)
      if (at >= finish) break
    }
    const duration = (last - startLap) / 1000
    for (const [km, list] of Object.entries(buckets)) blocks.push({ km: Number(km), ...describe(list) })
    await Promise.all(view.output)
    return {
      route,
      length: round(course.length),
      from,
      end: round(at),
      largestStep: round(largestStep),
      duration: round(duration),
      elapsed: round(elapsed),
      device,
      created,
      firstSubmit,
      startedAt: round(start),
      warmup: round(startLap - start),
      peakCalls,
      peakTriangles,
      fps: reviewHz ? null : round(all.length / duration),
      sizes,
      drinks,
      all: describe(all),
      noProbe: describe(clean),
      submit: describe(submit),
      blocks,
      frameGaps,
      sight: inspection?.report,
      images: view.output.length,
      readings: view.readings,
      unexpected: view.unexpected,
    }
  } finally {
    inspection?.dispose()
    world.dispose()
  }
}
