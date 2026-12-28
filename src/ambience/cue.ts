import { seeded } from '../world/path'

/** Peak of the click before the user's own volume. Sits just above tyres and wind. */
const cueLevel = 0.2
const cueSeconds = 0.045

/** One dry click for the interface: a noise burst between two gentle low passes that is gone after
 * a few hundredths of a second. Without a resonance it has no pitch and cannot turn into a melody. */
export function click(rate: number) {
  const x = new Float32Array(Math.round(cueSeconds * rate))
  const random = seeded(5000)
  const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate)
  const upper = pole(3200)
  const lower = pole(700)
  let bright = 0,
    dull = 0,
    peak = 0
  for (let i = 0; i < x.length; i++) {
    const t = i / rate
    bright += upper * (random() - 0.5 - bright)
    dull += lower * (bright - dull)
    x[i] = (bright - dull) * (1 - Math.exp(-t / 0.0008)) * Math.exp(-t / 0.006)
    peak = Math.max(peak, Math.abs(x[i]))
  }
  return x.map((value) => value / peak)
}

/** Returns the time on the context's clock at which the click has ended. */
export function playCue(ctx: BaseAudioContext, volume: number) {
  const samples = click(ctx.sampleRate)
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
  buffer.copyToChannel(samples, 0)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = cueLevel * volume
  source.connect(gain).connect(ctx.destination)
  source.start()
  return ctx.currentTime + cueSeconds
}
