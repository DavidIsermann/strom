import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from 'react'
import { chooseLanguage, language, storedLanguage, t, type Language } from '../i18n'
import { validPulseTarget } from '../training/pulse'
import type { Workout } from '../training/session'
import type { SceneStats } from './Scene'
import { RidePerformance } from './RidePerformance'
import { Switch } from './shared'
import { fieldKm } from './goals'
import type { Profile } from '../training/profile'
import { chooseLight, lightChoice, lightHours } from '../training/daylight'
import { LaneChoice, LaneList, LaneScale, LaneSwitch, LaneTitle, floor, straight } from './LaneControls'
import { useLanePage, useLaneShape } from './lanePage'
import { RideBar } from './RideBar'
import './data-page.css'
import './lane-page.css'

const cameras = [
  ['chase', t('Verfolger', 'Chase')],
  ['wide', t('Weit', 'Wide')],
  ['side', t('Seite', 'Side')],
  ['cockpit', t('Lenker', 'Handlebar')],
] as const
export const cameraText = Object.fromEntries(cameras) as Record<Profile['camera'], string>
export const cameraOrder = cameras.map(([key]) => key)
const tabs = [
  ['ride', 'Training'],
  ['visual', t('Darstellung', 'Display')],
  ['sound', t('Ton', 'Sound')],
  ['keys', t('Bedienung', 'Controls')],
] as const
const lights = [
  { id: 'day', text: t('Tag', 'Day') },
  { id: 'sunset', text: t('Abend', 'Evening') },
  { id: 'dusk', text: t('Blaue Stunde', 'Blue hour') },
  { id: 'auto', text: t('Automatisch', 'Automatic') },
] as const
const qualities = [
  { id: 'eco', text: t('Sparsam', 'Eco') },
  { id: 'auto', text: t('Automatisch', 'Automatic') },
  { id: 'high', text: t('Hoch', 'High') },
] as const
const shortcuts = [
  [
    t('Fahrt', 'Ride'),
    [
      [t('Leertaste', 'Space'), 'Pause'],
      ['D', t('Trinken', 'Drink')],
      ['T', t('Trainingsziel', 'Training goal')],
      ['X', t('Regelung ausschalten', 'Turn off control')],
      ['R', t('Rückblick in der Pause', 'Look back while paused')],
      ['↑ / ↓', t('Probefahrt ±10 Watt', 'Demo ride ±10 watts')],
    ],
  ],
  [
    t('Ansicht', 'View'),
    [
      ['C', t('Kamera', 'Camera')],
      ['H', t('Anzeige reduzieren', 'Reduce display')],
      ['M', t('Streckenkarte', 'Route map')],
      ['P', t('Streckenfoto', 'Photo')],
      ['F', t('Vollbild', 'Full screen')],
    ],
  ],
  [
    t('Allgemein', 'General'),
    [
      ['S', t('Ton an oder aus', 'Sound on or off')],
      ['Esc', t('Fenster schließen', 'Close window')],
    ],
  ],
] as const
/** Limits of the exact values. The lanes show the usual part of them. */
const fields = {
  ftp: {
    name: 'FTP',
    unit: 'W',
    limits: [30, 650, 1],
    scale: [100, 400, 5],
    marks: [150, 200, 250, 300, 350, 400],
  },
  weightKg: {
    name: t('Gewicht', 'Weight'),
    unit: 'kg',
    limits: [25, 300, 0.1],
    scale: [40, 120, 0.5],
    marks: [60, 80, 100, 120],
  },
  bikeKg: {
    name: t('Rad', 'Bike'),
    unit: 'kg',
    limits: [3, 50, 0.1],
    scale: [5, 20, 0.1],
    marks: [5, 10, 15, 20],
  },
  targetMinutes: { name: t('Zeitziel', 'Time goal'), unit: 'min', limits: [0, 720, 1] },
  targetKm: { name: t('Distanzziel', 'Distance goal'), unit: 'km', limits: [0, 500, 0.1] },
} as const
type Field = keyof typeof fields
const values = ['ftp', 'weightKg', 'bikeKg'] as const
const full = {
  ftp: 'FTP',
  weightKg: t('Körpergewicht', 'Body weight'),
  bikeKg: t('Radgewicht', 'Bike weight'),
}

function Toggle(props: { title: string; body?: string; value: boolean; change: (v: boolean) => void }) {
  const { title, body, value, change } = props
  return (
    <div className="lane-toggle">
      <Switch label={title} value={value} change={change} />
      <span>
        <b>{title}</b>
        {body}
      </span>
    </div>
  )
}

function pulseProblem(min: string, max: string) {
  const values = { min, max }
  const those = (bad: (value: string) => boolean) =>
    (['min', 'max'] as const).filter((key) => bad(values[key]))
  const missing = those((value) => !value)
  if (missing.length)
    return {
      at: missing,
      text: t(
        'Fülle beide Felder aus oder lass beide leer.',
        'Fill in both fields or leave both empty.',
      ),
    }
  const outside = those((bpm) => !Number.isInteger(+bpm) || +bpm < 1 || +bpm > 255)
  if (outside.length)
    return {
      at: outside,
      text: t(
        'Pulswerte sind ganze Zahlen von 1 bis 255.',
        'Heart rates are whole numbers from 1 to 255.',
      ),
    }
  return {
    at: ['max' as const],
    text: t(
      'Die Obergrenze muss höher sein als die Untergrenze.',
      'The upper limit must be above the lower one.',
    ),
  }
}

export function Settings({
  ride,
  close,
  stats,
}: {
  ride: Workout
  close: () => void
  stats: SceneStats | null
}) {
  const { page, canvas, painter, size } = useLanePage()
  const { u, width, height, narrow } = size
  const ground = useMemo(() => floor(size), [size])
  const bands = useMemo(() => straight(ground.tops, ground.thick, width + 80), [ground, width])
  const dark = useMemo(() => ({ from: -9e4, to: -9e4, base: ground.base }), [ground])
  useLaneShape(painter, size, bands, dark)

  const [tab, setTab] = useState<(typeof tabs)[number][0]>('ride')
  const p = ride.profile
  const active = !!ride.session
  const demo = active && ride.source === 'demo'
  // A plan may enter another section while Settings is open. Its disabled fields
  // follow the section without changing the saved personal thresholds.
  const following = !!ride.drive.programmed && !demo
  const currentGoal = ride.drive.view?.goal
  const savedTarget = following
    ? currentGoal?.kind === 'pulse'
      ? currentGoal
      : undefined
    : ride.session && !demo
      ? ride.session.session.pulseZone?.target
      : p.pulseTarget
  const [form, setForm] = useState({
    ftp: String(p.ftp),
    weightKg: String(p.weightKg),
    bikeKg: String(p.bikeKg),
    targetMinutes: String(p.targetMinutes),
    targetKm: String(p.targetKm),
    min: savedTarget?.min.toString() ?? '',
    max: savedTarget?.max.toString() ?? '',
  })
  // Whole laps are finer than the 100 m step of the field. They stay exact until the rider types.
  const [savedKm] = useState(form.targetKm)
  const keepsKm = form.targetKm === savedKm
  const pulseTarget = validPulseTarget({ min: +form.min, max: +form.max })
  const hasLimits = !!(form.min || form.max)
  const [pulseError, setPulseError] = useState<ReturnType<typeof pulseProblem> | null>(null)
  const [invalid, setInvalid] = useState(false)
  // After a failed save the first wrong field takes the focus, even if its section was closed.
  const faulty = useRef(false)
  useEffect(() => {
    if (!faulty.current) return
    faulty.current = false
    page.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
  })
  const edit = (key: keyof typeof form, value: string) => {
    setForm({ ...form, [key]: value })
    if (key === 'min' || key === 'max') setPulseError(null)
    else setInvalid(false)
  }
  const wrong = (key: Field) => {
    if (key === 'targetKm' && keepsKm) return false
    const [lo, hi, step] = fields[key].limits
    const value = +form[key]
    return (
      !form[key] ||
      !Number.isFinite(value) ||
      value < lo ||
      value > hi ||
      Math.abs(value / step - Math.round(value / step)) > 1e-6
    )
  }
  const changed =
    !active &&
    ((Object.keys(fields) as Field[]).some((key) => +form[key] !== p[key] || !form[key]) ||
      form.min !== (p.pulseTarget?.min.toString() ?? '') ||
      form.max !== (p.pulseTarget?.max.toString() ?? ''))
  /** What the switch does right now. It never claims a zone that the ride would not show. */
  function zoneHint() {
    if (demo)
      return t(
        'In der Probefahrt gibt es keine Zone 2. Sie braucht die Rolle und deinen Puls.',
        'The demo ride has no zone 2. It needs your trainer and your heart rate.',
      )
    if (following)
      return currentGoal?.kind === 'pulse'
        ? t(
            'Das Pulsziel änderst du in der Fahrt unter „Training“. Der Schalter betrifft nur die Anzeige.',
            'Change the heart rate goal during the ride under “Training”. This switch only affects the display.',
          )
        : t(
            'Dieser Abschnitt läuft ohne Pulsziel. Unter „Training“ kannst du das Ziel wechseln.',
            'This section has no heart rate goal. You can switch the goal under “Training”.',
          )
    if (active && !savedTarget)
      return t(
        'Diese Fahrt läuft ohne Pulsgrenzen. Du kannst sie nach der Fahrt eintragen.',
        'This ride has no heart rate limits. You can enter them after the ride.',
      )
    if (!hasLimits)
      return t(
        'Trag deine eigenen Grenzen ein. Ohne sie bleibt Zone 2 beim Fahren aus.',
        'Enter your own limits. Without them, zone 2 stays off while you ride.',
      )
    if (!pulseTarget)
      return t(
        'Zone 2 braucht eine Untergrenze und eine höhere Obergrenze.',
        'Zone 2 needs a lower limit and a higher upper limit.',
      )
    if (pulseTarget.min !== savedTarget?.min || pulseTarget.max !== savedTarget.max)
      return t('Die Grenzen gelten, sobald du sie speicherst.', 'The limits apply once you save them.')
    if (!p.zoneGuide)
      return t(
        'Beim Fahren ausgeblendet. Deine Zeit in Zone 2 zählt trotzdem.',
        'Hidden while you ride. Your time in zone 2 still counts.',
      )
    return ride.pulse === undefined
      ? t(
          'Erscheint beim Fahren, sobald dein Puls ankommt.',
          'Appears while you ride, as soon as your heart rate arrives.',
        )
      : t('Erscheint beim Fahren neben deinem Puls.', 'Appears next to your heart rate while you ride.')
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (changed) {
      if (hasLimits && !pulseTarget) {
        setPulseError(pulseProblem(form.min, form.max))
        setTab('ride')
        faulty.current = true
        return
      }
      if ((Object.keys(fields) as Field[]).some(wrong)) {
        setInvalid(true)
        setTab('ride')
        faulty.current = true
        return
      }
      ride.updateProfile({
        ftp: +form.ftp,
        weightKg: +form.weightKg,
        bikeKg: +form.bikeKg,
        targetMinutes: +form.targetMinutes,
        targetKm: +form.targetKm,
        calibrated: p.calibrated || +form.ftp !== p.ftp,
        pulseTarget,
      })
    }
    close()
  }
  const number = (key: keyof typeof form, label: string, limits: readonly [number, number, number]) => (
    <input
      type="number"
      inputMode={limits[2] < 1 ? 'decimal' : 'numeric'}
      min={limits[0]}
      max={limits[1]}
      step={limits[2]}
      aria-label={label}
      disabled={active}
      value={
        following && (key === 'min' || key === 'max')
          ? (savedTarget?.[key]?.toString() ?? '')
          : key === 'targetKm' && keepsKm
            ? String(fieldKm(+savedKm))
            : form[key]
      }
      aria-invalid={
        (key === 'min' || key === 'max' ? pulseError?.at.includes(key) : invalid && wrong(key)) ||
        undefined
      }
      aria-describedby={pulseError && (key === 'min' || key === 'max') ? 'pulse-error' : undefined}
      onFocus={(e) => e.target.select()}
      onChange={(e) => edit(key, e.target.value)}
    />
  )
  const row = { floor: ground, size }
  const percent = (field: 'bikeVolume' | 'ambientVolume') => Math.round(p[field] * 100)
  const volume = (lane: number, field: 'bikeVolume' | 'ambientVolume', label: string, title: string) => (
    <LaneScale
      {...row}
      lane={lane}
      label={label}
      text={title}
      value={percent(field)}
      min={0}
      max={100}
      marks={[0, 25, 50, 75, 100]}
      unit="%"
      change={(value) => ride.updateProfile({ [field]: value / 100 })}
    >
      {percent(field)} %
    </LaneScale>
  )

  // A reload would interrupt a ride. The choice then waits for the next start.
  const [wanted, setWanted] = useState(storedLanguage)
  const speak = (next: Language) => {
    if (!chooseLanguage(next)) return
    setWanted(next)
    if (!active && next !== language) location.reload()
  }

  let copy: ReactNode
  if (tab === 'ride')
    copy = (
      <>
        <p className="lane-note">
          {active
            ? t(
                'Trainingswerte kannst du nach der Fahrt ändern.',
                'You can change training values after the ride.',
              )
            : p.calibrated
              ? t(
                  'FTP ist deine Schwellenleistung. Zieh auf den Linien oder tippe genaue Werte ein.',
                  'FTP is your threshold power. Drag along the lanes or type exact values.',
                )
              : t(
                  'Die FTP (Schwellenleistung) ist noch ein Beispielwert. Zieh auf den Linien oder tippe genaue Werte ein.',
                  'The FTP (threshold power) is still an example. Drag along the lanes or type exact values.',
                )}
        </p>
        <div className="lane-fields">
          {(['targetMinutes', 'targetKm'] as const).map((key) => (
            <label key={key}>
              {fields[key].name} {number(key, fields[key].name, fields[key].limits)} {fields[key].unit}
            </label>
          ))}
          <span>{t('0 heißt ohne Ziel', '0 means no goal')}</span>
        </div>
        <div
          className="lane-zone"
          role="group"
          aria-label={
            following
              ? t('Pulsziel, Herzfrequenz', 'Heart rate goal')
              : t('Zone 2, Herzfrequenz', 'Zone 2, heart rate')
          }
        >
          <div className="lane-fields">
            <span className="lane-guide">
              <Switch
                label={
                  following
                    ? t('Pulsziel anzeigen', 'Show heart rate goal')
                    : t('Zone 2 anzeigen', 'Show zone 2')
                }
                value={p.zoneGuide}
                change={(zoneGuide) => ride.updateProfile({ zoneGuide })}
              />
              <b>
                {following
                  ? t('Pulsziel anzeigen', 'Show heart rate goal')
                  : t('Zone 2 anzeigen', 'Show zone 2')}
              </b>
            </span>
            <span>
              {t('Puls von', 'Heart rate from')}{' '}
              {number('min', t('Untergrenze', 'Lower limit'), [1, 255, 1])} {t('bis', 'to')}{' '}
              {number('max', t('Obergrenze', 'Upper limit'), [1, 255, 1])} bpm
            </span>
            {!active && hasLimits && (
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  setForm({ ...form, min: '', max: '' })
                  setPulseError(null)
                }}
              >
                {t('Leeren', 'Clear')}
              </button>
            )}
          </div>
          {pulseError ? (
            <p className="error" id="pulse-error" role="alert">
              {pulseError.text}
            </p>
          ) : (
            <p>{zoneHint()}</p>
          )}
        </div>
        {invalid && (
          <p className="error" role="alert">
            {t('Prüfe deine Eingaben und die Einheiten.', 'Check your entries and their units.')}
          </p>
        )}
      </>
    )
  else if (tab === 'visual')
    copy = (
      <>
        <Toggle
          title={t('Ziellinie und Publikum', 'Finish line and crowd')}
          value={p.showFinish}
          change={(showFinish) => ride.updateProfile({ showFinish })}
        />
        <Toggle
          title={t('Kameraschwenks', 'Camera moves')}
          value={p.scenicCamera}
          change={(scenicCamera) => ride.updateProfile({ scenicCamera })}
        />
        <Toggle
          title={t('Anstiege vergrößern', 'Enlarge climbs')}
          body={t(
            'Das Profil zeigt an Steigungen den Rest bis zur Kuppe.',
            'On climbs, the profile shows what is left to the top.',
          )}
          value={p.climbProfile}
          change={(climbProfile) => ride.updateProfile({ climbProfile })}
        />
        <Toggle
          title={t('Reduzierte Anzeige', 'Reduced display')}
          body={t(
            'Minikarte und Streckenprofil beim Fahren ausblenden.',
            'Hide the small map and the route profile while riding.',
          )}
          value={p.display === 'minimal'}
          change={(v) => ride.updateProfile({ display: v ? 'minimal' : 'full' })}
        />
        {p.autoLight && (
          <p>
            {t(
              `Licht nach Uhrzeit: ab ${lightHours.day} Uhr Tag, ab ${lightHours.sunset} Uhr Abend, ab ${lightHours.dusk} Uhr Blaue Stunde. Während der Fahrt bleibt das Licht vom Start.`,
              `Light by time of day: day from ${lightHours.day}:00, evening from ${lightHours.sunset}:00, blue hour from ${lightHours.dusk}:00. A ride keeps the light it started with.`,
            )}
          </p>
        )}
        {stats?.world && stats.world.fps > 0 && (
          <p className="render-info">
            {stats.world.resolution} px · {stats.world.fps} {t('Bilder/s', 'fps')}
            {ride.running ? '' : t(' im Stand', ' at rest')} · WebGL 2
          </p>
        )}
        {stats?.ride && (!ride.session || stats.ride.id === ride.session.session.id) && (
          <RidePerformance report={stats.ride} active={active} />
        )}
      </>
    )
  else if (tab === 'sound')
    copy = (
      <>
        <p className="lane-note">
          {t(
            'Reifen, Freilauf und Wind verändern sich mit deinem Tempo. Um dich herum hörst du Stimmen am Ufer und Vögel auf dem Deich. Mit S schaltest du den Ton beim Fahren um.',
            'Tyres, freewheel and wind change with your speed. Around you there are voices by the river and birds on the dyke. Press S to switch the sound while riding.',
          )}
        </p>
        <Toggle
          title={t('Klick alle 5 km', 'Click every 5 km')}
          body={t(
            'Kurz und leise. Bleibt still, wenn die Fahrgeräusche aus sind.',
            'Short and quiet. Stays silent when ride sounds are off.',
          )}
          value={p.markCue}
          change={(markCue) => ride.updateProfile({ markCue })}
        />
      </>
    )
  else
    copy = (
      <>
        <div className="lane-fields" role="group" aria-label="Sprache, Language">
          {(
            [
              ['de', 'Deutsch'],
              ['en', 'English'],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              className="quiet"
              lang={id}
              aria-pressed={wanted === id}
              onClick={() => speak(id)}
            >
              {name}
            </button>
          ))}
          {wanted !== language && (
            <span role="status">
              {t('Gilt nach dem nächsten Neuladen der Seite.', 'Applies after the page is reloaded.')}
            </span>
          )}
        </div>
        <p className="lane-note">
          {t(
            'Beim Fahren erreichst du alles auch über die Tastatur.',
            'Everything is on the keyboard too while you ride.',
          )}
        </p>
        <p>
          {t(
            'Fahrten und Profil bleiben in diesem Browser auf diesem Gerät. Löschst du die Websitedaten, sind sie weg. Abgeschlossene Fahrten kannst du im Dashboard sichern, Profil und offene Fahrten nicht.',
            'Rides and profile stay in this browser on this device. If you delete the website data, they are gone. You can back up finished rides in the dashboard, but not your profile or open rides.',
          )}
        </p>
        <details>
          <summary>{t('Daten und Lizenzen', 'Data and licences')}</summary>
          <p>
            {t('Kartendaten', 'Map data')} ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              OpenStreetMap contributors
            </a>{' '}
            {t(
              '(ODbL). Paderborn basiert auf dem Geofabrik-Auszug für den Regierungsbezirk Detmold und den Höhenmodellen DGM1 und DOM1, den 3D-Gebäuden LoD2 und Luftbildern von Geobasis NRW. Gelände und Gebäude von Geobasis NRW und der Landeshauptstadt Düsseldorf (DL-DE Zero 2.0). Berliner Gelände, Sommerluftbilder und Gebäudemodelle von',
              '(ODbL). Paderborn uses the Geofabrik extract for the Detmold region and the DGM1 and DOM1 height models, LoD2 buildings and aerial images from Geobasis NRW. Terrain and buildings by Geobasis NRW and the City of Düsseldorf (DL-DE Zero 2.0). Terrain, summer aerial images and building models of Berlin by',
            )}{' '}
            <a href="https://gdi.berlin.de/" target="_blank" rel="noreferrer">
              Geoportal Berlin
            </a>{' '}
            {t(
              '(DGM1, DOP20, LoD2 und öffentliche Beleuchtung, DL-DE Zero 2.0). HDR und Oberflächen von',
              '(DGM1, DOP20, LoD2 and public lighting, DL-DE Zero 2.0). HDR and surfaces by',
            )}{' '}
            <a href="https://polyhaven.com/" target="_blank" rel="noreferrer">
              Poly Haven
            </a>{' '}
            {t(
              '(CC0). Für die virtuelle Fahrt bearbeitet. Lizenztexte und die aus OpenStreetMap abgeleiteten Daten liegen der Mac-App bei. Du findest sie über das Fahrrad in der Menüleiste. Der Quellcode von Strom steht unter der AGPL auf github.com/jwckr/strom.',
              '(CC0). Edited for the virtual ride. Licence texts and the data derived from OpenStreetMap ship with the Mac app. Find them through the bicycle in the menu bar. The source code of Strom is available under the AGPL at github.com/jwckr/strom.',
            )}
          </p>
        </details>
      </>
    )

  return (
    <dialog
      ref={page}
      className="data-page lane-page preferences"
      aria-label={t('Einstellungen', 'Settings')}
      data-narrow={narrow || undefined}
      style={{ '--u': u + 'px' } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <div className="lane-veil" aria-hidden="true" />
      <canvas ref={canvas} className="data-lanes" aria-hidden="true" />
      <RideBar ride={ride} close={close} title={t('Einstellungen', 'Settings')} />
      <form className="lane-form" onSubmit={save} noValidate>
        <div
          className="lane-copy steady"
          style={{ top: (narrow ? 96 : 200) * u, bottom: height - ground.top + 40 * u }}
        >
          <LaneTitle label={t('Bereich', 'Section')} options={tabs} value={tab} pick={setTab} />
          <div className="lane-body" key={tab}>
            {copy}
          </div>
          <div className="lane-actions">
            <button type="submit" className="lane-button">
              {changed ? t('Speichern', 'Save') : t('Fertig', 'Done')}
            </button>
          </div>
        </div>
        <div className="lane-rows" key={tab}>
          {tab === 'ride' &&
            values.map((key, lane) => {
              const { name, unit, limits, scale, marks } = fields[key]
              return (
                <LaneScale
                  {...row}
                  key={key}
                  lane={lane}
                  label={name}
                  text={t(full[key] + ' einstellen', 'Set ' + full[key])}
                  value={+form[key]}
                  min={scale[0]}
                  max={scale[1]}
                  step={scale[2]}
                  marks={marks}
                  unit={unit}
                  disabled={active}
                  change={(value) => edit(key, String(value))}
                >
                  {number(key, full[key], limits)} {unit}
                </LaneScale>
              )
            })}
          {tab === 'visual' && (
            <>
              <LaneChoice
                {...row}
                lane={0}
                label={t('Licht', 'Light')}
                options={lights}
                value={lightChoice(p)}
                pick={(light) => ride.updateProfile(chooseLight(light))}
              />
              <LaneChoice
                {...row}
                lane={1}
                label={t('Kamera', 'Camera')}
                options={cameras.map(([id, text]) => ({ id, text }))}
                value={p.camera}
                pick={(camera) => ride.updateProfile({ camera })}
              />
              <LaneChoice
                {...row}
                lane={2}
                label={t('Bild', 'Image')}
                group={t('Bildqualität', 'Image quality')}
                options={qualities}
                value={p.quality}
                pick={(quality) => ride.updateProfile({ quality })}
              />
            </>
          )}
          {tab === 'keys' &&
            shortcuts.map(([name, keys], lane) => (
              <LaneList {...row} key={name} lane={lane} label={name}>
                {keys.map(([key, title]) => (
                  <li key={key}>
                    <kbd>{key}</kbd> {title}
                  </li>
                ))}
              </LaneList>
            ))}
          {tab === 'sound' && (
            <>
              <LaneSwitch
                {...row}
                lane={0}
                label={t('Fahrgeräusche', 'Ride sounds')}
                value={p.sound}
                change={(sound) => ride.updateProfile({ sound })}
              />
              {volume(
                1,
                'bikeVolume',
                t('Rad, Wind', 'Bike, wind'),
                t('Rad und Fahrtwind', 'Bike and wind'),
              )}
              {volume(2, 'ambientVolume', t('Umgebung', 'Surroundings'), t('Umgebung', 'Surroundings'))}
            </>
          )}
        </div>
      </form>
    </dialog>
  )
}
