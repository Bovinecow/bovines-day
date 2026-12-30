// Google sends its answer back in the part of the address after #. This must run
// before Supabase loads (first import in main.tsx), because Supabase would take an
// access_token there for its own sign-in. It also gets the token out of the address.

const STATE = 'googleState'
const PREFIX = 'google-'

export interface GoogleReturn {
  token?: string
  seconds: number
  scope: string
  error?: string
}

/** Reads Google's answer, or null when the address isn't one. `expected` proves we asked for it. */
export function readReturn(hash: string, expected: string | null): GoogleReturn | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const state = p.get('state')
  if (!state?.startsWith(PREFIX)) return null
  const none = { seconds: 0, scope: '' }
  if (state !== expected) return { ...none, error: 'That Google sign-in was out of date. Try connecting again.' }
  const error = p.get('error')
  if (error === 'access_denied') return { ...none, error: 'Google didn’t get permission, so nothing was connected.' }
  const token = p.get('access_token')
  if (error || !token) return { ...none, error: `Google said no (${error ?? 'no reason given'}).` }
  return { token, seconds: Number(p.get('expires_in')) || 3600, scope: p.get('scope') ?? '' }
}

export function newState(): string {
  const s = PREFIX + crypto.randomUUID()
  localStorage.setItem(STATE, s)
  return s
}

let answer: GoogleReturn | null = null
if (typeof location !== 'undefined') {
  answer = readReturn(location.hash, localStorage.getItem(STATE))
  if (answer) {
    localStorage.removeItem(STATE)
    history.replaceState(null, '', location.pathname)
  }
}
/** Google's answer from this page load, once. */
export function takeReturn(): GoogleReturn | null {
  const a = answer
  answer = null
  return a
}
