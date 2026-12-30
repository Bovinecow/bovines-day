import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, setMeta } from './db'
import { toEvent, type GoogleEvent, type RawEvent, type RawTask, unseen } from './googlemap'
import { addDays, dayKey } from './schedule'
import { getSettings } from './store'

// Read-only connection to Google Calendar and Google Tasks, straight from the
// browser. The client ID is public by design. Google's permission lasts an hour;
// after that a tap is needed to renew it (Google opens and closes a small window).
// The token and calendar stay on this device: neither is synced.

const CLIENT_ID = '823693895963-p4r0tdb7ibd5k40pad39f98s3omqq6in.apps.googleusercontent.com'
const SCOPE = {
  events: 'https://www.googleapis.com/auth/calendar.events.readonly',
  calendars: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  tasks: 'https://www.googleapis.com/auth/tasks.readonly',
}

interface TokenReply {
  access_token?: string
  expires_in?: string | number
  scope?: string
  error?: string
}
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient: (o: {
        client_id: string
        scope: string
        prompt?: string
        callback: (r: TokenReply) => void
        error_callback: (e: { type?: string }) => void
      }) => { requestAccessToken: () => void }
      revoke: (token: string, done?: () => void) => void
    }
  }
}
const gis = () => (window as unknown as { google?: Gis }).google

export interface GoogleLink {
  token?: string
  until: number // when the token runs out
  scope: string
  fetchedAt?: number
  problem?: string
}
const LINK = 'google'
const EVENTS = 'googleEvents'

export function useGoogleLink(): GoogleLink | null | undefined {
  return useLiveQuery(async () => (await getMeta<GoogleLink | null>(LINK)) ?? null, [])
}
export function useGoogleEvents(): GoogleEvent[] {
  return useLiveQuery(async () => (await getMeta<GoogleEvent[]>(EVENTS)) ?? [], [], [])
}
export const isLive = (l: GoogleLink | null | undefined, now = Date.now()) => !!l?.token && l.until > now + 30_000

let loading: Promise<void> | null = null
/** Loads Google's sign-in script. Call it before the button is tapped: a late popup gets blocked. */
export function loadGoogle(): Promise<void> {
  if (gis()?.accounts?.oauth2) return Promise.resolve()
  loading ??= new Promise<void>((ok, fail) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => ok()
    s.onerror = () => {
      loading = null
      s.remove()
      fail(new Error('Couldn’t reach Google. Are you online?'))
    }
    document.head.append(s)
  })
  return loading
}

/** Asks Google for permission. The first time shows its full screen; later it's usually a quick flash. */
export async function connectGoogle(): Promise<void> {
  await loadGoogle()
  const before = await getMeta<GoogleLink | null>(LINK)
  const r = await new Promise<TokenReply>((ok, fail) => {
    gis()!
      .accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: Object.values(SCOPE).join(' '),
        prompt: before ? '' : undefined,
        callback: ok,
        error_callback: (e) =>
          fail(
            new Error(
              e.type === 'popup_failed_to_open'
                ? 'Your browser blocked Google’s window. Allow pop-ups for this site and try again.'
                : e.type === 'popup_closed'
                  ? 'Google’s window was closed before it finished.'
                  : 'Google couldn’t connect. Try again in a minute.',
            ),
          ),
      })
      .requestAccessToken()
  })
  if (r.error || !r.access_token)
    throw new Error(
      r.error === 'access_denied'
        ? 'Google didn’t get permission, so nothing was connected.'
        : `Google said no (${r.error ?? 'no reason given'}).`,
    )
  await setMeta(LINK, {
    token: r.access_token,
    until: Date.now() + Number(r.expires_in ?? 3600) * 1000,
    scope: r.scope ?? '',
    fetchedAt: before?.fetchedAt,
  } satisfies GoogleLink)
}

export async function disconnectGoogle() {
  const l = await getMeta<GoogleLink | null>(LINK)
  await setMeta(LINK, null)
  await setMeta(EVENTS, [])
  if (l?.token) {
    await loadGoogle().catch(() => {})
    gis()?.accounts.oauth2.revoke(l.token)
  }
}

class Expired extends Error {}

async function get<T>(token: string, url: string, params: Record<string, string>): Promise<T[]> {
  const out: T[] = []
  let page = ''
  do {
    const u = new URL(url)
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
    if (page) u.searchParams.set('pageToken', page)
    const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` } })
    if (res.status === 401) throw new Expired()
    if (!res.ok) throw new Error(`Google answered with an error (${res.status}). Try again in a few minutes.`)
    const body = (await res.json()) as { items?: T[]; nextPageToken?: string }
    out.push(...(body.items ?? []))
    page = body.nextPageToken ?? ''
  } while (page)
  return out
}

let busy: Promise<RawTask[]> | null = null
/** Fetches the calendar into this device's cache. Returns Google tasks the app hasn't seen yet. */
export function fetchGoogle(): Promise<RawTask[]> {
  busy ??= run().finally(() => (busy = null))
  return busy
}

async function run(): Promise<RawTask[]> {
  const link = await getMeta<GoogleLink | null>(LINK)
  if (!link || !isLive(link)) return []
  const token = link.token!
  const has = (s: string) => link.scope.split(' ').includes(s)
  // Don't bring back a link that was disconnected or renewed while we were fetching.
  const patch = async (p: Partial<GoogleLink>) => {
    const cur = await getMeta<GoogleLink | null>(LINK)
    if (cur?.token === token) await setMeta(LINK, { ...cur, ...p })
    return cur?.token === token
  }
  try {
    const { dayStartHour } = await getSettings()
    const today = dayKey(Date.now(), dayStartHour)
    const [events, tasks] = await Promise.all([
      has(SCOPE.events) ? fetchEvents(token, today, has(SCOPE.calendars)) : null,
      has(SCOPE.tasks) ? fetchTasks(token) : [],
    ])
    const missing = [!events && 'your calendar', !has(SCOPE.tasks) && 'your tasks'].filter(Boolean).join(' or ')
    const still = await patch({
      fetchedAt: Date.now(),
      problem: missing ? `Google didn’t get permission to read ${missing}. Disconnect, connect again and tick every box.` : undefined,
    })
    if (!still) return []
    await setMeta(EVENTS, events ?? [])
    return unseen(tasks, new Set((await db.tasks.toCollection().primaryKeys()) as string[]))
  } catch (e) {
    if (e instanceof Expired) {
      await patch({ token: undefined, until: 0 })
      return []
    }
    await patch({ problem: navigator.onLine ? (e instanceof Error ? e.message : String(e)) : undefined })
    throw e
  }
}

async function fetchEvents(token: string, today: string, lists: boolean): Promise<GoogleEvent[]> {
  const base = 'https://www.googleapis.com/calendar/v3'
  const cals = lists
    ? (
        await get<{ id: string; summary?: string; summaryOverride?: string; selected?: boolean; primary?: boolean }>(
          token,
          `${base}/users/me/calendarList`,
          { maxResults: '250' },
        )
      ).filter((c) => c.selected || c.primary)
    : [{ id: 'primary', summary: undefined, summaryOverride: undefined }]
  const from = new Date(`${addDays(today, -40)}T00:00:00`).toISOString()
  const to = new Date(`${addDays(today, 370)}T00:00:00`).toISOString()
  const all = await Promise.all(
    cals.map(async (c) =>
      (
        await get<RawEvent>(token, `${base}/calendars/${encodeURIComponent(c.id)}/events`, {
          singleEvents: 'true',
          orderBy: 'startTime',
          timeMin: from,
          timeMax: to,
          maxResults: '2500',
        })
      ).map((e) => toEvent(e, { id: c.id, name: c.summaryOverride ?? c.summary ?? '' })),
    ),
  )
  return all.flat().filter((e) => e !== null)
}

async function fetchTasks(token: string): Promise<RawTask[]> {
  const base = 'https://tasks.googleapis.com/tasks/v1'
  const lists = await get<{ id: string }>(token, `${base}/users/@me/lists`, { maxResults: '100' })
  const all = await Promise.all(
    lists.map((l) => get<RawTask>(token, `${base}/lists/${encodeURIComponent(l.id)}/tasks`, { showCompleted: 'false', maxResults: '100' })),
  )
  return all.flat()
}
