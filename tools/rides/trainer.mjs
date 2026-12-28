// Installed solely in a new Playwright context, before the application boots.
// The radio, user profile and the native helper are never touched.
export function testRig({ profile, pulse, watts, band = false, startM = 0, checkSkinning = false }) {
  if (startM) localStorage.setItem('strom.starts.1', JSON.stringify({ [profile.route]: startM }))
  localStorage.setItem('strom.settings.1', JSON.stringify(profile))
  const log = {
    packets: 0,
    choices: 0,
    connections: 0,
    zeroPackets: 0,
    dropouts: 0,
    missed: [],
    sizes: [],
    lost: 0,
    drawn: 0,
    last: 0,
    first: 0,
    times: [],
  }
  window.stromTest = log
  // Opt-in test only. Record material traits and the first actual draw per
  // program and index count. No shader texts or per-draw GL readbacks.
  if (checkSkinning) {
    const gl = WebGL2RenderingContext.prototype
    const { shaderSource, attachShader, linkProgram, useProgram, drawElements } = gl
    const shaders = new WeakMap()
    const programs = new WeakMap()
    const current = new WeakMap()
    const drawn = new WeakMap()
    log.skinning = []
    log.skinDraws = []
    gl.shaderSource = function (shader, source) {
      if (source.includes('#define USE_SKINNING'))
        shaders.set(shader, {
          material: source.match(/#define SHADER_TYPE (\w+)/)?.[1],
          fade: source.includes('#define USE_ALPHAHASH'),
          mapped: /^#define USE_MAP$/m.test(source),
        })
      return shaderSource.call(this, shader, source)
    }
    gl.attachShader = function (program, shader) {
      const skin = shaders.get(shader)
      if (skin) programs.set(program, skin)
      return attachShader.call(this, program, shader)
    }
    gl.linkProgram = function (program) {
      const skin = programs.get(program)
      if (skin && this.canvas.classList?.contains('world')) {
        log.skinning.push({ ...skin, afterStart: log.first !== 0, atMs: Math.round(performance.now()) })
      }
      return linkProgram.call(this, program)
    }
    gl.useProgram = function (program) {
      if (this.canvas.classList?.contains('world')) current.set(this, program)
      return useProgram.call(this, program)
    }
    gl.drawElements = function (mode, count, type, offset) {
      const result = drawElements.call(this, mode, count, type, offset)
      if (measured && log.last && count > 0) {
        const program = current.get(this)
        const skin = programs.get(program)
        if (skin) {
          if (!drawn.has(program)) drawn.set(program, new Set())
          const seen = drawn.get(program)
          if (!seen.has(count) && document.querySelector('main')?.dataset.phase === 'riding') {
            seen.add(count)
            log.skinDraws.push({ ...skin, frame: log.drawn, indices: count })
          }
        }
      }
      return result
    }
  }
  const trainer = Object.assign(new EventTarget(), { name: 'VANRYSEL-HT-Test' })
  let offset = 0,
    stopped = false,
    timer
  const characteristic = Object.assign(new EventTarget(), {
    value: new DataView(new ArrayBuffer(pulse ? 9 : 16)),
    async startNotifications() {
      const notify = () => {
        const s = (performance.now() - offset) / 1000
        const packet = this.value
        const effort = Math.round(watts + Math.cos(s * 0.3) * 16 + Math.sin(s * 0.17) * 10)
        packet.setUint16(0, pulse ? 0x244 : 0x40, true)
        packet.setUint16(2, 2990 + Math.round(300 * Math.sin(s * 0.42)), true)
        if (pulse) {
          packet.setUint16(4, Math.round(166 + 12 * Math.sin(s * 0.21)), true)
          packet.setUint8(8, 131 + Math.round(Math.sin(0.23 * s) * 11))
        } else {
          // Unadvertised trainer extension is neither cadence nor heart rate.
          packet.setUint16(6, 188, true)
          packet.setUint16(12, 345, true)
          packet.setUint16(14, 1000, true)
        }
        packet.setInt16(pulse ? 6 : 4, effort, true)
        if (stopped) {
          packet.setUint16(2, 0, true)
          packet.setUint16(4, 0, true)
          packet.setUint16(6, 0, true)
          log.zeroPackets++
        }
        this.dispatchEvent(new Event('characteristicvaluechanged'))
        log.packets++
      }
      timer = setInterval(notify, 250)
      return this
    },
    async stopNotifications() {
      clearInterval(timer)
      return this
    },
  })
  const gatt = {
    connected: false,
    async connect() {
      this.connected = true
      if (!offset) offset = performance.now()
      log.connections++
      return this
    },
    disconnect() {
      if (!this.connected) return
      this.connected = false
      clearInterval(timer)
      log.dropouts++
      trainer.dispatchEvent(new Event('gattserverdisconnected'))
    },
    async getPrimaryService(uuid) {
      if (uuid !== 0x1826) throw Error('FTMS only')
      return {
        async getCharacteristic(id) {
          if (id !== 0x2ad2) throw Error('Only Indoor Bike Data')
          return characteristic
        },
      }
    },
  }
  Object.assign(trainer, { gatt })
  // A separate radio with its own clock and connection. Dropping the
  // trainer never turns off the heart rate notifications, or vice versa.
  const belt = Object.assign(new EventTarget(), { name: 'WHOOP-Test' })
  if (band) {
    const stats = (log.band = { choices: 0, connections: 0, packets: 0, dropouts: 0 })
    let beat
    const signal = Object.assign(new EventTarget(), {
      value: new DataView(new ArrayBuffer(2)),
      async startNotifications() {
        beat = setInterval(() => {
          const elapsed = (performance.now() - offset) / 1000
          this.value.setUint8(1, 131 + Math.round(11 * Math.sin(elapsed * 0.23)))
          this.dispatchEvent(new Event('characteristicvaluechanged'))
          stats.packets++
        }, 1000)
        return this
      },
      async stopNotifications() {
        clearInterval(beat)
        return this
      },
    })
    belt.gatt = {
      connected: false,
      async connect() {
        this.connected = true
        stats.connections++
        return this
      },
      async getPrimaryService(uuid) {
        if (uuid !== 0x180d) throw Error('Heart Rate Service only')
        return {
          async getCharacteristic(id) {
            if (id !== 0x2a37) throw Error('Heart Rate Measurement only')
            return signal
          },
        }
      },
      disconnect() {
        if (!this.connected) return
        this.connected = false
        clearInterval(beat)
        stats.dropouts++
        belt.dispatchEvent(new Event('gattserverdisconnected'))
      },
    }
    window.addEventListener('simulate-band-disconnect', () => belt.gatt.disconnect())
  }
  Object.defineProperty(navigator, 'bluetooth', {
    value: {
      getAvailability: async () => true,
      async requestDevice(options) {
        if (!navigator.userActivation.isActive || !options?.filters) throw Error('No trainer selection')
        if (band && options.filters[0]?.services?.[0] === 0x180d) {
          log.band.choices++
          return belt
        }
        if (!options.filters.some((f) => f.services?.includes(0x1826))) throw Error('Expected FTMS')
        log.choices++
        return trainer
      },
    },
    configurable: true,
  })
  window.addEventListener('simulate-disconnect', () => {
    stopped = true
    gatt.disconnect()
  })
  window.addEventListener('simulate-pedalling', () => {
    stopped = false
  })
  document.addEventListener('webglcontextlost', () => log.lost++, true)

  // Count an animation interval only if the actual world canvas was cleared
  // for drawing during that animation frame. A live HUD alone must not qualify.
  let activeMs = 0,
    stamp = 0,
    measured = false,
    previousSize = ''
  const tick = (now) => {
    stamp = now
    measured = false
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  const clear = WebGL2RenderingContext.prototype.clear
  WebGL2RenderingContext.prototype.clear = function (mask) {
    if (!measured && stamp && this.canvas.classList?.contains('world')) {
      measured = true
      if (document.querySelector('main')?.dataset.phase === 'riding') {
        const size = this.drawingBufferWidth + ' × ' + this.drawingBufferHeight
        if (size !== previousSize) {
          previousSize = size
          log.sizes.push([Math.round(stamp), size])
        }
        if (!log.first) log.first = stamp
        if (log.last) {
          const delta = stamp - log.last
          activeMs += delta
          log.times.push(delta)
          if (delta > 50.5)
            log.missed.push({
              at: Math.round(stamp - log.first),
              activeMs: Math.round(activeMs),
              ms: Math.round(delta),
            })
        }
        log.drawn++
        log.last = stamp
      } else {
        log.last = 0
      }
    }
    return clear.call(this, mask)
  }
}

// Read the last transactional checkpoint in this test's throwaway database.
export async function inspectRide() {
  const request = (r) =>
    new Promise((ok, fail) => {
      r.onsuccess = () => ok(r.result)
      r.onerror = () => fail(r.error)
    })
  const db = await request(indexedDB.open('strom-local'))
  try {
    const tx = db.transaction(['rides', 'chunks'])
    const [entries, chunks] = await Promise.all([
      request(tx.objectStore('rides').getAll()),
      request(tx.objectStore('chunks').count()),
    ])
    if (entries.length > 1) throw Error('More than one ride in test database')
    const entry = entries[0]
    const main = document.querySelector('main')
    return {
      route: entry?.route,
      startM: entry?.startM,
      targetKm: entry?.targetKm,
      targetMinutes: entry?.targetMinutes,
      finishVisible: !!document.querySelector('.mini-map .map-finish'),
      source: entry?.source,
      phase: main?.dataset.phase,
      scene: main?.dataset.scene,
      status: entry?.status,
      chunks,
      pauses: entry?.pauses,
      pulseZone: entry?.pulseZone,
      frame: entry?.state.frame,
      packets: window.stromTest.packets,
      drawn: window.stromTest.drawn,
      heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576),
    }
  } finally {
    db.close()
  }
}
