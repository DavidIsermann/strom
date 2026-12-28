import { t } from '../i18n'
import type { RideFrame } from '../ride'
import { targetSecond, type RideTargets } from '../training/sectionTargets'

/** Boundaries are sums of fractional clock readings, see workoutSummary.ts. */
const sameInstantSeconds = 1e-6
const limits = ({ min, max }: { min: number; max: number }) => min + '–' + max + ' bpm'

/** What the ride report says beside its pulse curve, for one recorded second or the whole ride.
 * `undefined` if there is nothing to explain. */
export function targetText(targets: RideTargets, frame?: RideFrame): string | undefined {
  if (targets.kind === 'none') return
  if (targets.kind === 'invalid') return t('Pulsziel nicht lesbar', 'Heart rate goal not readable')
  const { kind, spans } = targets
  if (!spans.length) return
  const [{ target }] = spans
  if (kind === 'ride') return targets.time && t('Deine Zone 2 · ', 'Your zone 2 · ') + limits(target)
  if (frame) {
    const own = targetSecond(spans, frame)
    if (own) return t('Pulsziel · ', 'Heart rate goal · ') + limits(own.target)
    // A second on both sides of a boundary has a target, but its only mean belongs to neither.
    const start = Math.ceil(frame.seconds) - 1
    const shared = spans.some(
      ({ from, to }) => from < frame.seconds - sameInstantSeconds && to > start + sameInstantSeconds,
    )
    return shared
      ? t('Abschnittswechsel', 'Section change')
      : t('Hier ohne Pulsziel', 'No heart rate goal here')
  }
  const same = spans.every((s) => s.target.min === target.min && s.target.max === target.max)
  return same
    ? t('Pulsziel · ', 'Heart rate goal · ') + limits(target)
    : t('Pulsziel je Abschnitt', 'Heart rate goal per section')
}
