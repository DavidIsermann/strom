import { t } from '../i18n'
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CopySimpleIcon } from '@phosphor-icons/react/dist/csr/CopySimple'
import { suggestAlias } from '../ausfahrt'
import { MAX_TEXT } from '../ausfahrt/peer'
import type { RoomState } from '../ausfahrt/room'
import { callSign, printDraft } from '../rider/club'
import type { Workout } from '../training/session'
import { circuits } from '../world/course'
import { ArrowRight, Check } from './icons'
import { km } from './format'
import { straight } from './LaneControls'
import { useLanePage, useLaneShape } from './lanePage'
import { RideBar } from './RideBar'
import { useRoom, useRoomState, useCompanion, statusText, separation } from './RideRoom'

function pairingError(reason: NonNullable<RoomState['problem']>, reply: boolean) {
  switch (reason) {
    case 'tab-code':
      return t(
        'Der Code hat sechs Zeichen, ohne 0, 1, I und O.',
        'The code has six characters, without 0, 1, I and O.',
      )
    case 'tab-unsupported':
      return t('Dieser Browser verbindet keine Fenster.', 'This browser cannot connect windows.')
    case 'unsupported':
      return t(
        'Direktverbindung in diesem Browser nicht verfügbar.',
        'Direct connection not available in this browser.',
      )
    case 'unreadable':
      return reply
        ? t('Die Antwort ist unvollständig.', 'The answer is incomplete.')
        : t('Die Einladung ist unvollständig.', 'The invitation is incomplete.')
    case 'wrong-kind':
      return reply
        ? t('Füge die Antwort ein, nicht die Einladung.', 'Paste the answer, not the invitation.')
        : t(
            'Du brauchst die Einladung des anderen Geräts.',
            'You need the invitation from the other device.',
          )
    case 'other-invitation':
      return t(
        'Diese Antwort gehört zu einer anderen Einladung.',
        'This answer belongs to another invitation.',
      )
    case 'already-used':
      return t('Diese Einladung ist schon vergeben.', 'This invitation has already been used.')
    case 'no-address':
      return t('Kein lokales Netz gefunden.', 'No local network found.')
    case 'closed':
      return t('Die Verbindung ist abgelaufen.', 'The connection has expired.')
    case 'failed':
      return t('Verbindung fehlgeschlagen. Versuche es erneut.', 'Connection failed. Try again.')
  }
}

function Share({ label, value, code = false }: { label: string; value: string; code?: boolean }) {
  const [copied, mark] = useState(false)
  const [manual, select] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      mark(true)
      select(false)
    } catch {
      field.current?.focus()
      field.current?.select()
      select(true)
    }
  }
  return (
    <div className="join-share">
      <strong>{label}</strong>
      <div>
        <input
          ref={field}
          readOnly
          aria-label={label}
          value={value}
          onFocus={(e) => e.target.select()}
          autoComplete="off"
          data-code={code || undefined}
        />
        <button type="button" onClick={() => void copy()}>
          {copied ? <Check weight="bold" /> : <CopySimpleIcon />}
          {copied ? t('Kopiert', 'Copied') : manual ? t('Markiert', 'Selected') : t('Kopieren', 'Copy')}
        </button>
      </div>
      {manual && (
        <small role="status">
          {t(
            'Markierten Text mit ⌘C oder Strg+C kopieren.',
            'Copy the selected text with ⌘C or Ctrl+C.',
          )}
        </small>
      )}
    </div>
  )
}

function Primary({
  children,
  disabled = false,
  action,
}: {
  children: ReactNode
  disabled?: boolean
  action?: () => void
}) {
  return (
    <button
      type={action ? 'button' : 'submit'}
      className="lane-button"
      disabled={disabled}
      onClick={action}
    >
      <span>{children}</span>
    </button>
  )
}

function Ready({ ride, close }: { ride: Workout; close: () => void }) {
  const room = useRoom()
  const state = useRoomState()
  const { joint } = state
  const partner = joint.companion!
  const point = room.joint.meetingPoint()
  const marker = useCompanion()
  const course = partner.route && circuits[partner.route]
  const canJoin = !ride.session && !!point && (!marker || Math.abs(marker.gapM) > 2)
  function meet() {
    // This is a one-time adoption of a starting point, never a remote command.
    const live = room.joint.meetingPoint()
    if (ride.session || !live) return
    if (ride.course.id !== live.route) ride.updateProfile({ route: live.route })
    ride.previewAt(live.at)
  }
  return (
    <>
      <h1 className="join-name">{partner.alias}</h1>
      <div className="join-position" role="status">
        <b>{statusText(state)}</b>
        {marker && !marker.stale && <span>{separation(marker)}</span>}
      </div>
      {course && (
        <div className="join-at">
          {course.title}
          {point && ' · km ' + km(point.at)}
        </div>
      )}
      {joint.companion?.course === 'other-route' && ride.session && (
        <p>
          {t(
            'Wählt vor dem nächsten Start dieselbe Strecke.',
            'Choose the same route before the next start.',
          )}
        </p>
      )}
      <div className="join-actions">
        {canJoin && (
          <Primary action={meet}>{t('Startpunkt übernehmen', 'Use this start point')}</Primary>
        )}
        <button type="button" className={canJoin ? 'join-secondary' : 'lane-button'} onClick={close}>
          <span>
            {ride.session ? t('Zur Fahrt', 'To the ride') : t('Zurück zum Start', 'Back to the start')}
          </span>
        </button>
        <button type="button" className="join-leave" onClick={room.leave}>
          {t('Verlassen', 'Leave')}
        </button>
      </div>
    </>
  )
}

/** Pair locally, with no central room directory and no account. */
export function Together({ ride, close }: { ride: Workout; close: () => void }) {
  const { page, canvas, painter, size } = useLanePage()
  const { u, width, height, narrow } = size
  const bands = useMemo(
    () =>
      straight(
        [30, 20, 10].map((n) => height - n * u),
        6 * u,
        width + 80,
      ),
    [height, u, width],
  )
  useLaneShape(painter, size, bands, null, 420)
  const room = useRoom()
  const state = useRoomState()
  const { step, joint, text, problem } = state
  const [alias, rename] = useState(suggestAlias)
  const [tabs, local] = useState(state.mode === 'local')
  const [joining, join] = useState(false)
  const [input, type] = useState('')
  const ready = step === 'connected'
  const setup = step === 'idle'
  const reply = step === 'invitation'
  const guest = step === 'local' && joint.role === 'guest'
  const identity = { alias: callSign(alias), rider: ride.profile.rider }
  const submit = () => {
    if (!input.trim()) return
    if (reply) void room.accept(input.trim())
    else if (setup && joining && identity.alias) {
      if (tabs) room.local(identity, input.trim())
      else void room.join(identity, input.trim())
    }
    type('')
  }
  function reset() {
    type('')
    join(false)
    room.leave()
  }
  function done() {
    if (step === 'ended') room.leave()
    close()
  }
  const inputLabel = reply
    ? t('Antwort einfügen', 'Paste answer')
    : tabs
      ? t('Fenstercode eingeben', 'Enter window code')
      : t('Einladung einfügen', 'Paste invitation')
  return (
    <dialog
      ref={page}
      className="data-page lane-page together-page"
      aria-label={t('Gemeinsam fahren', 'Ride together')}
      data-narrow={narrow || undefined}
      style={{ '--u': u + 'px' } as CSSProperties}
      onCancel={(event) => {
        event.preventDefault()
        done()
      }}
    >
      <div className="lane-veil" aria-hidden="true" />
      <canvas className="data-lanes" aria-hidden="true" ref={canvas} />
      <RideBar ride={ride} close={done} title={t('Gemeinsam fahren', 'Ride together')} />
      <div className="join-body">
        <form
          className="join-form"
          data-step={step}
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
          autoComplete="off"
        >
          {ready ? (
            <Ready ride={ride} close={done} />
          ) : step === 'ended' ? (
            <>
              <h1>{t('Zu zweit', 'Together')}</h1>
              <strong role="status">{statusText(state)}</strong>
              {joint.status === 'disconnected' && (
                <p>
                  {t(
                    'Prüft, ob beide Geräte im selben Netz sind.',
                    'Check that both devices are on the same network.',
                  )}
                </p>
              )}
              <div className="join-actions">
                <Primary action={reset}>{t('Neue Verbindung', 'New connection')}</Primary>
              </div>
            </>
          ) : (
            <>
              <h1>
                {setup
                  ? t('Zu zweit', 'Together')
                  : step === 'answer'
                    ? t('Antwort teilen', 'Share answer')
                    : guest
                      ? t('Beitreten', 'Join')
                      : reply
                        ? t('Einladen', 'Invite')
                        : step === 'local'
                          ? t('Fenstercode', 'Window code')
                          : t('Verbinden', 'Connect')}
              </h1>
              {setup && (
                <>
                  <div
                    className="join-mode"
                    role="group"
                    aria-label={t('Verbindungsart', 'Kind of connection')}
                  >
                    {[t('Zwei Geräte', 'Two devices'), t('Zwei Fenster', 'Two windows')].map(
                      (name, i) => (
                        <button
                          type="button"
                          key={name}
                          aria-pressed={i === Number(tabs)}
                          onClick={() => {
                            if (tabs !== !!i) {
                              reset()
                              local(!!i)
                            }
                          }}
                        >
                          {name}
                        </button>
                      ),
                    )}
                  </div>
                  <p>
                    {tabs
                      ? t('Gleicher Browser, gleiches Profil.', 'Same browser, same profile.')
                      : t('Im selben WLAN oder Heimnetz.', 'On the same Wi-Fi or home network.')}
                  </p>
                  <label className="join-field">
                    {t('Rufname', 'Nickname')}
                    <input
                      maxLength={12}
                      value={alias}
                      spellCheck={false}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => rename(printDraft(e.target.value))}
                    />
                  </label>
                </>
              )}
              {text && !guest && (
                <Share
                  key={text}
                  value={text}
                  label={
                    step === 'local'
                      ? t('Fenstercode', 'Window code')
                      : step === 'answer'
                        ? t('Deine Antwort', 'Your answer')
                        : t('Deine Einladung', 'Your invitation')
                  }
                  code={step === 'local'}
                />
              )}
              {reply && (
                <p>
                  {t(
                    'Schick die Einladung privat an die zweite Person.',
                    'Send the invitation privately to the other person.',
                  )}
                </p>
              )}
              {step === 'answer' && (
                <p>
                  {t(
                    'Schick die Antwort innerhalb von 10 Minuten zurück.',
                    'Send the answer back within 10 minutes.',
                  )}
                </p>
              )}
              {step === 'local' && !guest && (
                <p>
                  {t(
                    'Im zweiten Fenster „Beitreten“ wählen und den Code eingeben.',
                    'Choose “Join” in the second window and enter the code.',
                  )}
                </p>
              )}
              {(reply || (setup && joining)) && (
                <label className="join-field">
                  {inputLabel}
                  <input
                    aria-label={inputLabel}
                    autoCapitalize="none"
                    spellCheck={false}
                    value={input}
                    onChange={(e) => type(e.target.value)}
                    placeholder={tabs ? 'ABCDEF' : t('Hier einfügen', 'Paste here')}
                    maxLength={tabs ? 12 : MAX_TEXT + 1}
                  />
                </label>
              )}
              {!setup && !reply && step !== 'answer' && (step !== 'local' || guest) && (
                <p role="status">{statusText(state)}</p>
              )}
              {problem && (
                <p className="join-error" role="alert">
                  {pairingError(problem, reply)}
                </p>
              )}
              <div className="join-actions">
                {setup && !joining ? (
                  <>
                    <Primary
                      disabled={!identity.alias}
                      action={() => (tabs ? room.local(identity) : void room.invite(identity))}
                    >
                      {t('Einladen', 'Invite')}
                    </Primary>
                    <button type="button" onClick={() => join(true)}>
                      {t('Beitreten', 'Join')} <ArrowRight />
                    </button>
                  </>
                ) : (
                  <>
                    {(reply || (setup && joining)) && (
                      <Primary disabled={!input.trim() || (!reply && !identity.alias)}>
                        {reply || tabs
                          ? t('Verbinden', 'Connect')
                          : t('Antwort erstellen', 'Create answer')}
                      </Primary>
                    )}
                    <button type="button" onClick={reset}>
                      {setup ? t('Zurück', 'Back') : t('Abbrechen', 'Cancel')}
                    </button>
                  </>
                )}
              </div>
              {setup && (
                <details className="join-disclosure">
                  <summary>
                    {t(
                      'Ihr teilt Rufname, Outfit und Position.',
                      'You share nickname, outfit and position.',
                    )}
                  </summary>
                  <p>
                    {t(
                      'Ihr seht Strecke und Tempo. Daraus lässt sich die Leistung grob abschätzen. Name und Nummer auf dem Trikot, Puls, Watt und Fahrtenbuch bleiben hier.',
                      'You see each other’s route and speed. Power can be roughly estimated from that. The name and number on your jersey, heart rate, watts and ride log stay here.',
                    )}{' '}
                    {tabs
                      ? t(
                          'Beide Fenster nutzen dasselbe lokale Fahrtenbuch.',
                          'Both windows use the same local ride log.',
                        )
                      : t(
                          'Einladung und Antwort enthalten lokale Netzwerkadressen. Nur direkt miteinander teilen.',
                          'Invitation and answer contain local network addresses. Only share them directly with each other.',
                        )}
                  </p>
                </details>
              )}
            </>
          )}
        </form>
      </div>
    </dialog>
  )
}
