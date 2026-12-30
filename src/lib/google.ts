import { useLiveQuery } from 'dexie-react-hooks'
import { db, getMeta, setMeta } from './db'
import { toEvent, type GoogleEvent, type RawEvent, type RawTask, unseen } from './googlemap'
import { addDays, dayKey } from './schedule'
import { newState, takeReturn } from './googlereturn'
import { getSettings } from './store'

// Read-only connection to Google Calendar and Google Tasks, straight from the
// browser. The client ID is public by design. Google's permission lasts an hour;
// after that a tap is needed to renew it (a quick trip to Google's page and back).
// The token and calendar stay on this device: neither is synced.

const CLIENT_ID = '823693895963-p4r0tdb7ibd5k40pad39f98s3omqq6in.apps.googleusercontent.com'
const SCOPE = {
  events: 'https://www.googleapis.com/auth/calendar.events.readonly',
  calendars: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  tasks: 'https://www.googleapis.com/auth/tasks.readonly',
}

export interface GoogleLink {
  token?: string
  until: number // when the token runs out
  scope: string
  account?: string // which Google account, so renewing skips the chooser; only ever sent to Google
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

/** Goes to Google's permission page. Google then opens the app again with its answer. (A pop-up hangs in the installed phone app.) */
export async function connectGoogle(): Promise<never> {
  if (!navigator.onLine) throw new Error('You’re offline. Try again once you’re connected.')
  const before = await getMeta<GoogleLink | null>(LINK)
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  u.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: location.origin + import.meta.env.BASE_URL,
    response_type: 'token',
    scope: Object.values(SCOPE).join(' '),
    state: newState(),
    ...(before?.account ? { login_hint: before.account } : {}),
  }).toString()
  location.assign(u)
  // The page is leaving. If you come back with the back button, let go of the button.
  return new Promise((_, fail) =>
    window.addEventListener('pageshow', (e) => e.persisted && fail(new Error('Google wasn’t finished. Try again when you’re ready.')), {
      once: true,
    }),
  )
}

/** Call at startup: saves the answer if we just came back from Google. */
export async function finishConnect(): Promise<{ ok: boolean; message: string } | null> {
  const r = takeReturn()
  if (!r) return null
  if (!r.token) return { ok: false, message: r.error! }
  const before = await getMeta<GoogleLink | null>(LINK)
  await setMeta(LINK, {
    token: r.token,
    until: Date.now() + r.seconds * 1000,
    scope: r.scope,
    account: before?.account,
    fetchedAt: before?.fetchedAt,
  } satisfies GoogleLink)
  return { ok: true, message: before ? '' : 'Google connected' }
}

export async function disconnectGoogle() {
  const l = await getMeta<GoogleLink | null>(LINK)
  await setMeta(LINK, null)
  await setMeta(EVENTS, [])
  // Google's answer can't be read from a web page, so just send it.
  if (l?.token)
    void fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      mode: 'no-cors',
      body: new URLSearchParams({ token: l.token }),
    }).catch(() => {})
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
      has(SCOPE.events) ? fetchEvents(token, today, has(SCOPE.calendars), (account) => void patch({ account })) : null,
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

async function fetchEvents(token: string, today: string, lists: boolean, onAccount: (id: string) => void): Promise<GoogleEvent[]> {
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
  const main = cals.find((c) => 'primary' in c && c.primary)
  if (main) onAccount(main.id)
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
