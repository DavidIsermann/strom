import { separation, type PartnerPin } from './RideRoom'

type Point = { x: number; y: number }
export type PinObstacle = readonly [left: number, top: number, right: number, bottom: number]

/** A distant companion gets a chevron at the edge pointing along the
 * bearing from our bike. Never put a false dot on a nearby road. */
export function partnerBearing(pin: Point, me: Point, width: number, height: number) {
  const dx = pin.x - me.x
  const dy = pin.y - me.y
  const half = width / 2,
    high = height / 2
  if (Math.abs(pin.x) <= half - 10 && Math.abs(pin.y) <= high - 10) return null
  const reach = (delta: number, centre: number, edge: number) =>
    delta ? (Math.sign(delta) * edge - centre) / delta : Infinity
  const t = Math.min(reach(dx, me.x, half - 13), reach(dy, me.y, high - 13))
  let x = me.x + dx * t
  let y = me.y + dy * t
  // Leave the compass, map controls, rounded corners and credit clear.
  if (x > half - 74 && y < -high + 50) {
    if (y < -high + 14) x = half - 74
    else y = -high + 50
  }
  if (y > high - 29) {
    if (x < -half + 48) y = high - 49
    else y = high - 29
  }
  return { x, y, angle: (Math.atan2(dx, -dy) * 180) / Math.PI }
}

/** Draw in screen units. A short leader leaves the reported location intact
 * when two riders or a pennant would otherwise cover one another. */
export function partnerOffset(
  x: number,
  y: number,
  me: Point,
  goal?: Point,
  width = Infinity,
  height = Infinity,
  flags?: readonly PinObstacle[],
) {
  const valid = (dx: number, dy: number) => {
    const px = x + dx,
      py = y + dy
    return (
      px >= 10 &&
      px <= width - 10 &&
      py >= 10 &&
      py <= height - 10 &&
      !flags?.some(
        ([left, top, right, bottom]) =>
          px > left - 11 && px < right + 11 && py > top - 11 && py < bottom + 11,
      ) &&
      Math.hypot(me.x - px, me.y - py) >= 22 &&
      (!goal ||
        (Math.hypot(goal.x - px, goal.y - py) >= 19 &&
          (flags !== undefined ||
            !(px > goal.x - 12 && px < goal.x + 27 && py > goal.y - 36 && py < goal.y))))
    )
  }
  if (valid(0, 0)) return { dx: 0, dy: 0 }
  // A wide, slanted flag on the route page may cover the first few rings.
  // Search from the true position outwards, keeping the leader as short as possible.
  for (const r of flags ? [6, 12, 18, 24, 30, 36, 43, 51, 60, 72, 86, 102, 126, 150] : [24, 36, 49]) {
    for (const direction of [0, 4, 1, 3, 7, 5, 2, 6]) {
      const angle = (Math.PI * direction) / 4,
        dx = Math.round(Math.cos(angle) * r),
        dy = Math.round(Math.sin(angle) * r)
      if (valid(dx, dy)) return { dx, dy }
    }
  }
  return { dx: 0, dy: 0 }
}

export function PartnerSymbol({
  pin,
  dx,
  dy,
  angle,
}: {
  pin: PartnerPin
  dx: number
  dy: number
  angle?: number
}) {
  return (
    <g opacity={pin.stale ? 0.67 : 1} className="partner-pin" data-stale={pin.stale || undefined}>
      <title>
        {pin.alias} · {separation(pin)}
      </title>
      {(dx !== 0 || dy !== 0) && <line x2={dx} y2={dy} stroke="#81e8ff" strokeWidth="2" />}
      <g transform={'translate(' + dx + ' ' + dy + ')'}>
        <circle
          r="8"
          fill="#121d28"
          stroke={pin.stale ? '#bac1cf' : '#81e8ff'}
          strokeWidth="2.4"
          strokeDasharray={pin.stale ? '5 3' : undefined}
        />
        {angle === undefined || pin.stale ? (
          <circle r="3.1" fill={pin.stale ? '#bac1cf' : '#81e8ff'} />
        ) : (
          <path d="M0 -5L4 4 0 2 -4 4Z" fill="#81e8ff" transform={'rotate(' + angle + ')'} />
        )}
      </g>
    </g>
  )
}
