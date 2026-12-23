import { useEffect, useState } from 'react'
import type { Settings } from './types'

function systemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function resolveDark(s: Settings, now = new Date()): boolean {
  if (s.theme === 'dark') return true
  if (s.theme === 'light') return false
  if (s.eveningDark) {
    const h = now.getHours()
    // evening hour until the day rolls over (dayStartHour, e.g. 4am)
    const evening =
      s.eveningDarkHour > s.dayStartHour ? h >= s.eveningDarkHour || h < s.dayStartHour : h >= s.eveningDarkHour && h < s.dayStartHour
    if (evening) return true
  }
  return systemDark()
}

/** Applies light/dark to <html> and keeps it current (system changes, evening switch). */
export function useApplyTheme(s: Settings) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const bump = () => setTick((t) => t + 1)
    mq.addEventListener('change', bump)
    const iv = setInterval(bump, 60_000)
    return () => {
      mq.removeEventListener('change', bump)
      clearInterval(iv)
    }
  }, [])
  useEffect(() => {
    const dark = resolveDark(s)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.palette = s.palette
    const bar =
      s.palette === 'sunrise' ? ['#f6f3ec', '#15140f'] : s.palette === 'midnight' ? ['#eef1f5', '#12111c'] : ['#eef1f5', '#11141b']
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? bar[1] : bar[0])
  }, [s, tick])
}

/** Re-renders periodically so "today" rolls over while the app stays open. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), intervalMs)
    const onVis = () => document.visibilityState === 'visible' && setNow(Date.now())
    document.addEventListener('visibilitychange', onVis)
    return () => {
      clearInterval(iv)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [intervalMs])
  return now
}
