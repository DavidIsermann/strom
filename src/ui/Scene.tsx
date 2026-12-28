import { t } from '../i18n'
import { useRoom } from './RideRoom'
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { WorldStats, createWorld } from '../world/renderer'
import type { Workout } from '../training/session'
import type { Review } from '../training/replay'
import { circuits } from '../world/course'
import type { BuildStage } from '../world/assembly'
import { AssemblyView } from './AssemblyView'
import type { TryOn } from './fitting'
import { ArrowClockwise } from './icons'
import { RideTiming, type RideTimingReport } from './rideTiming'

export type SceneStats = { world?: WorldStats; ride?: RideTimingReport }
export type LoadState = 'loading' | 'ready' | 'fallback'
export interface SceneHandle {
  photo: () => Promise<Blob | null>
}
type World = Awaited<ReturnType<typeof createWorld>>
type SceneProps = {
  ref?: Ref<SceneHandle>
  review?: Review
  home: boolean
  /** The menu presents a film. No WebGL context, terrain, or animation loop is needed. */
  standby: boolean
  ride: Workout
  load: LoadState
  onLoad: (s: LoadState) => void
  frozen: boolean
  preview: TryOn | null
  stats: (s: SceneStats) => void
}
export default function Scene({
  ref,
  review,
  home,
  standby,
  ride,
  load,
  onLoad,
  frozen,
  stats,
  preview,
}: SceneProps) {
  const room = useRoom()
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World | null>(null)
  // Keep the latest ride while its world is rebuilt, even during a replay.
  const timing = useRef<RideTiming | null>(null)
  const pending = useRef<((blob: Blob | null) => void) | null>(null)
  useImperativeHandle(
    ref,
    () => ({
      photo: () =>
        new Promise<Blob | null>((resolve) => {
          if (pending.current || !world.current || document.hidden) return resolve(null)
          pending.current = resolve
        }),
    }),
    [],
  )
  const block = useRef(frozen)
  const lobby = useRef(home)
  const fitting = useRef(preview)
  const [attempt, retry] = useState(0)
  const [stage, showStage] = useState<BuildStage>('start')
  const route = review?.options.route ?? ride.course.id
  const viewing = useRef(review)
  const recovering = useRef(false)
  useEffect(() => {
    recovering.current = false
  }, [route])
  useEffect(() => {
    block.current = frozen
    lobby.current = home
  }, [frozen, home])
  useEffect(() => {
    fitting.current = preview
    viewing.current = review
    world.current?.setOptions(
      review?.options ?? (preview ? { ...ride.scenery, rider: preview.style } : ride.scenery),
    )
  }, [ride, ride.profile, ride.light, preview, review])
  useEffect(() => {
    if (standby) {
      // The city is released on leaving the ride. Keep the final timing sample
      // (even if it falls between reports) without showing a stale live FPS.
      stats({ ride: timing.current?.snapshot() })
      return
    }
    let frame = 0,
      dead = false,
      last = -Infinity,
      lastReport = 0,
      lastReplay = -1
    const node = canvas.current!
    const controller = new AbortController()
    const interrupt = () => timing.current?.suspend()
    const reset = () => {
      interrupt()
      pending.current?.(null)
      pending.current = null
      viewing.current?.playback.suspend()
    }
    const onFail = (err: unknown, interrupted = false) => {
      if (dead) return
      dead = true
      controller.abort()
      reset()
      console.warn('3D-Ansicht nicht verfügbar.', err)
      cancelAnimationFrame(frame)
      world.current?.dispose()
      world.current = null
      // Re-create once on a fresh canvas. The renderer releases immutable
      // texture sources on upload, so a plain context restore is insufficient.
      if (interrupted && !recovering.current) {
        recovering.current = true
        onLoad('loading')
        retry((i) => i + 1)
        return
      }
      onLoad('fallback')
    }
    const lose = (e: Event) => {
      e.preventDefault()
      onFail(t('WebGL-Kontext unterbrochen', 'WebGL context interrupted'), true)
    }
    function draw(now: number) {
      if (dead || !world.current) return
      frame = requestAnimationFrame(draw)
      const tour = fitting.current?.tour
      const replay = viewing.current?.playback
      const live = ride.running && !replay && !fitting.current && !lobby.current && !block.current
      if (!live || document.hidden) interrupt()
      if (document.hidden) {
        replay?.suspend()
        return
      }
      const limit = replay
        ? replay.playing || replay.snapshot() !== lastReplay
          ? 0
          : 48
        : tour
          ? 30
          : block.current
            ? 240
            : ride.running
              ? 0
              : 48
      if (!pending.current && !world.current.dirty && now - last < limit) return
      try {
        if (replay) {
          replay.tick(now)
          lastReplay = replay.snapshot()
          world.current.draw(now, replay.point().motion, 'ride', 0, !replay.playing)
        } else if (tour)
          world.current.draw(now, { ...tour.step(now), worldSeconds: ride.worldSeconds }, tour)
        else {
          const motion = ride.motion
          if (!lobby.current && !fitting.current && ride.session) motion.companion = room.joint.motion()
          world.current.draw(now, motion, lobby.current ? 'home' : 'ride', 0, block.current)
        }
        const session = live && ride.session?.session
        if (session) {
          if (timing.current?.id !== session.id)
            timing.current = new RideTiming(session.id, route, ride.startM)
          timing.current.draw(now, ride.frame.distanceM)
        }
        // Read a single finished frame before WebGL swaps the back buffer.
        // No preserveDrawingBuffer penalty on ordinary training frames.
        if (pending.current) {
          const send = pending.current
          pending.current = null
          try {
            node.toBlob(send, 'image/png')
          } catch {
            send(null)
          }
        }
        if (last === -Infinity) onLoad('ready')
        last = now
        if (now - lastReport > 1500) {
          lastReport = now
          stats({ world: { ...world.current.stats }, ride: timing.current?.snapshot() })
        }
      } catch (err) {
        onFail(err)
      }
    }
    // A hidden tab usually receives no animation callbacks at all.
    document.addEventListener('visibilitychange', interrupt, { signal: controller.signal })
    node.addEventListener('webglcontextlost', lose)
    showStage('start')
    onLoad('loading')
    void (async () => {
      const { createWorld } = await import('../world/renderer')
      if (dead) return
      const next = await createWorld(
        node,
        {
          ...(viewing.current?.options ?? ride.scenery),
          finishPlan: fitting.current
            ? undefined
            : (viewing.current?.playback.finishPlan ?? ride.finishPlan),
        },
        controller.signal,
        showStage,
      )
      if (dead) {
        next.dispose()
        return
      }
      world.current = next
      const outfit = fitting.current?.style
      next.setOptions(
        viewing.current?.options ?? (outfit ? { ...ride.scenery, rider: outfit } : ride.scenery),
      )
      frame = requestAnimationFrame(draw)
    })().catch(onFail)
    return () => {
      dead = true
      reset()
      node.removeEventListener('webglcontextlost', lose)
      controller.abort()
      cancelAnimationFrame(frame)
      world.current?.dispose()
      world.current = null
    }
  }, [ride, route, onLoad, attempt, stats, standby, room])
  return (
    <>
      <canvas
        className="world"
        aria-label={t('3D-Fahrt · ', '3D ride · ') + circuits[route].title}
        key={standby ? 'preview' : route + '-' + attempt}
        ref={canvas}
      />
      <div className="lens" />
      {!standby && load === 'loading' && (
        <AssemblyView
          course={circuits[route]}
          start={review?.playback.point().motion.distanceM ?? ride.startM}
          stage={stage}
        />
      )}
      {!standby && load === 'fallback' && (
        <div role="alert" className="fallback">
          <h2>{t('Training ohne 3D-Ansicht', 'Training without the 3D view')}</h2>
          <p>
            {t(
              'WebGL 2 ist nicht verfügbar. Bluetooth und Aufzeichnung bleiben aktiv.',
              'WebGL 2 is not available. Bluetooth and recording stay active.',
            )}
          </p>
          <button
            className="btn secondary"
            onClick={() => {
              recovering.current = false
              retry((i) => i + 1)
            }}
          >
            <ArrowClockwise />
            {t('Ansicht neu laden', 'Reload view')}
          </button>
        </div>
      )}
    </>
  )
}
