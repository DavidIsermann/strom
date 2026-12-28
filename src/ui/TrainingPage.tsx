import { t } from '../i18n'
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { type Workout } from '../training/session'
import type { WorkoutCommand } from '../training/trainerDrive'
import type { Goal, PhaseName, WorkoutView } from '../workout'
import { useLanePage, useLaneShape } from './lanePage'
import { along } from './lanes'
import { RideBar } from './RideBar'
import { PowerPanel, refusalText, StopDrive, driveStatus } from './PowerPanel'
import {
  availableChange,
  draftPlan,
  goalLabel,
  phaseLabel,
  readPlan,
  type Field,
  type PlanDraft,
} from './trainingEditor'
import { ArrowRight, Check, Clock, Heartbeat, Lightning, Pencil, Target } from './icons'
import { elapsed } from './format'
import { noGoal } from './goals'
import './training-page.css'

type Props = { ride: Workout; close: () => void }
const modes = [
  ['free', t('Frei', 'Free')],
  ['power', t('Watt', 'watts')],
  ['pulse', t('Puls', 'Heart rate')],
] as const

/** Keep the rider's eyes on the road. The target range already lives in the pulse strip. */
export function TargetLink({ ride, edit }: { ride: Workout; edit: () => void }) {
  const view = ride.drive.view
  const active = view && view.phase !== 'free'
  const regulating = view?.control.on
  const seconds = view?.remainingSeconds
  const detail = active && driveStatus(view)
  const timed = seconds != null && view != null
  const duration = timed ? view.elapsedSeconds + seconds : 0
  const elapsedShare =
    timed && duration > 0 ? Math.min(1, Math.max(0, view.elapsedSeconds / duration)) : 0
  const showGoal =
    active && view.goal.kind !== 'free' && (view.goal.kind === 'pulse' ? !ride.pulseTarget : !regulating)
  const off = active && !regulating && view.goal.kind !== 'free' && ride.source === 'trainer'
  return (
    <div className="ride-target" data-active={active || undefined} data-live={regulating || undefined}>
      <button
        className="target-link"
        type="button"
        aria-label={t('Trainingsziel', 'Training goal')}
        title={t('Trainingsziel bearbeiten (T)', 'Edit training goal (T)')}
        onClick={edit}
      >
        <span className="target-caption">
          {active ? (
            <>
              {phaseLabel[view.phase]}
              <Pencil weight="bold" aria-hidden="true" />
            </>
          ) : (
            <>
              <Target aria-hidden="true" weight="bold" />
              {t('Training', 'Training')}
            </>
          )}
        </span>
        {timed && (
          <>
            <span className="interval-time" aria-label={t('Restzeit', 'Time left')}>
              {elapsed(Math.ceil(seconds))}
            </span>
            <span className="interval-line" aria-hidden="true">
              <span style={{ transform: 'scaleX(' + elapsedShare + ')' }} />
            </span>
          </>
        )}
        {showGoal && <span className="target-prescription">{goalLabel(view.goal)}</span>}
        {regulating && (
          <span className="target-state">
            {view.confirmed?.watts == null ? (
              t('Freigabe läuft', 'Allowing control')
            ) : (
              <>
                {t('Soll', 'Target')} <b>{view.confirmed.watts} W</b>
              </>
            )}
          </span>
        )}
        {off && (
          <span className="target-state">
            {ride.drive.releasing ? t('Wird beendet', 'Ending') : t('Regelung aus', 'Control off')}
          </span>
        )}
        {detail && <small>{detail}</small>}
      </button>
      {regulating && <StopDrive ride={ride} />}
    </div>
  )
}

// A tap can put a different command under the same finger. Touch events
// often start the click count over on the new node. CurrentGoal remounts on
// each section. Restart the guard when the editor or handback notice goes
// away, even if the goal hasn't changed. Stop is never subject to this guard.
function useFollowUpGuard(editing: boolean, active: boolean, drive: Workout['drive']) {
  const [locked, setLocked] = useState(true)
  const { releasing, checking } = drive
  useLayoutEffect(() => {
    setLocked(true)
    if (editing) return
    const timer = window.setTimeout(() => setLocked(false), 650)
    return () => window.clearTimeout(timer)
  }, [editing, active, releasing, checking])
  return locked
}

export function TrainingPage({ ride, close }: Props) {
  const { page, canvas, painter, size } = useLanePage()
  const { width, height, u, narrow } = size
  // The three tracks finish on the right, following the angle of the brand.
  const strokes = useMemo(() => {
    const unit = Math.max(0.55, u)
    const start = width - (narrow ? 76 : 342) * unit
    return [0, 1, 2].map((i) => {
      const y = height - (60 - i * 15) * unit
      return along(
        [
          [start + i * 18 * unit, y],
          [width + 35, y],
        ],
        8 * unit,
      )
    })
  }, [width, height, u, narrow])
  useLaneShape(painter, size, strokes, null)
  const v = ride.drive.view
  const now = !!v && v.phase !== 'free'
  const key = v ? v.phase + '-' + v.section.from : 'no-plan'
  return (
    <dialog
      aria-label={t('Trainingsziel', 'Training goal')}
      ref={page}
      className="data-page lane-page training-page"
      onKeyDownCapture={(e) => {
        if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement)
          e.preventDefault()
      }}
      data-narrow={narrow || undefined}
      style={{ '--u': u + 'px' } as CSSProperties}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="lane-veil" aria-hidden="true" />
      <canvas className="data-lanes" aria-hidden="true" ref={canvas} />
      <RideBar ride={ride} close={close} title={t('Training', 'Training')} />
      <div className="plan-scroll" key={key}>
        {ride.guideProblem || ride.session?.conflict ? (
          <div className="plan-sheet">
            <h2>{t('Training', 'Training')}</h2>
            <p role="alert">
              {ride.guideProblem ||
                t(
                  'Diese Aufzeichnung wurde in einem anderen Fenster geändert.',
                  'This recording was changed in another window.',
                )}
            </p>
            <button className="lane-button" onClick={close}>
              {t('Zurück', 'Back')}
            </button>
          </div>
        ) : now ? (
          <CurrentGoal ride={ride} view={v} close={close} />
        ) : (
          <PlanForm ride={ride} close={close} />
        )}
      </div>
    </dialog>
  )
}

function CurrentGoal({ ride, view, close }: Props & { view: WorkoutView }) {
  const [edit, showEdit] = useState(false)
  const locked = useFollowUpGuard(edit, view.control.on, ride.drive)
  const [error, setError] = useState('')
  const remaining = view.remainingSeconds
  const at = view.section
  const next = view.next
  function act(command: WorkoutCommand) {
    const reason = ride.changeGoal(command)
    if (reason) setError(refusalText[reason])
  }
  if (edit) return <PlanForm ride={ride} view={view} close={() => showEdit(false)} />
  return (
    <div className="plan-sheet current-goal">
      <div className="phase-body">
        <p className="plan-eyebrow">
          <Clock weight="bold" />
          {phaseLabel[view.phase]}
          <span>
            {remaining == null
              ? elapsed(view.elapsedSeconds) + t(' gefahren', ' ridden')
              : elapsed(Math.ceil(remaining)) + t(' übrig', ' left')}
          </span>
        </p>
        <h2>{goalLabel(view.goal)}</h2>
        <div className="plan-links">
          <button type="button" className="plan-text" onClick={() => showEdit(true)}>
            <Pencil />
            {t('Ziel ändern', 'Change goal')}
          </button>
          {next && next !== 'free' && (
            <button
              type="button"
              className="plan-text"
              disabled={locked}
              onClick={(event) => {
                if (event.detail <= 1) act({ type: 'next', at })
              }}
            >
              {phaseLabel[next]} {t('starten', 'start')} <ArrowRight />
            </button>
          )}
        </div>
        {next && next !== 'free' && view.nextGoal && (
          <p className="training-note">
            {phaseLabel[next]} · {goalLabel(view.nextGoal)}
            {view.nextGoal.kind === 'pulse' && ' · Start ' + view.nextGoal.startWatts + ' W'}
          </p>
        )}
        <button className="plan-text leave-plan" type="button" onClick={() => act({ type: 'free' })}>
          {t('Plan beenden', 'End plan')}
        </button>
        {error && (
          <p className="plan-problem" role="alert">
            {error}
          </p>
        )}
      </div>
      <PowerPanel ride={ride} view={view} close={close} locked={locked} />
      <div className="plan-actions">
        <button className="plan-text" onClick={close}>
          {t('Zurück zur Fahrt', 'Back to the ride')} <ArrowRight />
        </button>
      </div>
    </div>
  )
}

function PlanForm({ ride, view, close }: Props & { view?: WorkoutView }) {
  const root = useRef<HTMLDivElement>(null)
  const [initial] = useState(() => view?.section ?? ride.drive.view?.section)
  const [draft, setDraft] = useState(() =>
    draftPlan(
      view ? { main: { goal: view.goal } } : ride.session ? undefined : ride.plannedWorkout,
      ride.profile.pulseTarget,
    ),
  )
  const [error, problem] = useState<{ field?: Field; message: string }>()
  const changing = !!view
  const phase: PhaseName = view?.phase ?? 'main'
  const { kind } = draft
  const free = kind === 'free'
  const active = !!view?.control.on
  function update(patch: Partial<PlanDraft>) {
    setDraft((old) => ({ ...old, ...patch }))
    problem(undefined)
  }
  function show(issue: { field?: Field; message: string }) {
    problem(issue)
    if (issue.field)
      root.current?.querySelector<HTMLInputElement>('[name="' + issue.field + '"]')?.focus()
  }
  function save() {
    if (view) {
      const chosen = availableChange(draft, phase)
      if (!chosen.ok) return show(chosen)
      // Applying an unchanged editor must not add another section to the recording.
      const goal = view.goal
      if (
        chosen.goal.kind === goal.kind &&
        (goal.kind === 'free' ||
          (goal.kind === 'power' && chosen.goal.kind === 'power' && chosen.goal.watts === goal.watts) ||
          (goal.kind === 'pulse' &&
            chosen.goal.kind === 'pulse' &&
            chosen.goal.min === goal.min &&
            chosen.goal.max === goal.max &&
            chosen.goal.startWatts === goal.startWatts))
      ) {
        close()
        return
      }
      const now = ride.drive.view
      if (!now || now.section.phase !== view.section.phase || now.section.from !== view.section.from)
        return show({ message: refusalText.outdated })
      const refusal = ride.changeGoal({
        type: 'change',
        at: view.section,
        now: { goal: chosen.goal, seconds: now.remainingSeconds ?? undefined },
      })
      if (refusal) return show({ message: refusalText[refusal] })
      close()
      return
    }
    const result = readPlan(draft)
    if (!result.ok) return show(result)
    if (!ride.session) {
      if (!ride.plan(result.plan))
        return show({
          message: t('Das Ziel konnte nicht übernommen werden.', 'The goal could not be applied.'),
        })
      if (!result.plan) ride.updateProfile(noGoal)
      close()
    } else if (!result.plan) close()
    else if (!ride.guideNow(result.plan, initial))
      show({
        message:
          ride.guideProblem ||
          t(
            'Das Ziel konnte nicht gestartet werden. Prüfe den aktuellen Abschnitt.',
            'The goal could not be started. Check the current section.',
          ),
      })
  }

  function number(field: Field, title: string, unit: string, placeholder = '–', disabled = false) {
    return (
      <label className="plan-field" data-disabled={disabled || undefined}>
        <span>{title}</span>
        <span className="plan-number">
          <input
            name={field}
            aria-label={title}
            inputMode="numeric"
            autoComplete="off"
            disabled={disabled}
            placeholder={placeholder}
            maxLength={4}
            aria-invalid={error?.field === field || undefined}
            aria-describedby={error?.field === field ? 'plan-error' : undefined}
            value={disabled ? '' : draft[field]}
            onChange={(e) => update({ [field]: e.target.value })}
          />
          <small>{unit}</small>
        </span>
      </label>
    )
  }
  const pace = kind === 'pulse'
  const title = changing
    ? t(phaseLabel[phase] + ' ändern', 'Change ' + phaseLabel[phase].toLowerCase())
    : ride.session
      ? t('Ab jetzt', 'From now on')
      : t('Dein Training', 'Your training')
  const submit = changing
    ? active && !free
      ? t('Ziel an Rolle senden', 'Send goal to trainer')
      : t('Ziel übernehmen', 'Apply goal')
    : ride.session
      ? free
        ? t('Zurück zur Fahrt', 'Back to the ride')
        : t('Plan starten', 'Start plan')
      : free
        ? t('Freie Fahrt wählen', 'Choose free ride')
        : t('Plan übernehmen', 'Apply plan')
  const changeMode = (selected: Goal['kind']) => update({ kind: selected })
  const mainTime = Number(draft.main)
  const total = Number(draft.warmup) + mainTime + Number(draft.cooldown)
  return (
    <div className="plan-sheet" ref={root}>
      <p className="plan-eyebrow">
        <Target weight="bold" /> {title}
      </p>
      <div className="mode-tabs" role="group" aria-label={t('Zielmodus', 'Goal mode')}>
        {modes
          .filter(([name]) => name !== 'pulse' || phase === 'main')
          .map(([name, label]) => (
            <button
              type="button"
              key={name}
              aria-pressed={kind === name}
              onClick={() => changeMode(name)}
            >
              {label}
            </button>
          ))}
      </div>
      {free ? (
        <div className="plan-freedom">
          <h3>{changing ? t('Ohne Vorgabe', 'No target') : t('Freie Fahrt', 'Free ride')}</h3>
          {changing && view?.control.on && (
            <p className="training-note">
              {t('Regelung wird ausgeschaltet.', 'Control is being turned off.')}
            </p>
          )}
          {!ride.session && !!(ride.profile.targetKm || ride.profile.targetMinutes) && (
            <p className="training-note">
              {t('Zeit- und Distanzziel entfallen.', 'Time and distance goals are dropped.')}
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="plan-entry goal-fields">
            {pace ? (
              <>
                {number('min', t('Puls von', 'Heart rate from'), 'bpm')}
                {number('max', t('Puls bis', 'Heart rate to'), 'bpm')}
                {number('start', t('Startleistung', 'Starting power'), 'W')}
              </>
            ) : (
              number('power', t('Zielwatt', 'Target power'), 'W')
            )}
          </div>
          {!changing && (
            <section
              aria-label={t('Trainingsabschnitte', 'Training sections')}
              className="phase-sequence"
            >
              <header>
                <h3>{t('Abschnitte', 'Sections')}</h3>
                <span>
                  {mainTime > 0 && Number.isInteger(total)
                    ? total + t(' min gesamt', ' min in total')
                    : t('Offenes Ende', 'Open end')}
                </span>
              </header>
              <div className="phase-track">
                {(['warmup', 'main', 'cooldown'] as const).map((key) => (
                  <div key={key} className={'phase-' + key}>
                    {number(key, phaseLabel[key], 'min', key === 'main' ? 'offen' : '–')}
                    {key === 'main' ? (
                      <p>
                        {pace ? <Heartbeat /> : <Lightning />}{' '}
                        {pace ? t('Pulsziel', 'Heart rate goal') : t('Wattziel', 'Power target')}
                      </p>
                    ) : (
                      number(
                        key === 'warmup' ? 'warmupW' : 'cooldownW',
                        phaseLabel[key] + t(' in Watt', ' in watts'),
                        'W',
                        'frei',
                        !(+draft[key] > 0),
                      )
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {view?.control.on && (
        <div className="plan-links">
          <StopDrive ride={ride} />
          <p className="training-note">
            {t('Regelung aktiv · Max.', 'Control active · max.')} {view.control.acceptedMaxWatts} W
          </p>
        </div>
      )}
      {error && (
        <p id="plan-error" className="plan-problem" role="alert">
          {error.message}
        </p>
      )}
      <div className="plan-actions">
        <button className="lane-button" type="button" onClick={save}>
          <Check weight="bold" />
          {submit}
        </button>
        <button className="plan-text" type="button" onClick={close}>
          {t('Abbrechen', 'Cancel')}
        </button>
      </div>
    </div>
  )
}
