import { useEffect, useState, useSyncExternalStore } from 'react'
import { connectGoogle, disconnectGoogle, fetchGoogle, finishConnect, isLive, useGoogleLink } from '../lib/google'
import type { RawTask } from '../lib/googlemap'
import { deleteTask, getSettings, importGoogleTasks, useSettings } from '../lib/store'
import { syncNow } from '../lib/sync'
import { Sheet, useUI } from './ui'

const STALE = 10 * 60_000

// One refresh and one review sheet for the whole app, however many places ask for them.
let reviewing: RawTask[] | null = null
const listeners = new Set<() => void>()
function setReview(tasks: RawTask[] | null) {
  reviewing = tasks
  listeners.forEach((l) => l())
}
const useReview = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => reviewing,
  )

type Toast = ReturnType<typeof useUI>['toast']
let running: Promise<{ added: number; review: RawTask[] }> | null = null
/** Fetches, then adds new Google tasks. Until you've picked which old ones to bring over, hands them back instead. */
function refresh(toast: Toast) {
  running ??= (async () => {
    // Hear from your other devices first, so nothing they already added or finished comes back.
    await syncNow()
    const fresh = await fetchGoogle()
    if (!fresh.length) return { added: 0, review: [] }
    if (!(await getSettings()).googleReviewed) return { added: 0, review: fresh }
    const ids = await importGoogleTasks(fresh, [])
    if (ids.length)
      toast(
        ids.length === 1 ? `From Google Tasks: ${fresh[0].title}` : `${ids.length} new to-dos from Google Tasks`,
        () => void Promise.all(ids.map(deleteTask)),
      )
    return { added: ids.length, review: [] }
  })().finally(() => (running = null))
  return running
}
/** The same, but asked for by a tap: may open Google's window and the review sheet. */
async function refreshNow(toast: Toast, renew: boolean) {
  if (renew) await connectGoogle()
  const r = await refresh(toast)
  if (r.review.length) setReview(r.review)
  return r.added + r.review.length
}

let lastMessage = '' // why the last try didn't work, for Settings

/** Keeps Google up to date while its permission lasts, whenever the app is opened or looked at again. */
export function GoogleAuto() {
  const link = useGoogleLink()
  const { toast } = useUI()
  const review = useReview()
  const live = isLive(link)
  // Just back from Google's page?
  useEffect(() => {
    void finishConnect()
      .then(async (r) => {
        if (!r) return
        lastMessage = r.ok ? '' : r.message
        if (r.message) toast(r.message)
        if (r.ok) await refreshNow(toast, false)
      })
      .catch((e) => toast(e instanceof Error ? e.message : 'Couldn’t reach Google'))
  }, [toast])
  const fetchedAt = link?.fetchedAt ?? 0
  useEffect(() => {
    if (!live) return
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - fetchedAt > STALE) void refresh(toast).catch(() => {})
    }
    check()
    document.addEventListener('visibilitychange', check)
    const iv = setInterval(check, 60_000)
    return () => {
      document.removeEventListener('visibilitychange', check)
      clearInterval(iv)
    }
  }, [live, fetchedAt, toast])
  return review && <ReviewSheet tasks={review} onClose={() => setReview(null)} />
}

function ago(at: number, now: number) {
  const m = Math.round((now - at) / 60_000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`
}

/** "Update from Google": shown on Today and Plan once connected. */
export function GoogleBar({ now }: { now: number }) {
  const link = useGoogleLink()
  const ui = useUI()
  const [busy, setBusy] = useState(false)
  if (!link) return null
  async function update() {
    setBusy(true)
    try {
      const n = await refreshNow(ui.toast, !isLive(link))
      if (!n) ui.toast('Google is up to date')
    } catch (e) {
      ui.toast(e instanceof Error ? e.message : 'Couldn’t reach Google')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="google-bar">
      <span className="muted small">
        {link.problem ??
          (link.fetchedAt ? `Google: updated ${ago(link.fetchedAt, Math.max(now, link.fetchedAt))}` : 'Google: not updated yet')}
      </span>
      <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void update()}>
        {busy ? 'Updating…' : 'Update'}
      </button>
    </div>
  )
}

/** Settings → Google. */
export function GoogleCard() {
  const link = useGoogleLink()
  const ui = useUI()
  const { googleReviewed } = useSettings()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(lastMessage)
  async function connect() {
    setBusy(true)
    setMsg('')
    try {
      await connectGoogle()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="card">
      <h2 className="card-title">Google</h2>
      {link ? (
        <>
          <p className="muted">
            Connected on this device. Your calendar shows in Plan, and new Google Tasks become to-dos.
            {!googleReviewed && ' The first time, you choose which old tasks to bring over.'}
          </p>
          {link.problem && <p className="danger-text small">{link.problem}</p>}
          <button className="btn btn-soft" onClick={() => void disconnectGoogle().then(() => ui.toast('Google disconnected'))}>
            Disconnect
          </button>
        </>
      ) : (
        <>
          <p className="muted">
            See your Google Calendar in Plan, and get to-dos you give Gemini (“add milk to my tasks”). The app can only read them, never
            change them.
          </p>
          <button className="btn btn-primary" disabled={busy || link === undefined} onClick={() => void connect()}>
            {busy ? 'Connecting…' : 'Connect Google'}
          </button>
        </>
      )}
      {msg && <p className="danger-text small">{msg}</p>}
    </section>
  )
}

function ReviewSheet({ tasks, onClose }: { tasks: RawTask[]; onClose: () => void }) {
  const ui = useUI()
  // Old lists can be long: start with only what was touched in the last two weeks.
  const [picked, setPicked] = useState(
    () => new Set(tasks.filter((t) => t.updated && Date.now() - Date.parse(t.updated) < 14 * 864e5).map((t) => t.id)),
  )
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p)
      if (!n.delete(id)) n.add(id)
      return n
    })
  return (
    <Sheet
      title="From Google Tasks"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={() => setPicked(new Set(picked.size === tasks.length ? [] : tasks.map((t) => t.id)))}>
            {picked.size === tasks.length ? 'Pick none' : 'Pick all'}
          </button>
          <span className="spacer" />
          <button
            className="btn btn-primary"
            onClick={async () => {
              const ids = await importGoogleTasks(
                tasks.filter((t) => picked.has(t.id)),
                tasks.filter((t) => !picked.has(t.id)),
              )
              ui.toast(ids.length ? `Added ${ids.length} to-do${ids.length === 1 ? '' : 's'}` : 'OK, none of those')
              onClose()
            }}
          >
            {picked.size ? `Add ${picked.size}` : 'Skip them all'}
          </button>
        </>
      }
    >
      <p className="muted small">
        Pick what still matters. The rest won’t be offered again. After this, new Google tasks come in by themselves.
      </p>
      <ul className="google-review">
        {tasks.map((t) => (
          <li key={t.id}>
            <label>
              <input type="checkbox" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
              <span>
                {t.title}
                {t.due && <span className="muted small"> · due {t.due.slice(0, 10)}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
