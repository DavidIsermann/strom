import { createRig } from '../../src/promenade-people/rig'
import type { Outfit } from '../../src/promenade-people/wardrobe'
import { skeleton } from './measure'

const frames = 12
const pen = 'fill="none" stroke-linecap="round" stroke-linejoin="round"'
const scale = 118
const cell = { width: 136, height: 262 }

/** One stride per row, seen from the left with the near leg in the darker ink. */
export function filmstrip(rows: readonly (readonly [string, Outfit])[]) {
  const pose = createRig()
  const parts: string[] = []
  rows.forEach(([name, outfit], row) => {
    const floor = (row + 1) * cell.height - 18
    parts.push(`<text fill="#1b2733" x="8" y="${floor - 226}">${name}</text>`)
    parts.push(
      `<path fill="none" stroke="#aab3b8" stroke-width="1" d="M0 ${floor}H${frames * cell.width}"/>`,
    )
    for (let i = 0; i < frames; i++) {
      const distance = (i / frames) * outfit.stride
      const state = { x: 0, y: 0, z: 0, heading: 0, slope: 0, turn: 0, speedFraction: 1, distance }
      const joints = pose(outfit, state, 0)
      const left = (i + 0.46) * cell.width
      const at = (p: { y: number; z: number }) =>
        `${(left - p.z * scale).toFixed(1)} ${(floor - p.y * scale).toFixed(1)}`
      for (const side of [1, 0] as const) {
        const s = skeleton(joints, side)
        const line = (...p: { y: number; z: number }[]) =>
          `<path ${pen} stroke-width="4" stroke="${side ? '#d98b5f' : '#1b2733'}" d="M${p.map(at).join('L')}"/>`
        parts.push(line(s.hip, s.knee, s.ankle, s.heel, s.toe, s.ankle))
        parts.push(line(s.shoulder, s.elbow, s.wrist))
        if (!side) parts.push(line(s.hip, s.shoulder, s.head))
      }
    }
  })
  const width = frames * cell.width,
    height = rows.length * cell.height
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
<rect width="100%" height="100%" fill="#fff"/>
<g font-family="sans-serif" font-size="16">
${parts.join('\n')}
</g>
</svg>
`
}
