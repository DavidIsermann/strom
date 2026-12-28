import { t } from '../i18n'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Circuit } from '../world/course'
import { clamp, lean, mix, track, type Size } from './lanes'
import {
  goalAt,
  goalKinds,
  goalMarks,
  goalMost,
  goalScale,
  goalText,
  isExact,
  noGoal,
  readGoal,
  stepGoal,
} from './goals'
import type { Goal, GoalKind } from './goals'

const names: Record<GoalKind, [string, string]> = {
  minutes: [t('Zeit', 'Time'), t('Ziel in Minuten', 'Goal in minutes')],
  km: [t('Distanz', 'Distance'), t('Ziel in Kilometern', 'Goal in kilometres')],
  laps: [t('Runden', 'Laps'), t('Ziel in Runden', 'Goal in laps')],
}
const units: Record<GoalKind, string> = { minutes: ' min', km: ' km', laps: '' }

/** Horizontal place of a goal on the lanes, or undefined while there is none. `base` is the goal that
 * chooses the scale. During a drag it is the saved goal, so the scale holds still. */
export function goalEdge(goal: Goal, course: Circuit, pace: number, size: Size, base: Goal = goal) {
  const { kind, minutes } = readGoal(goal, course, pace)
  if (!kind) return
  const { from, to } = track(size)
  const { min, max } = goalScale(base, course, pace)
  return mix(from, to, (clamp(minutes, min, max) - min) / (max - min))
}

/** Time, distance and laps are three scales on the lanes themselves. */
export function GoalLanes({
  course,
  goal,
  pace,
  size,
  preview,
  commit,
}: {
  course: Circuit
  goal: Goal
  pace: number
  size: Size
  preview: (goal: Goal | null) => void
  commit: (goal: Goal) => void
}) {
  const { u, narrow, width } = size
  const { pitch, thick, top, middle, from, to } = track(size)
  /** `held` is the place of the grip until the pointer leaves it. A tap there keeps the exact goal. */
  const drag = useRef<{ kind: GoalKind; goal?: Goal; held?: number } | null>(null)
  /** The goal at the start of a drag. */
  const [base, setBase] = useState<Goal | null>(null)
  const [focus, setFocus] = useState<GoalKind | null>(null)
  const value = readGoal(goal, course, pace)
  const scale = goalScale(base ?? goal, course, pace)
  const edge = goalEdge(goal, course, pace, size, base ?? goal)
  const place = (minutes: number) => mix(from, to, (minutes - scale.min) / (scale.max - scale.min))
  const seek = (e: PointerEvent) => {
    if (!drag.current) return
    const x = e.clientX - (middle - e.clientY) * lean
    const { kind, held } = drag.current
    if (held !== undefined && Math.abs(x - held) < 10 * u) return
    drag.current.held = undefined
    const minutes = mix(scale.min, scale.max, (x - from) / (to - from))
    drag.current.goal = goalAt(kind, minutes, course, pace, scale)
    preview(drag.current.goal)
  }
  const release = () => {
    drag.current = null
    setBase(null)
    preview(null)
  }
  const drop = () => {
    if (!drag.current) return
    if (drag.current.goal) commit(drag.current.goal)
    release()
  }
  const key = (e: KeyboardEvent, kind: GoalKind) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key] as 1 | -1 | undefined
    if (by) commit(stepGoal(kind, goal, by, course, pace))
    else if (e.key === 'Delete' || e.key === 'Backspace') commit(noGoal)
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <div className="goal-lanes">
      {goalKinds.map((kind, lane) => {
        const exact = isExact(kind, goal, value)
        const now = value.kind ? +value[kind].toFixed(2) : 0
        const text = value.kind ? goalText(kind, value, exact) : names[kind][0]
        const y = top + lane * pitch
        const slant = (middle - (y + thick / 2)) * lean
        return (
          <div
            key={kind}
            className={'goal-lane lane-' + kind + (exact ? ' set' : '') + (value.kind ? '' : ' free')}
            role="slider"
            tabIndex={0}
            aria-label={names[kind][1]}
            aria-valuemin={0}
            aria-valuemax={Math.max(now, goalMost(kind, scale, course, pace))}
            aria-valuenow={now}
            aria-valuetext={value.kind ? text : t('Kein Ziel', 'No goal')}
            style={{
              top: y,
              height: thick,
              lineHeight: thick + 'px',
              width: narrow ? width : to + 45 * u,
            }}
            onFocus={() => setFocus(kind)}
            onBlur={() => setFocus(null)}
            onKeyDown={(e) => key(e, kind)}
            onPointerDown={(e) => {
              if (e.button) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { kind, held: exact ? edge : undefined }
              setBase(goal)
              seek(e)
            }}
            onPointerMove={seek}
            onPointerUp={drop}
            onPointerCancel={release}
          >
            <b>{text}</b>
            {goalMarks(kind, course, pace, scale).map(({ at, text: mark }, i, all) => {
              const x = place(at)
              if (edge !== undefined && Math.abs(x - edge) < 30 * u) return null
              return (
                <i
                  key={mark}
                  className={edge !== undefined && x > edge ? 'ahead' : undefined}
                  style={{ left: x + slant }}
                >
                  {mark}
                  {i === all.length - 1 && units[kind]}
                </i>
              )
            })}
          </div>
        )
      })}
      <i
        className="goal-grip"
        data-focus={focus ?? undefined}
        style={{
          top: top - 9 * u,
          height: 2 * pitch + thick + 18 * u,
          transform: `translateX(${edge ?? from - 26 * u}px) skewX(-14.574deg)`,
        }}
      />
    </div>
  )
}
