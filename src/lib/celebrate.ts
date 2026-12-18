// Completion "juice": a particle burst, a synthesized chime and a haptic tap.
// Everything is generated in code (no files to download), so it works offline.
// Calm while browsing, game-like only at the moment of finishing.

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- Combo: finishing things back-to-back raises the pitch and the burst ----
const COMBO_WINDOW = 3 * 60_000
let combo = 0
let lastAt = 0
export let lastCelebration = 0

function bumpCombo(): number {
  const now = Date.now()
  combo = now - lastAt < COMBO_WINDOW ? Math.min(combo + 1, 8) : 0
  lastAt = now
  lastCelebration = now
  return combo
}

// ---- Particles ----
let layer: HTMLDivElement | null = null
function getLayer() {
  if (!layer) {
    layer = document.createElement('div')
    layer.className = 'fx-layer'
    layer.setAttribute('aria-hidden', 'true')
    document.body.appendChild(layer)
  }
  return layer
}

// Unlockable burst styles: confetti (default), stars, hearts, rainbow.
let burstStyle = 'confetti'
export function setBurstStyle(s: string) {
  burstStyle = s
}
const RAINBOW = ['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6']

export function burst(x: number, y: number, colors: string[], count = 18, spread = 1) {
  if (reduced()) return
  const root = getLayer()
  const palette = burstStyle === 'rainbow' ? RAINBOW : colors
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span')
    const shape = burstStyle === 'stars' ? 'star' : burstStyle === 'hearts' ? 'heart' : `s${i % 3}`
    p.className = `fx-p fx-${shape}`
    p.style.background = palette[i % palette.length]
    p.style.left = `${x}px`
    p.style.top = `${y}px`
    root.appendChild(p)
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5
    const dist = (40 + Math.random() * 60) * spread
    const dx = Math.cos(angle) * dist
    const dy = Math.sin(angle) * dist - 20 * spread
    const rot = (Math.random() - 0.5) * 540
    const anim = p.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.4) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${rot / 2}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${dx * 1.15}px), calc(-50% + ${dy + 40 * spread}px)) scale(0.6) rotate(${rot}deg)`, opacity: 0 },
      ],
      { duration: 650 + Math.random() * 350 * spread, easing: 'cubic-bezier(.15,.7,.3,1)' },
    )
    anim.onfinish = () => p.remove()
  }
}

// ---- Sound ----
let ctx: AudioContext | null = null
function audio() {
  if (!ctx) ctx = new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const a = audio()
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.value = freq
  const t0 = a.currentTime + start
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(a.destination)
  o.start(t0)
  o.stop(t0 + dur + 0.05)
}

// Pentatonic steps keep any combo pleasant.
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19]
const semis = (base: number, n: number) => base * Math.pow(2, n / 12)

function chime(level: number) {
  const base = semis(659.25, STEPS[Math.min(level, STEPS.length - 1)]) // E5 upward
  tone(base, 0, 0.35, 0.16)
  tone(semis(base, 7), 0.07, 0.45, 0.12)
  tone(semis(base, 12), 0.07, 0.3, 0.03, 'triangle')
}

function fanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((f, i) => tone(f, i * 0.09, 0.5, 0.13))
  tone(1318.5, 0.36, 0.9, 0.1)
  tone(1567.98, 0.36, 0.9, 0.06, 'triangle')
}

function softTick() {
  tone(880, 0, 0.12, 0.06, 'triangle')
}

// ---- Public API ----
let soundOn = true
export function setSoundEnabled(on: boolean) {
  soundOn = on
}

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** A task was finished. `from` is the element the burst starts at. */
export function celebrateDone(from: Element | null, category: string) {
  const level = bumpCombo()
  if (soundOn) chime(level)
  navigator.vibrate?.(level > 2 ? [12, 40, 18] : 15)
  if (from) {
    const r = from.getBoundingClientRect()
    const main = cssVar(`--${category}`) || cssVar('--accent')
    burst(r.left + r.width / 2, r.top + r.height / 2, [main, cssVar('--accent'), cssVar('--fun')], 14 + level * 3, 1 + level * 0.12)
  }
  return level
}

/** Partial progress ("did some"): smaller, still nice. */
export function celebrateSome(from: Element | null, category: string) {
  bumpCombo()
  if (soundOn) chime(0)
  navigator.vibrate?.(10)
  if (from) {
    const r = from.getBoundingClientRect()
    burst(r.left + r.width / 2, r.top + r.height / 2, [cssVar(`--${category}`)], 8, 0.7)
  }
}

/** "Not needed": acknowledged, deliberately low-key. */
export function acknowledgeSkip() {
  if (soundOn) softTick()
  navigator.vibrate?.(8)
}

/** Everything due today is done. */
export function celebrateCleared() {
  if (soundOn) fanfare()
  navigator.vibrate?.([20, 60, 20, 60, 40])
  const w = window.innerWidth
  const h = window.innerHeight
  const colors = [cssVar('--chore'), cssVar('--fun'), cssVar('--growth'), cssVar('--accent')]
  burst(w / 2, h * 0.38, colors, 36, 2.6)
  setTimeout(() => burst(w * 0.25, h * 0.45, colors, 16, 1.6), 180)
  setTimeout(() => burst(w * 0.75, h * 0.45, colors, 16, 1.6), 300)
}

/** Timer finished: a short bell, repeated until stopped (max ~1 min). Returns a stop function. */
export function ringAlarm(repeat = true): () => void {
  let n = 0
  const ring = () => {
    if (soundOn) {
      tone(880, 0, 0.6, 0.14)
      tone(1318.5, 0.12, 0.7, 0.1)
      tone(1760, 0.24, 0.8, 0.06, 'triangle')
    }
    navigator.vibrate?.([200, 120, 200])
  }
  ring()
  const iv = repeat ? setInterval(() => (++n > 25 ? clearInterval(iv) : ring()), 2400) : undefined
  return () => {
    if (iv) clearInterval(iv)
    navigator.vibrate?.(0)
  }
}

/** A reward jar filled up or a theme unlocked: the biggest moment in the app. */
export function celebrateUnlock() {
  if (soundOn) {
    fanfare()
    setTimeout(() => fanfare(), 380)
  }
  navigator.vibrate?.([30, 60, 30, 60, 30, 60, 80])
  const w = window.innerWidth
  const h = window.innerHeight
  const colors = [cssVar('--chore'), cssVar('--fun'), cssVar('--growth'), cssVar('--accent')]
  burst(w / 2, h * 0.36, colors, 44, 3)
  setTimeout(() => burst(w * 0.2, h * 0.5, colors, 20, 2), 250)
  setTimeout(() => burst(w * 0.8, h * 0.5, colors, 20, 2), 400)
  setTimeout(() => burst(w / 2, h * 0.3, colors, 28, 2.4), 700)
}

/** Big centred burst (Start Mode finish). */
export function celebrateBig() {
  bumpCombo()
  if (soundOn) fanfare()
  navigator.vibrate?.([20, 50, 30])
  const colors = [cssVar('--chore'), cssVar('--fun'), cssVar('--growth'), cssVar('--accent')]
  burst(window.innerWidth / 2, window.innerHeight * 0.42, colors, 32, 2.2)
}
