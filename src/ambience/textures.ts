import { seeded } from '../world/path'

const hz = 24000
const tau = 2 * Math.PI
type Random = () => number
type Paint = (x: Float32Array, random: Random) => void

// Damped resonance excited by a noise burst, a glottal pulse or a mechanical impact.
// A zero at DC keeps the repeated impacts out of the sub-bass.
function band(frequency: number, width: number, rate = hz) {
  const radius = Math.exp((-Math.PI * width) / rate)
  const a = 2 * radius * Math.cos((tau * frequency) / rate)
  const b = radius * radius
  const c = Math.sqrt(1 - b)
  let previous = 0,
    y1 = 0,
    y2 = 0
  return (input: number) => {
    const y = a * y1 - b * y2 + c * (input - previous)
    previous = input
    y2 = y1
    y1 = y
    return y
  }
}

/** Short mono sources. Loops use a wrapped equal-power overlap, except for
 * wheel-synchronous patterns whose tails already fit between the teeth. */
function render(
  seconds: number,
  seed: number,
  paint: Paint,
  mode: 'loop' | 'teeth' | 'once' = 'loop',
  rate = hz,
) {
  const length = Math.round(seconds * rate)
  const overlap = mode === 'loop' ? Math.round(rate * 0.09) : 0
  const data = new Float32Array(length + overlap)
  paint(data, seeded(seed))
  for (let i = 0; i < overlap; i++) {
    const angle = (Math.PI * 0.5 * i) / overlap
    data[i] = Math.sin(angle) * data[i] + Math.cos(angle) * data[length + i]
  }
  let sum = 0,
    peak = 0
  for (let i = 0; i < length; i++) {
    sum += data[i] ** 2
    peak = Math.max(peak, Math.abs(data[i]))
  }
  const scale = mode === 'once' ? 0.85 / peak : Math.min(0.9 / peak, 0.14 / Math.sqrt(sum / length))
  for (let i = 0; i < length; i++) data[i] *= scale
  return { samples: data.subarray(0, length), rate }
}

export function buffer(ctx: BaseAudioContext, { samples, rate }: ReturnType<typeof render>) {
  const buffer = ctx.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples, 0)
  return buffer
}

// Staggered conversations. Each little group of syllables has its own pitch
// contour, voiced/fricative mix and vowel formants. There are no words.
function terrace(x: Float32Array, random: Random) {
  const rate = 12000
  for (let voice = 0; voice < 14; voice++) {
    const pitch = (voice % 2 ? 150 : 95) + random() * 65
    let at = -Math.floor(random() * rate)
    let phase = 0
    while (at < x.length) {
      const phrase = 2 + Math.floor(random() * 6)
      const inflection = random() * 0.4 - 0.28
      for (let j = 0; j < phrase; j++) {
        const first = band(360 + 410 * random(), 115, rate)
        const second = band(950 + 1270 * random(), 190, rate)
        const length = Math.round((0.095 + 0.18 * random()) * rate)
        const stress = 0.4 + random()
        const base = pitch * (0.96 + 0.1 * random() + (inflection * j) / phrase)
        for (let i = 0; i < length && at < x.length; i++, at++) {
          const u = i / length
          phase += (base * (1.07 - 0.12 * u)) / rate
          const pulse = phase >= 1 ? 1 : 0
          phase -= pulse
          const airy = (random() - 0.5) * (u < 0.1 ? 0.42 : 0.09)
          const sound = first(pulse + airy) + 0.51 * second(pulse + airy * 1.8)
          if (at >= 0) x[at] += sound * stress * (4 * u * (1 - u))
        }
      }
      at += Math.round((0.16 + random() * 0.97) * rate)
    }
  }
}

function lapping(x: Float32Array, random: Random) {
  const wash = band(390, 540),
    ripple = band(1750, 1700)
  for (let i = 0; i < x.length; i++) {
    const t = i / hz
    const swell = 0.6 + 0.25 * Math.sin(3.7 * t) + 0.14 * Math.sin(8.9 * t)
    x[i] = swell * (wash(random() - 0.5) + swell * ripple(random() - 0.5) * 0.6)
  }
  // Many tiny rising bubble resonances in the retreating water.
  for (let j = 0; j < 620; j++) {
    const start = Math.floor(random() * x.length)
    const length = Math.round(hz * (0.006 + 0.031 * random()))
    const f = (tau * (430 + 1800 * random())) / hz
    const gain = random() ** 3 * 0.62
    for (let i = 0; i < length && start + i < x.length; i++) {
      const u = i / length
      x[start + i] += gain * Math.sin(f * i * (1 + 0.09 * u)) * (1 - u) ** 3
    }
  }
}

function propeller(x: Float32Array, random: Random) {
  const hull = band(86, 39),
    exhaust = band(195, 91),
    wake = band(580, 640)
  let phase = 0
  for (let i = 0; i < x.length; i++) {
    phase = (phase + (13.7 + 0.32 * Math.sin((i * 3.2) / hz)) / hz) % 1
    const pulse = (1 - phase) ** 5
    const diesel = (0.27 + pulse) * (random() - 0.5) + 0.16 * (1 - phase) ** 35
    x[i] = hull(diesel) + 0.72 * exhaust(diesel) + 0.16 * wake(random() - 0.5)
  }
}

// Wheel roughness excites the steel bridge and rails together. A softer
// second axle follows the first and upper frequencies vary with time.
function rail(x: Float32Array, random: Random) {
  const bridge = band(123, 42),
    rail = band(485, 85),
    tyre = band(1160, 360)
  const strike = (d: number) => (d > 0 ? Math.exp(-d * 48) : 0)
  let earlier = 0
  for (let i = 0; i < x.length; i++) {
    const t = i / hz
    const u = (t + 0.16) % 0.76
    const input = (random() - 0.5) * (0.32 + strike(u) + 0.78 * strike(u - 0.165))
    const steel = rail(input + earlier * 0.69)
    x[i] = bridge(input) + 0.34 * steel + tyre(input) * (0.066 + 0.024 * Math.sin(31.3 * t))
    earlier = input
  }
}

// Soft six-cylinder idle, three pulses per revolution. The bodywork
// resonates in addition to the irregular pulses of the exhaust.
function coach(x: Float32Array, random: Random) {
  const block = band(94, 31),
    panel = band(154, 68),
    air = band(450, 480)
  let phase = 0,
    pressure = 1
  for (let i = 0; i < x.length; i++) {
    phase += (30.8 + 0.29 * Math.sin((i * 3.2) / hz)) / hz
    if (phase >= 1) {
      phase--
      pressure = 0.89 + 0.22 * random()
    }
    const noise = random() - 0.5
    const fire = pressure * Math.exp(-phase * 16) * (0.25 + 0.31 * noise)
    x[i] = block(fire + noise * 0.05) + 0.71 * panel(fire) + 0.032 * air(noise)
  }
}

// Short, overlapping flutters at different depths in a gust.
function foliage(x: Float32Array, random: Random) {
  for (let i = 0; i < 2150; i++) {
    const start = Math.floor(random() * x.length)
    const length = Math.floor((0.008 + 0.062 * random()) * hz)
    const rustle = band(950 + 3100 * random(), 1500)
    const gain = 0.18 + random() ** 2
    for (let j = 0; j < length && start + j < x.length; j++) {
      const u = j / length
      x[start + j] += gain * rustle(random() - 0.5) * u * (1 - u)
    }
  }
}

function clicks(count: number, pawls: boolean): Paint {
  return (x, random) => {
    const interval = x.length / count
    for (let i = 0; i < count; i++) {
      const start = Math.floor((i + 0.07 * random()) * interval)
      const tooth = band(pawls ? 2950 : 1870, pawls ? 690 : 920)
      const shell = band(pawls ? 1470 : 860, 430)
      const force = (0.62 + 0.65 * random()) * (pawls ? 1 : 1 + 0.25 * Math.cos((4 * tau * i) / count))
      for (let j = 0; j < interval * 0.9; j++) {
        const strike = (random() - 0.5) * Math.exp(-j / (pawls ? 12 : 27))
        const snap = pawls && (j === 0 || j === 14) ? 0.31 : 0
        x[start + j] = force * (tooth(strike + snap) + 0.41 * shell(strike))
      }
    }
  }
}

function blocks(x: Float32Array, random: Random) {
  const rubber = band(186, 128),
    grit = band(790, 710)
  // Two contact patches about a metre apart. One second represents ten metres.
  for (let i = 0; i < 80; i++) {
    const start = Math.floor(((i + 0.4 * random()) * hz) / 40)
    const force = 0.24 + random()
    for (let j = 0; j < hz / 45; j++) {
      const impact = force * (random() - 0.5) * Math.exp(-j / 100)
      const value = rubber(impact) + 0.58 * grit(impact)
      x[(start + j) % x.length] += value
      x[(start + j + 2448) % x.length] += 0.65 * value
    }
  }
}

export function textures() {
  return {
    noise: render(4.77, 318, (x, random) => {
      for (let i = 0; i < x.length; i++) x[i] = random() - 0.5
    }),
    chain: render(100 / 75, 712, clicks(100, false), 'teeth'),
    hub: render(1, 508, clicks(144, true), 'teeth'),
    blocks: render(2, 134, blocks, 'teeth'),
    water: render(5.37, 217, lapping),
    leaves: render(3.92, 765, foliage),
    ship: render(3.01, 659, propeller),
    coach: render(2.07, 218, coach),
    rail: render(2.28, 75, rail),
    voices: render(4.83, 612, terrace, 'loop', 12000),
  }
}

export type Textures = ReturnType<typeof textures>

export function impact(ctx: BaseAudioContext, kind: 'joint' | 'catch' | 'cup' | 'steel') {
  const [low, high, width, length] = {
    joint: [134, 460, 32, 0.11],
    catch: [720, 2450, 99, 0.04],
    cup: [1740, 3290, 22, 0.15],
    steel: [283, 780, 9, 0.41],
  }[kind]
  return buffer(
    ctx,
    render(
      length,
      low,
      (x, random) => {
        const body = band(low, width),
          rim = band(high, width * 1.7)
        for (let i = 0; i < x.length; i++) {
          const hit = (random() - 0.5) * Math.exp(-i / (kind === 'joint' ? 90 : 28))
          x[i] = body(hit) + 0.65 * rim(hit)
        }
      },
      'once',
    ),
  )
}

export function call(ctx: BaseAudioContext, gull: boolean, seed: number) {
  return buffer(
    ctx,
    render(
      gull ? 0.64 : 0.21,
      seed,
      (x, random) => {
        let phase = 0
        const base = (gull ? 780 : 2490) * (0.86 + 0.27 * random())
        const arc = random() * 0.7 + 0.24
        for (let i = 0; i < x.length; i++) {
          const u = i / x.length
          const pitch = gull
            ? 0.88 + 0.42 * Math.sin(4.4 * u) + 0.036 * Math.sin(95 * u)
            : 1.05 - 0.47 * u + arc * Math.sin(5.1 * u) * 0.56 + 0.057 * Math.sin(34 * u)
          phase += (tau * base * (pitch + (random() - 0.5) * (gull ? 0.19 : 0.03))) / hz
          const voice = Math.sin(phase) + (gull ? 0.41 : 0.14) * Math.sin(2 * phase)
          const breath = (random() - 0.5) * (gull ? 0.24 : 0.08)
          x[i] = (voice + breath) * Math.sin(Math.PI * u) ** 2 * (1 - 0.56 * u)
        }
      },
      'once',
    ),
  )
}
