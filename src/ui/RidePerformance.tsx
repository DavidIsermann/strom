import { t } from '../i18n'
import { circuits } from '../world/course'
import { elapsed, fixed, km } from './format'
import type { RideTimingReport } from './rideTiming'

/** One bar per complete second of visible riding. No graphics benchmark, new
 * render loop or readback. Only the settings sheet subscribes to this view. */
export function RidePerformance({ report, active }: { report: RideTimingReport; active: boolean }) {
  const { recent, maxMs, over50, seconds, fps } = report
  const course = circuits[report.route]
  const segment = course.progress(report.positionM).segment
  const max = Math.max(...recent)
  const min = Math.min(...recent)
  const ceiling = Math.max(60, Math.ceil(max / 30) * 30)
  const range = min === max ? min : min + '–' + max
  const gap = maxMs >= 1000 ? fixed(maxMs / 1000, 2) + ' s' : fixed(maxMs) + ' ms'
  return (
    <details className="ride-performance">
      <summary>
        {active
          ? t('Bildrate der Fahrt', 'Frame rate of the ride')
          : t('Bildrate der letzten Fahrt', 'Frame rate of the last ride')}
      </summary>
      <div className="trace-caption">
        <span>
          {course.title} · {elapsed(seconds)}
        </span>
        <b>
          Ø {fixed(fps)} {t('Bilder/s', 'fps')}
        </b>
      </div>
      <svg
        viewBox="0 0 360 52"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          t('Bildrate über ', 'Frame rate over ') +
          recent.length +
          ' s, ' +
          range +
          t(' Bilder pro Sekunde', ' frames per second')
        }
      >
        <path
          stroke="currentColor"
          opacity=".18"
          d="M0 50h360M0 2h360"
          strokeDasharray="2 3"
          fill="none"
        />
        {recent.map((frames, i) => {
          const height = Math.max(1.5, (frames / ceiling) * 48)
          return (
            <rect
              key={i}
              x={(60 - recent.length + i) * 6 + 0.8}
              y={50 - height}
              width="4.4"
              height={height}
              rx="1.25"
              fill="currentColor"
            />
          )
        })}
      </svg>
      <div className="trace-caption">
        <span>
          {t('Letzte', 'Last')} {recent.length} s
        </span>
        <span>
          {range} {t('Bilder/s', 'fps')}
        </span>
      </div>
      <p className="pacing-note">
        {t('Längster Bildabstand', 'Longest frame gap')} <strong>{gap}</strong> {t('bei km', 'at km')}{' '}
        {km(report.distanceM)} · {segment}.{' '}
        {over50 === 0
          ? t('Alle Abstände unter 51 ms.', 'All gaps under 51 ms.')
          : over50 === 1
            ? t('Ein Abstand über 50 ms.', 'One gap over 50 ms.')
            : over50 + t(' Abstände über 50 ms.', ' gaps over 50 ms.')}
      </p>
      <p className="fine">
        {t(
          'Nur sichtbare Fahrzeit in diesem Tab. Die Messung endet beim Neuladen.',
          'Only visible ride time in this tab. The measurement ends on reload.',
        )}
      </p>
    </details>
  )
}
