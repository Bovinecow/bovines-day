import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconCalendar, IconChain, IconCloud, IconGear, IconList, IconMic, IconStar, IconSun } from './components/Icons'
import { Unlocked, type UnlockMoment } from './components/Unlocked'
import { VoiceSheet, voiceSupported } from './components/Voice'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './lib/db'
import { PALETTES, UNLOCKS, unlockedIds } from './lib/motivation'
import { dayKey, setWorkCalendar } from './lib/schedule'
import { Rewards } from './screens/Rewards'
import { GoogleAuto } from './components/Google'
import { NextLinks } from './components/NextLinkCard'
import { UIContext, type StartTarget, type UI } from './components/ui'
import { setBurstStyle, setSoundEnabled } from './lib/celebrate'
import {
  blankTask,
  deleteChain,
  nextLinksAfter,
  onJarUnlock,
  saveChain,
  saveSettings,
  spotRoutines,
  useCompletionCount,
  useMotivation,
  useSettings,
  type NextLink,
} from './lib/store'
import { useSyncState } from './lib/sync'
import { useApplyTheme, useNow } from './lib/theme'
import type { Feeling, Task } from './lib/types'
import { Chains } from './screens/Chains'
import { Settings } from './screens/Settings'
import { ShrinkSheet } from './screens/ShrinkSheet'
import { StartMode } from './screens/StartMode'
import { TaskEditor } from './screens/TaskEditor'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'
import { Week, type PlanMode } from './screens/Week'
import { WhatNow } from './screens/WhatNow'

type Tab = 'today' | 'week' | 'chains' | 'tasks' | 'rewards' | 'settings'
type Focus =
  | { kind: 'whatnow'; skipFeeling?: boolean; feeling?: Feeling; key: number }
  | { kind: 'start'; target: StartTarget; feeling?: Feeling; key: number }
interface Toast {
  id: number
  message: string
  undo?: () => void
  action?: { label: string; run: () => void }
}

export default function App() {
  const settings = useSettings()
  useApplyTheme(settings)
  // Work days feed scheduling everywhere; remount screens when they change so every view agrees.
  setWorkCalendar(settings.workDays, settings.noWorkDays)
  const calKey = `${settings.workDays.join('')}|${settings.noWorkDays.join(',')}`
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound])
  useEffect(() => setBurstStyle(settings.burstStyle), [settings.burstStyle])
  const now = useNow()
  const [tab, setTabState] = useState<Tab>('today')
  const [editing, setEditing] = useState<{ task: Task; isNew: boolean } | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [focus, setFocus] = useState<Focus | null>(null)
  const [shrinking, setShrinking] = useState<Task | null>(null)
  const [voice, setVoice] = useState(false)
  const [weekMode, setWeekMode] = useState<PlanMode>('ahead')
  const [next, setNext] = useState<{ links: NextLink[]; key: number } | null>(null)
  const setTab = (t: Tab) => {
    setTabState(t)
    setNext(null)
  }
  const nextTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [moments, setMoments] = useState<UnlockMoment[]>([])
  useEffect(
    () =>
      onJarUnlock((j) =>
        setMoments((q) => [
          ...q,
          { key: j.id + Date.now(), art: j.emoji, title: j.title, sub: 'You filled the jar. Go enjoy it, you earned it.' },
        ]),
      ),
    [],
  )
  useUnlockWatcher(now, settings.dayStartHour, (m) => setMoments((q) => [...q, ...m]))
  const lastFeeling = useRef<Feeling | undefined>(undefined)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const showToast = useCallback((message: string, undo?: () => void, action?: Toast['action']) => {
    clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), message, undo, action })
    toastTimer.current = setTimeout(() => setToast(null), action ? 7000 : undo ? 5000 : 2200)
  }, [])

  const ui = useMemo<UI>(
    () => ({
      editTask: (t) => setEditing(t === 'new' ? { task: blankTask(), isNew: true } : { task: t, isNew: false }),
      toast: showToast,
      start: (target) => setFocus({ kind: 'start', target, key: Date.now() }),
      whatNow: () => setFocus({ kind: 'whatnow', key: Date.now() }),
      openLookback: () => {
        setWeekMode('back')
        setTabState('week')
      },
      shrink: (t) => setShrinking(t),
      afterDone: (done) => {
        void nextLinksAfter(done).then((links) => {
          clearTimeout(nextTimer.current)
          if (!links.length) return setNext(null)
          setNext({ links, key: Date.now() })
          nextTimer.current = setTimeout(() => setNext(null), 20_000)
        })
      },
    }),
    [showToast],
  )

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  // Things you keep doing back to back become chains. Look a few seconds after a finish, once the "Done" toast is gone.
  const doneCount = useCompletionCount()
  useEffect(() => {
    if (doneCount === undefined) return
    const id = setTimeout(async () => {
      const found = await spotRoutines()
      if (!found.length) return
      const { chain, before } = found[0]
      const msg =
        found.length > 1
          ? `🔗 ${found.length} new chains from things you often do together`
          : before
            ? `🔗 Chain grew: ${chain.title}`
            : `🔗 New chain: ${chain.title}. You often do these on the same day.`
      showToast(
        msg,
        () =>
          void Promise.all(
            found.map((f) =>
              f.before ? saveChain({ ...f.before, autoNo: [...(f.before.autoNo ?? []), f.chain.auto!] }) : deleteChain(f.chain.id),
            ),
          ),
        { label: 'View', run: () => setTab('chains') },
      )
    }, 6000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneCount])

  return (
    <UIContext.Provider value={ui}>
      <main className="app" key={calKey}>
        {tab === 'today' && <Today now={now} syncBadge={<SyncBadge onClick={() => setTab('settings')} />} />}
        {tab === 'week' && <Week now={now} mode={weekMode} onMode={setWeekMode} />}
        {tab === 'chains' && <Chains now={now} />}
        {tab === 'rewards' && <Rewards now={now} />}
        {tab === 'tasks' && <Tasks now={now} />}
        {tab === 'settings' && <Settings />}
      </main>

      <GoogleAuto />

      <nav className="tabbar" aria-label="Main">
        <TabButton active={tab === 'today'} onClick={() => setTab('today')} icon={<IconSun />} label="Today" />
        <TabButton active={tab === 'week'} onClick={() => setTab('week')} icon={<IconCalendar />} label="Plan" />
        <TabButton active={tab === 'chains'} onClick={() => setTab('chains')} icon={<IconChain />} label="Chains" />
        <TabButton active={tab === 'tasks'} onClick={() => setTab('tasks')} icon={<IconList />} label="Tasks" />
        <TabButton active={tab === 'rewards'} onClick={() => setTab('rewards')} icon={<IconStar />} label="Rewards" />
        <TabButton active={tab === 'settings'} onClick={() => setTab('settings')} icon={<IconGear />} label="Settings" />
      </nav>

      {editing && <TaskEditor key={editing.task.id} task={editing.task} isNew={editing.isNew} onClose={() => setEditing(null)} />}

      {shrinking && (
        <ShrinkSheet
          task={shrinking}
          onClose={() => setShrinking(null)}
          onStartPiece={(t) => setFocus({ kind: 'start', target: t, key: Date.now() })}
        />
      )}

      {focus?.kind === 'whatnow' && (
        <WhatNow
          key={focus.key}
          skipFeeling={focus.skipFeeling}
          feeling={focus.feeling}
          onClose={() => setFocus(null)}
          onStart={(target, feeling) => {
            lastFeeling.current = feeling
            setFocus({ kind: 'start', target, feeling, key: Date.now() })
          }}
        />
      )}
      {focus?.kind === 'start' && (
        <StartMode
          key={focus.key}
          target={focus.target}
          onClose={() => setFocus(null)}
          onStart={(t) => setFocus({ kind: 'start', target: t, feeling: focus.feeling, key: Date.now() })}
          onNext={() => setFocus({ kind: 'whatnow', skipFeeling: true, feeling: focus.feeling ?? lastFeeling.current, key: Date.now() })}
        />
      )}

      {next && !focus && tab !== 'today' && (
        <div className="nextlink-float" key={next.key}>
          <NextLinks links={next.links} onClose={() => setNext(null)} />
        </div>
      )}

      {voiceSupported && tab !== 'today' && !focus && (
        <button className="voice-fab" aria-label="Voice command" onClick={() => setVoice(true)}>
          <IconMic />
        </button>
      )}
      {voice && <VoiceSheet autoListen onClose={() => setVoice(false)} />}

      {moments[0] && <Unlocked key={moments[0].key} moment={moments[0]} onClose={() => setMoments((q) => q.slice(1))} />}

      <div className="toast-wrap" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.message}</span>
            {toast.action && (
              <button
                className="toast-undo"
                onClick={() => {
                  toast.action?.run()
                  setToast(null)
                }}
              >
                {toast.action.label}
              </button>
            )}
            {toast.undo && (
              <button
                className="toast-undo"
                onClick={() => {
                  toast.undo?.()
                  setToast(null)
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </UIContext.Provider>
  )
}

function TabButton(props: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button className={`tab ${props.active ? 'is-active' : ''}`} onClick={props.onClick} aria-current={props.active ? 'page' : undefined}>
      {props.icon}
      <span>{props.label}</span>
    </button>
  )
}

function SyncBadge(props: { onClick: () => void }) {
  const { status } = useSyncState()
  const map: Record<string, [string, string] | undefined> = {
    idle: ['Synced', 'ok'],
    syncing: ['Syncing', 'busy'],
    offline: ['Offline', 'warn'],
    error: ['Sync issue', 'bad'],
    signedOut: ['Not signed in', 'warn'],
  }
  const m = map[status]
  if (!m) return null
  return (
    <button className={`sync-badge sync-${m[1]}`} onClick={props.onClick} title={m[0]}>
      <IconCloud />
      <span>{m[0]}</span>
    </button>
  )
}

/** Themes and bursts unlock from progress; celebrate each one once. */
function useUnlockWatcher(now: number, dayStartHour: number, show: (m: UnlockMoment[]) => void) {
  const m = useMotivation(dayKey(now, dayStartHour))
  const raw = useLiveQuery(async () => (await db.settings.get('settings')) ?? null, [])
  const showRef = useRef(show)
  useEffect(() => {
    showRef.current = show
  })
  const ids = m ? unlockedIds({ best: m.best, goodDays: m.goodDays, totalDone: m.totalDone, jarsUnlocked: m.jarsUnlocked }) : null
  const key = ids?.join(',')
  useEffect(() => {
    if (raw === undefined || !ids) return
    const seen = raw?.seenUnlocks
    // First run on this device: take what's already earned as seen (no pop-up flood).
    if (!seen) return void saveSettings({ seenUnlocks: ids })
    const fresh = UNLOCKS.filter((u) => ids.includes(u.id) && !seen.includes(u.id))
    if (!fresh.length) return
    void saveSettings({ seenUnlocks: [...seen, ...fresh.map((u) => u.id)] })
    showRef.current(
      fresh.map((u) => ({
        key: u.id,
        art:
          u.kind === 'palette'
            ? `linear-gradient(135deg, ${PALETTES[u.value].swatch[0]} 50%, ${PALETTES[u.value].swatch[1]} 50%)`
            : BURST_ART[u.value],
        swatch: u.kind === 'palette',
        title: u.title,
        sub: `For your ${u.need}.`,
        cta: { label: 'Use it now', run: () => void saveSettings(u.kind === 'palette' ? { palette: u.value } : { burstStyle: u.value }) },
      })),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, raw === undefined])
}
const BURST_ART: Record<string, string> = { stars: '✨', hearts: '💖', rainbow: '🌈' }
