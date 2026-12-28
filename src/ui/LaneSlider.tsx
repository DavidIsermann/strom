import { t } from '../i18n'
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { closestIndex } from '../trends/plot'
import { clamp } from './lanes'
import { leaning, type Rows } from './dataLanes'

type Props = {
  label: string
  /** Positions of the values between 0 and 1. */
  points: readonly { x: number }[]
  rows: Rows
  height: number
  cursor: number | null
  setCursor: (i: number | null) => void
  describe: (i: number) => string
  pin?: (i: number) => void
  /** Handles a click and the enter key when there is nothing to pin. */
  pick?: (x: number, i: number) => void
  hover?: (x: number) => void
  leave?: () => void
  clickable?: boolean
  style?: CSSProperties
  children?: ReactNode
}

/** Reads the lanes along their lean, with the pointer or the keyboard. */
export function LaneSlider(props: Props) {
  const { label, points, rows, height, cursor, setCursor, describe, pin, pick, hover, leave } = props
  const last = points.length - 1
  const at = clamp(cursor ?? last, 0, last)
  const along = (e: PointerEvent) => {
    const scroll = e.currentTarget.closest('dialog')?.scrollTop ?? 0
    return e.clientX - (leaning(rows, 0, e.clientY + scroll) - leaning(rows, 0, rows.base))
  }
  const indexAt = (x: number) =>
    closestIndex(points, clamp((x - rows.from) / (rows.to - rows.from), 0, 1))
  function move(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' && !e.buttons) return
    const x = along(e)
    hover?.(x)
    setCursor(indexAt(x))
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if ((pin || pick) && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      if (pin) pin(at)
      else pick?.(rows.from + points[at].x * (rows.to - rows.from), at)
      return
    }
    const step = e.shiftKey ? Math.max(1, Math.round(last / 20)) : 1
    const page = Math.max(1, Math.round(last / 10))
    const actions: Record<string, number> = {
      Home: 0,
      End: last,
      ArrowRight: at + step,
      ArrowUp: at + step,
      ArrowLeft: at - step,
      ArrowDown: at - step,
      PageUp: at + page,
      PageDown: at - page,
    }
    if (!Object.hasOwn(actions, e.key)) return
    e.preventDefault()
    setCursor(clamp(actions[e.key], 0, last))
  }
  if (last < 0) return null
  const top = rows.top
  return (
    <div
      className="lane-slider"
      role="slider"
      aria-label={label}
      aria-description={
        pin
          ? t(
              'Zeitpunkt mit Klick oder Eingabetaste für den 3D-Rückblick markieren.',
              'Mark a moment for the 3D replay with a click or the Enter key.',
            )
          : undefined
      }
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={at}
      aria-valuetext={describe(at)}
      data-clickable={props.clickable || undefined}
      style={{ left: rows.from, right: 0, top, height: height - top, ...props.style }}
      onPointerMove={move}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerUp={(e) => {
        if (e.button) return
        const x = along(e)
        if (pin) pin(indexAt(x))
        else pick?.(x, indexAt(x))
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return
        leave?.()
        if (!e.currentTarget.matches(':focus-visible')) setCursor(null)
      }}
      onFocus={(e) => {
        if (e.currentTarget.matches(':focus-visible')) setCursor(at)
      }}
      onBlur={() => setCursor(null)}
      onKeyDown={key}
    >
      {props.children}
    </div>
  )
}
