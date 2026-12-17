import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Both values are safe to publish: the key is Supabase's public ("anon" /
// "publishable") key, and Row Level Security stops anyone else reading data.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null

export const syncConfigured = supabase !== null
