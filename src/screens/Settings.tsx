import { useEffect, useState } from 'react'
import { Field, Segmented } from '../components/ui'
import { saveSettings, useSettings } from '../lib/store'
import { sendLoginEmail, signOut, syncNow, useSyncState, verifyCode } from '../lib/sync'
import type { ThemeMode } from '../lib/types'

// Android Chrome fires this when the app can be installed.
type InstallEvent = Event & { prompt: () => Promise<void> }
let deferredInstall: InstallEvent | null = null
const installListeners = new Set<() => void>()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferredInstall = e as InstallEvent
  installListeners.forEach((l) => l())
})

function hourLabel(h: number) {
  return new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' })
}

export function Settings() {
  const s = useSettings()
  const [newArea, setNewArea] = useState('')
  const [canInstall, setCanInstall] = useState(!!deferredInstall)
  useEffect(() => {
    const l = () => setCanInstall(!!deferredInstall)
    installListeners.add(l)
    return () => void installListeners.delete(l)
  }, [])
  const standalone = window.matchMedia('(display-mode: standalone)').matches

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Settings</h1>
      </header>

      <section className="card">
        <h2 className="card-title">Sync</h2>
        <Account />
      </section>

      {!standalone && (
        <section className="card">
          <h2 className="card-title">Install</h2>
          {canInstall ? (
            <button
              className="btn btn-primary"
              onClick={async () => {
                await deferredInstall?.prompt()
                deferredInstall = null
                setCanInstall(false)
              }}
            >
              Add to home screen
            </button>
          ) : (
            <p className="muted">
              In Chrome on Android: open the ⋮ menu and tap <b>Add to Home screen</b> (or <b>Install app</b>).
            </p>
          )}
        </section>
      )}

      <section className="card">
        <h2 className="card-title">Appearance</h2>
        <Field label="Theme">
          <Segmented<ThemeMode>
            ariaLabel="Theme"
            value={s.theme}
            onChange={(v) => saveSettings({ theme: v })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </Field>
        {s.theme === 'system' && (
          <label className="toggle-row">
            <span>
              Dark in the evening
              <span className="field-hint">from {hourLabel(s.eveningDarkHour)}</span>
            </span>
            <input type="checkbox" className="switch" checked={s.eveningDark} onChange={(e) => saveSettings({ eveningDark: e.target.checked })} />
          </label>
        )}
        {s.theme === 'system' && s.eveningDark && (
          <Field label="Evening starts at">
            <select className="input" value={s.eveningDarkHour} onChange={(e) => saveSettings({ eveningDarkHour: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Feel</h2>
        <label className="toggle-row first">
          <span>
            Sounds when you finish things
            <span className="field-hint">vibration is always on</span>
          </span>
          <input type="checkbox" className="switch" checked={s.sound} onChange={(e) => saveSettings({ sound: e.target.checked })} />
        </label>
      </section>

      <section className="card">
        <h2 className="card-title">Your day</h2>
        <Field label="A new day starts at" hint="late nights count as the day before">
          <select className="input" value={s.dayStartHour} onChange={(e) => saveSettings({ dayStartHour: Number(e.target.value) })}>
            {Array.from({ length: 9 }, (_, h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Life areas">
          <div className="chips wrap">
            {s.areas.map((a) => (
              <span key={a} className="chip chip-removable">
                {a}
                <button aria-label={`Remove ${a}`} onClick={() => saveSettings({ areas: s.areas.filter((x) => x !== a) })}>
                  ×
                </button>
              </span>
            ))}
          </div>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault()
              const v = newArea.trim().toLowerCase()
              if (v && !s.areas.includes(v)) saveSettings({ areas: [...s.areas, v] })
              setNewArea('')
            }}
          >
            <input className="input" placeholder="Add an area…" value={newArea} onChange={(e) => setNewArea(e.target.value)} />
            <button className="btn btn-soft" disabled={!newArea.trim()}>
              Add
            </button>
          </form>
        </Field>
      </section>

      <p className="muted center small pad">Bovine’s Day · Phase 1</p>
    </div>
  )
}

function Account() {
  const { status, error, email } = useSyncState()
  const [addr, setAddr] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  if (status === 'off') {
    return (
      <p className="muted">
        Sync isn’t connected yet. Everything is saved on this device, and works offline. Once Supabase is set up, you can sign in here to
        sync your phone and computer.
      </p>
    )
  }

  if (status !== 'signedOut') {
    const label = { idle: 'Synced', syncing: 'Syncing…', offline: 'Offline: changes will sync later', error: 'Sync problem' }[status]
    return (
      <div className="stack">
        <p>
          Signed in as <b>{email}</b>
        </p>
        <p className={status === 'error' ? 'danger-text' : 'muted'}>
          {label}
          {status === 'error' && error ? `: ${error}` : ''}
        </p>
        <div className="row">
          <button className="btn btn-soft" onClick={() => void syncNow()}>
            Sync now
          </button>
          <button className="btn btn-ghost" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
    )
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!sent) {
    return (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void run(async () => {
            await sendLoginEmail(addr.trim())
            setSent(true)
          })
        }}
      >
        <p className="muted">Sign in to sync between your phone and computer. We’ll email you a link (no password).</p>
        <input className="input" type="email" required placeholder="you@example.com" value={addr} onChange={(e) => setAddr(e.target.value)} autoComplete="email" />
        <button className="btn btn-primary" disabled={busy || !addr.includes('@')}>
          {busy ? 'Sending…' : 'Email me a sign-in link'}
        </button>
        {msg && <p className="danger-text">{msg}</p>}
      </form>
    )
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        void run(() => verifyCode(addr.trim(), code.trim()))
      }}
    >
      <p>
        Check <b>{addr}</b>. Tap the link in the email <i>on this device</i>, or type the code from the email here:
      </p>
      <input className="input input-code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} />
      <div className="row">
        <button className="btn btn-primary" disabled={busy || code.trim().length < 6}>
          Sign in
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setSent(false)}>
          Use a different email
        </button>
      </div>
      {msg && <p className="danger-text">{msg}</p>}
    </form>
  )
}
