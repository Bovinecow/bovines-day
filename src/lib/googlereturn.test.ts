import { describe, expect, it } from 'vitest'
import { readReturn } from './googlereturn'

describe('coming back from Google', () => {
  it('reads the answer it asked for', () => {
    expect(readReturn('#state=google-1&access_token=abc&expires_in=3599&scope=a+b', 'google-1')).toEqual({
      token: 'abc',
      seconds: 3599,
      scope: 'a b',
    })
  })
  it('refuses an answer it did not ask for', () => {
    const r = readReturn('#state=google-2&access_token=abc', 'google-1')
    expect(r?.token).toBeUndefined()
    expect(r?.error).toBeTruthy()
    expect(readReturn('#state=google-2&access_token=abc', null)?.token).toBeUndefined()
  })
  it('explains a no, and leaves other addresses alone', () => {
    expect(readReturn('#error=access_denied&state=google-1', 'google-1')?.error).toMatch(/permission/)
    expect(readReturn('', null)).toBeNull()
    expect(readReturn('#access_token=supabase&refresh_token=x', 'google-1')).toBeNull()
  })
})
