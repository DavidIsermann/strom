import { routePicture } from './routeMedia'
import type { RouteId } from '../world/course'
import type { Profile } from '../training/profile'
import { curtainRest, ease, lean, mix, partly, reached, startLanes, stillMotion, track } from './lanes'
import type { Drawn, LanePainter, Size } from './lanes'

type Still = { file: string; x: number; y: number; zoom: number }
const still = (file: string, x: number, y: number, zoom: number): Still => ({ file, x, y, zoom })
/** Rendered views from the asset package. x and y are the rider's place in the picture. */
const stills: Record<RouteId, Record<Profile['light'], Still>> = {
  city: {
    day: still('burg-tag', 0.537, 0.72, 1.2),
    sunset: still('burg-abend', 0.479, 0.72, 1.2),
    dusk: still('spurt', 0.48, 0.57, 1.12),
  },
  long: {
    day: still('kaiserswerth', 0.4, 0.5, 1.15),
    sunset: still('ilverich', 0.46, 0.54, 1.25),
    dusk: still('uerdingen-nacht', 0.52, 0.57, 1.7),
  },
  north: {
    day: still('hafen', 0.537, 0.68, 1.2),
    sunset: still('heuss', 0.53, 0.555, 1.8),
    dusk: still('ausklang', 0.62, 0.5, 1.1),
  },
  seentour: {
    day: still('seentour-day', 0.701, 0.452, 1.075),
    sunset: still('seentour-sunset', 0.701, 0.452, 1.075),
    dusk: still('seentour-dusk', 0.707, 0.651, 1.075),
  },
  haxterberg: {
    day: still('haxterberg-day', 0.707, 0.493, 1.075),
    sunset: still('haxterberg-sunset', 0.707, 0.493, 1.075),
    dusk: still('haxterberg-dusk', 0.707, 0.493, 1.075),
  },
  havel: {
    day: still('grunewaldturm', 0.52, 0.7, 1.2),
    sunset: still('steinlanke', 0.537, 0.555, 1.6),
    dusk: still('heerstrasse', 0.495, 0.72, 1.25),
  },
}
export const routeOrder: readonly RouteId[] = [
  'city',
  'long',
  'north',
  'havel',
  'haxterberg',
  'seentour',
]
export const neighbour = (id: RouteId, by: 1 | -1) =>
  routeOrder[(routeOrder.indexOf(id) + by + routeOrder.length) % routeOrder.length]

type Swipe = {
  to: RouteId
  dir: 1 | -1
  f: number
  run?: { from: number; to: 0 | 1; since: number; ms: number }
}
type Scene = {
  box: HTMLElement
  image: HTMLImageElement
  take: HTMLElement
  shade: HTMLElement
  still: Still
  requested?: string
}
const opening = 1150

type Written = 'transform' | 'width' | 'height' | 'opacity' | 'zIndex'
const written = new WeakMap<HTMLElement, Partial<Record<Written, string>>>()
/** Most values stay the same from frame to frame. Only the others reach the page. */
function put(el: HTMLElement, name: Written, value: string) {
  let known = written.get(el)
  if (!known) written.set(el, (known = {}))
  if (known[name] === value) return
  known[name] = value
  el.style[name] = value
}

/** The upcoming route peeks out behind the lanes. Its poster and film travel as one. */
export class Curtain {
  private scenes = new Map<RouteId, Scene>()
  private size: Size | null = null
  private swipe: Swipe | null = null
  private peeking = false
  private entered = -Infinity
  /** The opening counts from its first frame, not from the work that builds the page. */
  private fresh = false
  private rest: ReturnType<typeof startLanes> | null = null

  constructor(
    stage: HTMLElement,
    private lanes: LanePainter,
    private current: RouteId,
    private light: Profile['light'],
    private events: {
      /** From the first pull until a route rests again. */
      busy: (on: boolean) => void
      move: (f: number, dir: 1 | -1, to: RouteId) => void
      arrive: (id: RouteId) => void
    },
  ) {
    for (const id of routeOrder) {
      const box = stage.querySelector<HTMLElement>(`[data-route="${id}"]`)!
      const image = box.querySelector('img')!
      image.onload = () => {
        box.classList.add('pictured')
        this.place()
      }
      this.scenes.set(id, {
        box,
        image,
        take: box.querySelector<HTMLElement>('.take')!,
        shade: box.querySelector('i')!,
        still: stills[id][light],
      })
    }
    lanes.live = (now) => this.frame(now)
    this.pictures()
  }
  private pictures() {
    // The current route and its neighbour first. The others follow when they are needed.
    const wanted = new Set([this.current, neighbour(this.current, 1), this.swipe?.to])
    // Its neighbour is already visible at the right edge during the swipe.
    if (this.swipe?.dir === 1) wanted.add(neighbour(this.swipe.to, 1))
    for (const [id, scene] of this.scenes) {
      if (!wanted.has(id)) continue
      const src = routePicture(id + '-' + this.light + '.jpg')
      if (scene.requested === src) continue
      scene.requested = src
      scene.still = still(src, 0.707, 0.493, 1.075)
      scene.image.onerror = () => {
        scene.image.onerror = null
        const original = stills[id][this.light]
        scene.still = original
        scene.image.src = routePicture(original.file + '.webp')
      }
      scene.image.src = src
    }
  }
  resize(size: Size) {
    this.size = size
    this.rest = startLanes(size, curtainRest(size))
    const wide = size.width + size.height * lean + 60
    for (const { box } of this.scenes.values()) put(box, 'width', wide + 'px')
    this.place()
  }
  get shape() {
    return this.rest!.bands
  }
  setLight(light: Profile['light']) {
    if (light === this.light) return
    this.light = light
    this.pictures()
    this.place()
  }
  /** Show or hide the next route. The first time, its picture arrives together with the lanes. */
  peek(on: boolean, animate: boolean) {
    if (on && !this.peeking) {
      this.fresh = animate && !stillMotion()
      this.entered = this.fresh ? performance.now() : -Infinity
    }
    this.peeking = on
    this.place()
    this.lanes.wake()
  }
  setRoute(id: RouteId) {
    if (id === this.current) return
    this.current = id
    this.swipe = null
    this.events.busy(false)
    this.pictures()
    this.place()
    this.lanes.wake()
  }
  /** Navigation must agree with the route name the rider is currently seeing. */
  finish() {
    if (!this.swipe) return
    if (this.swipe.f >= 0.5) return this.arrive()
    const { dir, to } = this.swipe
    this.swipe = null
    this.events.move(0, dir, to)
    this.place()
    this.events.busy(false)
    this.lanes.wake()
  }
  advance(dir: 1 | -1) {
    const target = this.swipe?.run?.to === 1 ? this.swipe.to : this.current
    this.go(neighbour(target, dir), dir)
  }
  go(to: RouteId, dir: 1 | -1 = 1) {
    if (to === this.current) {
      if (this.swipe && this.swipe.run?.to !== 0) this.settle(0)
      return
    }
    if (this.swipe?.to === to) {
      if (this.swipe.run?.to !== 1) this.settle(1)
      return
    }
    // A rapid second selection starts on the visible route. Advancing into
    // the previous course would otherwise put the current photo in two places:
    // behind the new one and in the sliver at its right, leaving a blank frame.
    this.finish()
    if (neighbour(to, 1) === this.current) dir = -1
    this.swipe = { to, dir, f: 0 }
    this.events.busy(true)
    this.pictures()
    if (stillMotion()) return this.arrive()
    this.swipe.run = { from: 0, to: 1, since: performance.now(), ms: 820 }
    this.lanes.wake()
  }
  /** Follow a pointer. Positive values pull in the next route. */
  drag(amount: number) {
    if (!amount) return
    const dir = amount > 0 ? 1 : -1
    if (this.swipe?.dir !== dir || this.swipe.run) {
      this.swipe = { to: neighbour(this.current, dir), dir, f: 0 }
      this.events.busy(true)
      this.pictures()
    }
    this.swipe.f = Math.min(1, Math.abs(amount))
    this.events.move(this.swipe.f, dir, this.swipe.to)
    this.place()
    this.lanes.wake()
  }
  release(speed: number) {
    const swipe = this.swipe
    if (swipe && !swipe.run) this.settle(swipe.f + Math.max(0, speed * swipe.dir) > 0.4 ? 1 : 0)
  }
  /** The gesture was taken away. The current route stays, however far it was pulled. */
  cancel() {
    if (this.swipe && !this.swipe.run) this.settle(0)
  }
  private settle(to: 0 | 1) {
    const swipe = this.swipe!
    swipe.run = { from: swipe.f, to, since: performance.now(), ms: 480 }
    this.lanes.wake()
  }
  private arrive() {
    const { to, dir } = this.swipe!
    this.swipe = null
    this.current = to
    this.pictures()
    this.events.move(0, dir, to)
    this.place()
    this.events.arrive(to)
    this.events.busy(false)
  }
  private frame(now: number): { sets: Drawn[]; more: boolean } | null {
    if (this.fresh) this.entered = now
    this.fresh = false
    const run = this.swipe?.run
    if (this.swipe && run) {
      const p = Math.min(1, Math.max(0, (now - run.since) / run.ms))
      this.swipe.f = mix(run.from, run.to, 1 - (1 - p) ** 3.2)
      this.events.move(this.swipe.f, this.swipe.dir, this.swipe.to)
      if (p === 1 && run.to) this.arrive()
      else if (p === 1) {
        this.swipe = null
        this.events.busy(false)
      }
    }
    // Once per frame and at its time, so the picture keeps to the lanes and also comes to rest.
    this.place(now)
    const { rest, size, swipe } = this
    if (!rest || !size) return null
    const drawn = Math.max(0, (now - this.entered) / opening)
    if (drawn < 1) return { sets: [partly(rest.bands, 1 - (1 - drawn) ** 2.6)], more: true }
    if (!swipe || swipe.dir < 0) return swipe?.run ? { sets: [partly(rest.bands, 1)], more: true } : null
    // The old lanes leave with the curtain. The next ones grow from the same lines afterwards.
    const { f } = swipe
    const old = startLanes(size, mix(curtainRest(size), (-size.height * lean) / 2 - 20, f))
    const sets = [partly(old.bands, 1)]
    if (f > 0.42) {
      const from = reached(rest.bands, old.turn)
      sets.unshift(partly(rest.bands, mix(from, 1, ease((f - 0.42) / 0.58))))
    }
    return { sets, more: !!swipe.run }
  }
  private place(now = performance.now()) {
    const { size, swipe, current } = this
    if (!size) return
    const { width, height, u, narrow } = size
    const half = (height * lean) / 2
    const off = -half - 20,
      out = width + half + 30 * u
    const f = swipe?.f ?? 0
    const next = neighbour(current, 1)
    const follower = swipe && swipe.dir > 0 ? neighbour(swipe.to, 1) : undefined
    const entry = Math.min(1, Math.max(0, (now - this.entered) / opening))
    const rest = mix(out, curtainRest(size), ease(entry))
    for (const [id, scene] of this.scenes) {
      const { box, take, shade, still } = scene
      let edge = off,
        t = 1,
        layer = 0,
        shown = true
      if (swipe?.to === id) {
        layer = 2
        t = f
        edge = swipe.dir > 0 ? mix(rest, off, f) : mix(off, out, f) - (width + 2 * half + 60)
      } else if (follower === id) {
        layer = 3
        t = 0
        edge = mix(out, rest, f)
      } else if (id === current) shown = true
      else if (id === next && this.peeking && !narrow) {
        layer = 1
        t = 0
        edge = rest
      } else shown = false
      const fromRight = swipe?.to === id && swipe.dir < 0
      const tall = height * still.zoom
      const ride = still.file.startsWith('/')
      const w = Math.max((tall * 16) / 9, width * (ride ? 1.035 : 1.06)),
        h = (w * 9) / 16
      // The rear wheel meets the upper lane. Leave room for the curve at the right edge.
      const offset = ride && !narrow ? track(size).top + 2 * u - 0.733 * h : height * 0.57 - still.y * h
      const y = Math.max(height - h, Math.min(0, offset))
      const settled = narrow ? width / 2 : width - (ride ? 685 : 400) * u
      const right = ride && !narrow ? width - 135 * u : width
      const full = Math.max(right - w, Math.min(0, settled - still.x * w))
      const x =
        t === 1 || fromRight
          ? full
          : Math.min(
              mix(width - 60 * u - (ride ? 0.43 : still.x) * w, full, ease(t * 1.25)),
              edge - half,
            )
      if (box.dataset.shown !== String(shown)) box.dataset.shown = String(shown)
      put(box, 'zIndex', String(layer))
      put(box, 'transform', `translate3d(${edge}px,0,0) skewX(-14.574deg)`)
      put(shade, 'opacity', String(fromRight ? 0 : mix(0.34, 0, ease(t * 1.6))))
      put(take, 'width', w + 'px')
      put(take, 'height', h + 'px')
      put(take, 'transform', `translate3d(${x - edge}px,${y}px,0)`)
    }
  }
  dispose() {
    this.lanes.live = null
    for (const { image } of this.scenes.values()) image.onload = image.onerror = null
  }
}
