import { t } from '../i18n'
import { useMemo } from 'react'
import type { BuildStage } from '../world/assembly'
import type { Circuit } from '../world/course'
import { assemblyPlan } from './assemblyPlan'
import { Attribution } from './shared'
import './assembly.css'

// Only advance the line when the builder reaches the corresponding operation.
// The fractions describe the illustration, not elapsed time or bytes loaded.
const strokes: Record<BuildStage, [number, string]> = {
  start: [0.02, t('Strecke laden', 'Loading route')],
  terrain: [0.14, t('Gelände laden', 'Loading terrain')],
  route: [0.38, t('Fahrbahn aufbauen', 'Building road')],
  buildings: [0.53, t('Stadt aufbauen', 'Building city')],
  places: [0.65, t('Umgebung aufbauen', 'Building surroundings')],
  people: [0.73, t('Bewegung vorbereiten', 'Preparing movement')],
  rider: [0.8, t('Ausrüstung laden', 'Loading kit')],
  light: [0.9, t('Licht berechnen', 'Setting up light')],
  view: [1, t('Kamera ausrichten', 'Aligning camera')],
}

export function AssemblyView({
  course,
  stage,
  start,
}: {
  course: Circuit
  stage: BuildStage
  start: number
}) {
  const plan = useMemo(() => assemblyPlan(course, start), [course, start])
  const [ink, text] = strokes[stage]
  return (
    <div
      className="assembly"
      data-stage={stage}
      role="status"
      aria-label={course.title + t(' wird geladen', ' is loading')}
    >
      <div className="assembly-plan">
        <svg viewBox="0 0 600 360" aria-hidden="true">
          <defs>
            <linearGradient id="assembly-flow" x1="0" x2="1" y1="0" y2="1">
              <stop stopColor="#92c6fa" stopOpacity=".4" />
              <stop offset=".45" stopColor="#8cafe7" stopOpacity=".25" />
              <stop offset="1" stopColor="#79a2db" stopOpacity=".07" />
            </linearGradient>
            <radialGradient id="assembly-fade">
              <stop offset=".7" stopColor="white" />
              <stop offset="1" stopColor="black" />
            </radialGradient>
            <mask id="assembly-edges">
              <rect width="600" height="360" fill="url(#assembly-fade)" />
            </mask>
            <pattern id="assembly-grid" patternUnits="userSpaceOnUse" width="32" height="19.52">
              <path
                d="M0 0 32 19.52M0 19.52 32 0"
                fill="none"
                stroke="#c1d9ff"
                strokeOpacity=".145"
                strokeWidth=".55"
              />
              <circle cx="16" cy="9.76" r=".95" fill="#aac6ed" opacity=".37" />
            </pattern>
          </defs>
          <g mask="url(#assembly-edges)">
            <rect width="600" height="360" fill="url(#assembly-grid)" />
            <path
              d={plan.water}
              fill="url(#assembly-flow)"
              stroke="#b3d5ff"
              strokeOpacity=".46"
              strokeWidth=".85"
            />
          </g>
          <g strokeLinejoin="round" fill="none">
            <path d={plan.base} stroke="#0c121f" strokeWidth="5" opacity=".53" />
            <path d={plan.pins} stroke="#cdd8fb" strokeWidth="1.2" opacity=".45" />
            <path d={plan.route} stroke="#121a27" strokeWidth="6" />
            <path d={plan.route} stroke="#bdc9db" strokeWidth="3" opacity=".71" />
            <path
              d={plan.route}
              className="assembly-ink"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={1 - ink}
              strokeLinecap="round"
              strokeWidth="4"
            />
          </g>
          <g transform={'translate(' + plan.start.join(' ') + ')'}>
            <circle r="14" fill="var(--lime)" opacity=".14" />
            <circle r="8" fill="#1d2332" stroke="white" strokeWidth="2" />
            <circle r="4" fill="var(--lime)" />
          </g>
        </svg>
        <div className="assembly-step" aria-hidden="true">
          <i />
          {text}
        </div>
      </div>
      <Attribution />
    </div>
  )
}
