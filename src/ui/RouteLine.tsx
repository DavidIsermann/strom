import { memo, useMemo } from 'react'
import type { Circuit } from '../world/course'

export const RouteLine = memo(function RouteLine({ course }: { course: Circuit }) {
  const line = useMemo(() => {
    const points = course.sections(Math.max(19, course.length / 480))
    const minX = Math.min(...points.map((p) => p.x)),
      minZ = Math.min(...points.map((p) => p.z))
    const w = Math.max(...points.map((p) => p.x)) - minX,
      h = Math.max(...points.map((p) => p.z)) - minZ
    const scale = Math.min(68 / w, 56 / h)
    return (
      points
        .map(
          (p, i) =>
            (i ? 'L' : 'M') +
            (38 + (p.x - minX - w / 2) * scale).toFixed(1) +
            ' ' +
            (32 + (p.z - minZ - h / 2) * scale).toFixed(1),
        )
        .join('') + 'Z'
    )
  }, [course])
  return (
    <svg className="route-line" viewBox="0 0 76 64" aria-hidden="true">
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
})
