import { useEffect, useRef, useState } from 'react'

/** Countdown from a fixed end time, so it stays right even if the phone sleeps. */
export function useCountdown(endAt: number | null, onEnd?: () => void) {
  const [now, setNow] = useState(() => Date.now())
  const ended = useRef(false)
  const cb = useRef(onEnd)
  useEffect(() => {
    cb.current = onEnd
  })
  useEffect(() => {
    ended.current = false
    if (endAt == null) return
    const tick = () => {
      const t = Date.now()
      setNow(t)
      if (!ended.current && t >= endAt) {
        ended.current = true
        cb.current?.()
      }
    }
    tick()
    const iv = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(iv)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [endAt])
  return endAt == null ? 0 : Math.max(0, endAt - now)
}

export function fmt(ms: number) {
  const s = Math.ceil(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export function TimerRing(props: { remaining: number; total: number; label?: string; done?: boolean }) {
  const r = 88
  const c = 2 * Math.PI * r
  const frac = props.total > 0 ? props.remaining / props.total : 0
  return (
    <div className={`ring ${props.done ? 'is-done' : ''}`} role="timer" aria-live="off">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r={r} className="ring-track" />
        <circle
          cx="100"
          cy="100"
          r={r}
          className="ring-fill"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div className="ring-center">
        <span className="ring-time">{props.done ? '✓' : fmt(props.remaining)}</span>
        {props.label && <span className="ring-label">{props.label}</span>}
      </div>
    </div>
  )
}

/** Keeps the screen on while a short timer runs (where supported). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const get = () =>
      navigator.wakeLock
        .request('screen')
        .then((l) => (cancelled ? void l.release() : (lock = l)))
        .catch(() => {})
    void get()
    const onVis = () => document.visibilityState === 'visible' && void get()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release()
    }
  }, [active])
}
