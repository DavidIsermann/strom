import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { build } from 'vite'

const output = join(homedir(), '.cache/strom-review/ambience')
const save = process.argv.includes('--wav')
const layers = process.argv.includes('--layers') ? await readFile('public/atmo/riverside.mp3') : null
const [bundle] = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'sound-probe',
      resolveId: (id) => (id === 'sound-probe' ? id : null),
      load: (id) =>
        id === 'sound-probe'
          ? `
      export { localSoundscape } from '/src/ambience/recordings.ts'
      export { createMix, volumes } from '/src/ambience/mix.ts'
      export { rideSound } from '/src/training/sound.ts'
      export { standardGearing } from '/src/training/cadence.ts'
      export { circuits } from '/src/world/course.ts'
    `
          : null,
    },
  ],
  build: {
    write: false,
    target: 'es2022',
    rolldownOptions: { input: 'sound-probe' },
    lib: { entry: 'sound-probe', formats: ['es'] },
  },
})

const scenes = {
  burgplatz: { route: 'city', start: -12, duration: 16 },
  rheinknie: { route: 'city', start: 2660, duration: 14, coast: true },
  pappelwald: { route: 'north', start: 4660, duration: 13, coast: true },
  hafen: { route: 'long', start: 16730, duration: 17 },
  u75: { route: 'city', start: 8610, clock: 294, duration: 16 },
  linie218: { route: 'havel', start: 8710, duration: 17, speed: 9.25 },
}

function wav(pcm, rate) {
  const header = Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(pcm.length + 36, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(2, 22)
  header.writeUInt32LE(rate, 24)
  header.writeUInt32LE(rate * 4, 28)
  header.writeUInt16LE(4, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

const browser = await chromium.launch({ channel: 'chrome', chromiumSandbox: true, headless: true })
try {
  const page = await browser.newPage()
  // Serve the production module and its actual Vite worker only in memory.
  await page.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/atmo/riverside.mp3' && layers)
      return route.fulfill({ contentType: 'audio/mpeg', body: layers })
    const entry = bundle.output.find((file) => '/' + file.fileName === path)
    return route.fulfill(
      entry
        ? { contentType: 'text/javascript', body: entry.code ?? entry.source }
        : { contentType: 'text/html', body: '<!doctype html><title>Fahrt</title>' },
    )
  })
  await page.goto('http://localhost/')
  await page.evaluate(async (entry) => {
    window.probe = await import(entry)
    window.contexts = []
    window.workers = 0
    window.AudioContext = class extends AudioContext {
      constructor(options) {
        super(options)
        contexts.push(this)
      }
      setSinkId(id) {
        window.connectedOutputs = (window.connectedOutputs ?? 0) + 1
        if (window.rejectOutput) return Promise.reject(Error('speaker-selection disabled'))
        if (id !== '') throw Error('should only use the default device')
        return super.setSinkId(id).catch((error) => {
          window.outputError = error.name
          throw error
        })
      }
      createBufferSource() {
        this.started = true
        return super.createBufferSource()
      }
    }
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        window.workers++
        this.addEventListener('message', (e) => {
          window.sounds = e.data
        })
      }
      terminate() {
        window.workers--
        super.terminate()
      }
    }
    window.ride = {
      profile: { ...probe.standardGearing, sound: true },
      course: probe.circuits.city,
      running: false,
      distance: 45,
      frame: { seconds: 5, speedMps: 9, powerW: 170, cadenceRpm: 80 },
      subscribe(fn) {
        this.notify = fn
        return () => {
          delete this.notify
        }
      },
    }
    window.disposeRide = probe.rideSound(ride)
    if (contexts.length) throw Error('audio outside a ride')
    ride.running = true
    ride.notify()
  }, '/' + bundle.output[0].fileName)
  await page.waitForFunction(
    () => {
      // Chrome with no audio device may reject switching from a silent sink.
      // In that case the active graph must belong to the replacement context.
      const current = contexts.at(-1)
      return window.sounds && current?.started && current.state === 'running' && current.sinkId === ''
    },
    null,
    { timeout: 10000 },
  )
  const outputError = await page.evaluate(async () => {
    function check(step, active, pending = 0) {
      const open = contexts.filter((ctx) => ctx.state !== 'closed').length
      if (open !== active || workers !== pending)
        throw Error(step + ': ' + open + ' contexts, ' + workers + ' workers')
    }
    check('riding', 1)
    if (window.connectedOutputs !== 1) throw Error('Did not open default output asynchronously')
    const refused = window.outputError
    if (contexts.length !== (refused ? 2 : 1)) throw Error('Unexpected audio output retries')
    ride.running = false
    ride.notify()
    check('pause', 0)
    ride.running = true
    ride.notify()
    check('resume', 1, 1)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    ride.notify()
    check('hidden during preparation', 0)
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    check('visible', 1, 1)
    ride.profile.sound = false
    ride.notify()
    check('disabled', 0)
    ride.profile.sound = true
    ride.profile.bikeVolume = 0
    ride.profile.ambientVolume = 0
    ride.notify()
    check('both sliders muted', 0)
    ride.profile.ambientVolume = 0.4
    ride.notify()
    check('ambience only', 1, 1)
    window.dispatchEvent(new Event('pagehide'))
    ride.notify()
    check('page hidden', 0)
    window.dispatchEvent(new Event('pageshow'))
    check('page restored', 1, 1)
    ride.running = false
    ride.notify()
    // Start afresh so that the forced refusal runs even on headless Linux,
    // where this ride may already be using the single-context fallback.
    disposeRide()
    check('before forced refusal', 0)
    window.rejectOutput = true
    window.disposeRide = probe.rideSound(ride)
    ride.running = true
    const before = contexts.length
    ride.notify()
    await new Promise((resolve) => setTimeout(resolve, 0))
    check('fallback to standard constructor', 1, 1)
    if (
      contexts.length !== before + 2 ||
      contexts[before].state !== 'closed' ||
      contexts.at(-1).sinkId !== ''
    )
      throw Error('Did not recover from a failed default output')
    disposeRide()
    window.dispatchEvent(new Event('pageshow'))
    check('disposed', 0)
    if (ride.notify) throw Error('Workout listener still registered')
    return refused
  })
  console.log('Audio output:', outputError ? 'fallback after ' + outputError : 'asynchronous')
  const bank = await page.evaluate(async () => {
    window.bank = await probe.localSoundscape()
    return !!window.bank
  })
  assert.equal(bank, !!layers)
  if (save) await mkdir(output, { recursive: true })
  const results = {}
  for (const [name, scene] of Object.entries({
    ...scenes,
    asphalt: { start: 1320, ambientVolume: 0 },
    asphaltSlow: { start: 1320, ambientVolume: 0, speed: 3 },
    paving: { start: 2070, ambientVolume: 0 },
    dike: { route: 'long', start: 10000, ambientVolume: 0 },
    stopped: { speed: 0, ambientVolume: 0 },
    muted: { ambientVolume: 0, bikeVolume: 0 },
    tramOnly: { ...scenes.u75, bikeVolume: 0 },
    halfTram: { ...scenes.u75, ambientVolume: 0.2, bikeVolume: 0 },
    mutedTram: { ...scenes.u75, ambientVolume: 0, bikeVolume: 0 },
    coachOnly: { ...scenes.linie218, bikeVolume: 0 },
    halfCoach: { ...scenes.linie218, ambientVolume: 0.2, bikeVolume: 0 },
    mutedCoach: { ...scenes.linie218, ambientVolume: 0, bikeVolume: 0 },
    cafeOnly: { start: 80, bikeVolume: 0 },
    bikeOnly: { start: 80, ambientVolume: 0 },
    halfBike: { start: 80, ambientVolume: 0, bikeVolume: 0.275 },
    halfCafe: { start: 80, ambientVolume: 0.2, bikeVolume: 0 },
    sprint: { start: 2540, speed: 24, coast: true, ambientVolume: 1, bikeVolume: 1, rate: 44100 },
    descent: { route: 'long', start: 17960, speed: 20, ambientVolume: 1, bikeVolume: 1 },
  })) {
    const { pcm, rate, ...stats } = await page.evaluate(
      async ({ scene, save }) => {
        const { route = 'city', start = 0, speed = 9, duration = 7, rate = 48000 } = scene
        const ctx = new OfflineAudioContext(2, rate * duration, rate)
        const begin = performance.now()
        const mix = probe.createMix(ctx, probe.circuits[route], window.sounds, window.bank)
        const ready = performance.now()
        for (let t = 0; t < duration; t += 0.16) {
          const coasting = !speed || (scene.coast && t > 2 && t < 8)
          mix(
            {
              ...probe.standardGearing,
              ...probe.volumes(scene),
              distance: start + speed * t,
              seconds: (scene.clock ?? 0) + t,
              speedMps: speed,
              powerW: coasting ? 0 : 185,
              cadenceRpm: coasting ? 0 : 88,
            },
            t,
          )
        }
        const scheduled = performance.now()
        const audio = await ctx.startRendering()
        const elapsed = performance.now() - scheduled
        const l = audio.getChannelData(0),
          r = audio.getChannelData(1)
        let sum = 0,
          peak = 0,
          side = 0
        const bytes = save && new Int16Array(l.length * 2)
        for (let i = 0; i < l.length; i++) {
          sum += l[i] ** 2 + r[i] ** 2
          side += (l[i] - r[i]) ** 2
          peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]))
          if (save) {
            bytes[2 * i] = Math.round(l[i] * 32767)
            bytes[2 * i + 1] = Math.round(r[i] * 32767)
          }
        }
        let raw = ''
        if (save) {
          const data = new Uint8Array(bytes.buffer)
          for (let i = 0; i < data.length; i += 32768)
            raw += String.fromCharCode(...data.subarray(i, i + 32768))
        }
        return {
          pcm: btoa(raw),
          rate,
          rms: Math.sqrt(sum / (2 * l.length)),
          peak,
          stereo: Math.sqrt(side / (sum || 1)),
          initMs: ready - begin,
          updateUs: ((scheduled - ready) * 1000) / Math.ceil(duration / 0.16),
          renderMs: elapsed / duration,
        }
      },
      { scene, save: save && name in scenes },
    )
    results[name] = stats
    assert.ok(stats.peak < 0.5, name + ' peak')
    if (name.startsWith('muted') || name === 'stopped') assert.equal(stats.peak, 0)
    else {
      assert.ok(stats.rms > 0.0003 && stats.rms < 0.08, name + ' RMS')
      assert.ok(stats.stereo > 0.03, name + ' stereo')
    }
    if (pcm) await writeFile(join(output, name + '.wav'), wav(Buffer.from(pcm, 'base64'), rate))
  }
  assert.ok(results.asphalt.rms > 1.5 * results.asphaltSlow.rms)
  assert.ok(results.paving.rms > results.asphalt.rms)
  assert.ok(Math.abs(results.halfBike.rms / results.bikeOnly.rms - 0.5) < 1e-5)
  assert.ok(Math.abs(results.halfCafe.rms / results.cafeOnly.rms - 0.5) < 1e-5)
  assert.ok(Math.abs(results.halfCoach.rms / results.coachOnly.rms - 0.5) < 1e-5)
  assert.ok(Math.abs(results.halfTram.rms / results.tramOnly.rms - 0.5) < 1e-5)
  const db = (n) => (20 * Math.log10(n)).toFixed(1)
  console.table(
    Object.fromEntries(
      Object.entries(results).map(([name, v]) => [
        name,
        {
          'RMS dBFS': db(v.rms),
          'Peak dBFS': db(v.peak),
          'L-R / stereo': v.stereo.toFixed(2),
          'init ms': v.initMs.toFixed(1),
          'update µs': Math.round(v.updateUs),
          'render ms/s': v.renderMs.toFixed(1),
        },
      ]),
    ),
  )
  if (save) console.log(output)
} finally {
  await browser.close()
}
