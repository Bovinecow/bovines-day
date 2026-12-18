import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconCloud, IconGear, IconList, IconSun } from './components/Icons'
import { UIContext, type UI } from './components/ui'
import { setSoundEnabled } from './lib/celebrate'
import { blankTask, useSettings } from './lib/store'
import { useSyncState } from './lib/sync'
import { useApplyTheme, useNow } from './lib/theme'
import type { Task } from './lib/types'
import { Settings } from './screens/Settings'
import { TaskEditor } from './screens/TaskEditor'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'

type Tab = 'today' | 'tasks' | 'settings'
interface Toast {
  id: number
  message: string
  undo?: () => void
}

export default function App() {
  const settings = useSettings()
  useApplyTheme(settings)
  useEffect(() => setSoundEnabled(settings.sound), [settings.sound])
  const now = useNow()
  const [tab, setTab] = useState<Tab>('today')
  const [editing, setEditing] = useState<{ task: Task; isNew: boolean } | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const showToast = useCallback((message: string, undo?: () => void) => {
    clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), message, undo })
    toastTimer.current = setTimeout(() => setToast(null), undo ? 5000 : 2200)
  }, [])

  const ui = useMemo<UI>(
    () => ({
      editTask: (t) => setEditing(t === 'new' ? { task: blankTask(), isNew: true } : { task: t, isNew: false }),
      toast: showToast,
    }),
    [showToast],
  )

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab])

  return (
    <UIContext.Provider value={ui}>
      <main className="app">
        {tab === 'today' && <Today now={now} syncBadge={<SyncBadge onClick={() => setTab('settings')} />} />}
        {tab === 'tasks' && <Tasks now={now} />}
        {tab === 'settings' && <Settings />}
      </main>

      <nav className="tabbar" aria-label="Main">
        <TabButton active={tab === 'today'} onClick={() => setTab('today')} icon={<IconSun />} label="Today" />
        <TabButton active={tab === 'tasks'} onClick={() => setTab('tasks')} icon={<IconList />} label="Tasks" />
        <TabButton active={tab === 'settings'} onClick={() => setTab('settings')} icon={<IconGear />} label="Settings" />
      </nav>

      {editing && <TaskEditor key={editing.task.id} task={editing.task} isNew={editing.isNew} onClose={() => setEditing(null)} />}

      <div className="toast-wrap" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.message}</span>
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
