import type { Session } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { SYNCED, getMeta, setMeta, type Kind } from './db'
import { supabase } from './supabase'
import type { SyncMeta } from './types'

// Offline-first sync with Supabase.
//  push: every locally changed ("dirty") record is sent to push_records(),
//        which keeps whichever copy has the newer updatedAt.
//  pull: fetch everything the server changed since our last pull (by `rev`,
//        a server-side counter), and keep it if it's newer than ours.

export type SyncStatus = 'off' | 'signedOut' | 'idle' | 'syncing' | 'offline' | 'error'

let status: SyncStatus = supabase ? 'signedOut' : 'off'
let lastError = ''
let session: Session | null = null
const listeners = new Set<() => void>()

function setStatus(s: SyncStatus, err = '') {
  status = s
  lastError = err
  listeners.forEach((l) => l())
}

export function useSyncState() {
  const s = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => status,
  )
  return { status: s, error: lastError, email: session?.user.email }
}

let timer: ReturnType<typeof setTimeout> | undefined
let running: Promise<void> | null = null
let again = false

/** Debounced: call after any local write. */
export function requestSync(delay = 800) {
  if (!supabase || !session) return
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), delay)
}

export async function syncNow(): Promise<void> {
  // Right after opening, the saved sign-in may not have been read yet.
  if (supabase && !session) session = (await supabase.auth.getSession()).data.session
  if (!supabase || !session) return
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    do {
      again = false
      if (!navigator.onLine) {
        setStatus('offline')
        return
      }
      setStatus('syncing')
      try {
        await push()
        await pull()
        setStatus('idle')
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        setStatus(navigator.onLine ? 'error' : 'offline', msg)
        return
      }
    } while (again)
  })().finally(() => {
    running = null
  })
  return running
}

async function push() {
  for (const kind of Object.keys(SYNCED) as Kind[]) {
    const table = SYNCED[kind]
    const dirty = (await table.where('dirty').equals(1).toArray()) as SyncMeta[]
    if (!dirty.length) continue
    for (let i = 0; i < dirty.length; i += 200) {
      const batch = dirty.slice(i, i + 200)
      const rows = batch.map(({ dirty: _d, ...rec }) => ({
        kind,
        id: rec.id,
        data: rec,
        updated_at: rec.updatedAt,
        deleted: !!rec.deleted,
      }))
      const { error } = await supabase!.rpc('push_records', { rows })
      if (error) throw new Error(error.message)
      // Mark clean, unless the record changed again while we were pushing.
      await table.db.transaction('rw', table, async () => {
        for (const rec of batch) {
          const cur = (await table.get(rec.id)) as SyncMeta | undefined
          if (cur && cur.updatedAt === rec.updatedAt) await table.update(rec.id, { dirty: 0 } as never)
        }
      })
    }
  }
}

async function pull() {
  const userId = session!.user.id
  // The kinds are part of the key: an older version skips kinds it doesn't know,
  // so after an update that adds one, read everything again once.
  const cursorKey = `pullRev:${userId}:${Object.keys(SYNCED).join(',')}`
  let rev = (await getMeta<number>(cursorKey)) ?? 0
  for (;;) {
    const { data, error } = await supabase!
      .from('records')
      .select('kind,id,data,updated_at,deleted,rev')
      .gt('rev', rev)
      .order('rev')
      .limit(500)
    if (error) throw new Error(error.message)
    if (!data?.length) break
    for (const row of data) {
      const table = SYNCED[row.kind as Kind]
      if (table) {
        const local = (await table.get(row.id)) as SyncMeta | undefined
        if (!local || local.updatedAt <= Number(row.updated_at)) {
          await table.put({ ...row.data, deleted: row.deleted, updatedAt: Number(row.updated_at), dirty: 0 } as never)
        }
      }
      rev = Math.max(rev, Number(row.rev))
    }
    await setMeta(cursorKey, rev)
    if (data.length < 500) break
  }
}

/** Call once at startup. */
export function initSync() {
  if (!supabase) return
  supabase.auth.onAuthStateChange((_event, s) => {
    const had = session?.user.id
    session = s
    if (!s) setStatus('signedOut')
    else if (had !== s.user.id) void syncNow()
  })
  // Clean the ?code=… from the URL after a magic-link sign-in.
  if (location.search.includes('code=')) {
    void supabase.auth.getSession().then(() => history.replaceState(null, '', location.pathname))
  }
  window.addEventListener('online', () => void syncNow())
  window.addEventListener('offline', () => setStatus('offline'))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  setInterval(() => void syncNow(), 5 * 60_000)
}

export async function sendLoginEmail(email: string) {
  if (!supabase) throw new Error('Sync is not set up yet')
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: location.origin + import.meta.env.BASE_URL, shouldCreateUser: true },
  })
  if (error) throw new Error(error.message)
}

export async function verifyCode(email: string, token: string) {
  if (!supabase) throw new Error('Sync is not set up yet')
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw new Error(error.message)
}

export async function signOut() {
  await supabase?.auth.signOut()
}
