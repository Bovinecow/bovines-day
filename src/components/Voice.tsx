import { useEffect, useRef, useState } from 'react'
import { celebrateDone } from '../lib/celebrate'
import { chainOn } from '../lib/chains'
import { parseQuick } from '../lib/quickadd'
import { dayKey, dueState, isWorkDay, relativeDay } from '../lib/schedule'
import {
  completeTask,
  deleteTask,
  logNode,
  moveTask,
  pushTask,
  restoreTask,
  saveTask,
  undoCompletion,
  unlogNode,
  useChains,
  useSettings,
  useTasks,
} from '../lib/store'
import type { Chain, ChainNode, Task } from '../lib/types'
import { bestMatches, parseCommand, type Command } from '../lib/voice'
import { quickTask } from './QuickAdd'
import { Sheet, useUI } from './ui'

// ---------- Speech recognition (the browser's own, free; Chrome on Android/desktop) ----------

interface Recog {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
  start: () => void
  stop: () => void
}
type RecogCtor = new () => Recog
const Ctor = (typeof window !== 'undefined' &&
  ((window as unknown as { SpeechRecognition?: RecogCtor }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: RecogCtor }).webkitSpeechRecognition)) as RecogCtor | undefined
export const voiceSupported = !!Ctor

export function useSpeech() {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')
  const rec = useRef<Recog | null>(null)
  useEffect(() => () => rec.current?.stop(), [])
  function listen(onFinal: (text: string) => void) {
    if (!Ctor) return
    rec.current?.stop()
    const r = new Ctor()
    r.lang = navigator.language || 'en-US'
    r.interimResults = true
    r.continuous = false
    let final = ''
    r.onresult = (e) => {
      let text = ''
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript
        if (e.results[i].isFinal) final = text
      }
      setInterim(text)
    }
    r.onerror = (e) =>
      setError(
        e.error === 'not-allowed'
          ? 'Microphone permission is off for this app.'
          : e.error === 'no-speech'
            ? 'Didn’t hear anything.'
            : 'Voice isn’t available right now (it needs a connection).',
      )
    r.onend = () => {
      setListening(false)
      if (final.trim()) onFinal(final.trim())
    }
    setError('')
    setInterim('')
    setListening(true)
    rec.current = r
    r.start()
  }
  return { listening, interim, error, listen, stop: () => rec.current?.stop() }
}

// ---------- Carrying out a command ----------

type Target = { kind: 'task'; task: Task } | { kind: 'node'; chain: Chain; node: ChainNode }

/** Listens, then does what you said; when unsure, shows the closest matches to tap. */
export function VoiceSheet(props: { onClose: () => void; autoListen?: boolean; transcript?: string; onDictate?: (text: string) => void }) {
  const ui = useUI()
  const settings = useSettings()
  const tasks = useTasks() ?? []
  const chains = useChains() ?? []
  const speech = useSpeech()
  const [said, setSaid] = useState(props.transcript ?? '')
  const [cmd, setCmd] = useState<Command | null>(props.transcript ? parseCommand(props.transcript) : null)
  const [done, setDone] = useState(false)
  const today = dayKey(Date.now(), settings.dayStartHour)
  const started = useRef(false)

  useEffect(() => {
    if (props.autoListen && !started.current) {
      started.current = true
      speech.listen(heard)
    }
  })

  function heard(text: string) {
    const c = parseCommand(text)
    if (c.kind === 'unknown' && props.onDictate) {
      props.onDictate(text)
      return props.onClose()
    }
    setSaid(text)
    setCmd(c)
    setDone(false)
  }

  // Everything you could mean: open tasks, plus today's routine steps that aren't tasks.
  const taskTargets = tasks.filter((t) => !t.completedAt).map((t) => ({ item: { kind: 'task', task: t } as Target, name: t.title }))
  const nodeTargets = chains
    .filter((c) => chainOn(c, today, isWorkDay))
    .flatMap((c) =>
      c.nodes.filter((n) => n.kind !== 'task').map((n) => ({ item: { kind: 'node', chain: c, node: n } as Target, name: n.title })),
    )

  // Act right away when the command is clear.
  useEffect(() => {
    if (!cmd || done) return
    if (cmd.kind === 'whatnow') return finish(() => ui.whatNow())
    if (cmd.kind === 'timer') return finish(() => ui.start('Pick one small thing and begin.'))
    if (cmd.kind === 'add') {
      const p = parseQuick(cmd.text, today, settings.areas)
      const existing = p.day ? bestMatches(p.title, taskTargets) : null
      if (existing?.sure && existing.matches[0].item.kind === 'task')
        return finish(() => void plan(existing.matches[0].item as Target & { kind: 'task' }, p.day!))
      if (p.title) return finish(() => void addNew(cmd.text))
    }
    if (cmd.kind === 'done' || cmd.kind === 'push' || cmd.kind === 'start') {
      const q = cmd.kind === 'push' ? parseQuick(cmd.query, today, settings.areas).title : cmd.query
      const r = bestMatches(q, cmd.kind === 'push' ? taskTargets : [...taskTargets, ...nodeTargets])
      if (r.sure) return finish(() => void act(cmd.kind as 'done' | 'push' | 'start', r.matches[0].item))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd, done, tasks.length, chains.length])

  function finish(run: () => void) {
    setDone(true)
    props.onClose()
    run()
  }

  async function act(kind: 'done' | 'push' | 'start', t: Target) {
    if (kind === 'start')
      return ui.start(
        t.kind === 'task'
          ? t.task
          : { chainId: t.chain.id, nodeId: t.node.id, title: t.node.title, note: t.node.note, chainTitle: t.chain.title },
      )
    if (kind === 'done') {
      celebrateDone(null, t.kind === 'task' ? t.task.category : 'growth')
      if (t.kind === 'task') {
        const cid = await completeTask(t.task.id)
        if (cid) ui.toast(`Done: ${t.task.title}`, () => void undoCompletion(cid))
        ui.afterDone({ taskId: t.task.id })
      } else {
        await logNode(t.chain.id, t.node.id)
        ui.toast(`Done: ${t.node.title}`, () => void unlogNode(t.chain.id, t.node.id))
        ui.afterDone({ chainId: t.chain.id, nodeId: t.node.id })
      }
      return
    }
    if (t.kind !== 'task') return
    const day = cmd?.kind === 'push' ? parseQuick(cmd.query, today, settings.areas).day : undefined
    if (day) return plan(t, day)
    if ((t.task.pushCount ?? 0) >= settings.pushLimit) return ui.shrink(t.task)
    const prev = await pushTask(t.task.id)
    if (prev) ui.toast(`Pushed to tomorrow: ${t.task.title}`, () => void restoreTask(prev))
  }

  async function plan(t: { task: Task }, day: string) {
    const from = dueState(t.task, today, settings.dayStartHour)
    const prev = await moveTask(t.task.id, day, from.state === 'later' ? from.next : today)
    if (prev) ui.toast(`${t.task.title} → ${relativeDay(day, today)}`, () => void restoreTask(prev))
  }

  async function addNew(text: string) {
    const p = parseQuick(text, today, settings.areas)
    if (!p.title) return
    const t = quickTask(p, settings.areas)
    await saveTask(t)
    ui.toast(`Added: ${t.title} (${p.someday ? 'someday' : p.day ? relativeDay(p.day, today) : 'today'})`, () => void deleteTask(t.id))
  }

  // ---- What's shown when it isn't sure ----
  const query =
    cmd && 'query' in cmd
      ? cmd.kind === 'push'
        ? parseQuick(cmd.query, today, settings.areas).title
        : cmd.query
      : cmd?.kind === 'add'
        ? parseQuick(cmd.text, today, settings.areas).title
        : cmd?.kind === 'unknown'
          ? cmd.text
          : ''
  const choices = query ? bestMatches(query, [...taskTargets, ...nodeTargets], 4).matches : []
  const listening = speech.listening
  const addText = cmd?.kind === 'add' ? cmd.text : cmd && 'query' in cmd ? cmd.query : said

  return (
    <Sheet title={listening ? 'Listening…' : said ? `“${said}”` : 'Voice'} onClose={props.onClose}>
      {listening ? (
        <div className="voice-listening">
          <span className="voice-orb" aria-hidden="true" />
          <p className="voice-interim">
            {speech.interim || 'Say “done with laundry”, “add vacuum tomorrow”, “push dishes”, “what should I do?”'}
          </p>
          <button className="btn btn-ghost" onClick={() => speech.stop()}>
            Stop
          </button>
        </div>
      ) : (
        <>
          {speech.error && <p className="voice-error">{speech.error}</p>}
          {said && !done && (
            <>
              <p className="muted small">{cmd?.kind === 'unknown' || !choices.length ? 'Not sure what you meant.' : 'Which one?'}</p>
              {choices.length > 0 && (
                <ul className="voice-choices">
                  {choices.map(({ item, name }) => (
                    <li key={name + (item.kind === 'node' ? item.chain.id : '')}>
                      <span className="voice-choice-name">
                        {name}
                        {item.kind === 'node' && <span className="muted small"> · {item.chain.title}</span>}
                      </span>
                      <span className="voice-choice-actions">
                        <button className="btn btn-primary btn-sm" onClick={() => finish(() => void act('done', item))}>
                          Done
                        </button>
                        <button className="btn btn-soft btn-sm" onClick={() => finish(() => void act('start', item))}>
                          Start
                        </button>
                        {item.kind === 'task' && (
                          <button className="btn btn-soft btn-sm" onClick={() => finish(() => void act('push', item))}>
                            Push
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <button className="btn btn-soft voice-add" onClick={() => finish(() => void addNew(addText))}>
                + Add “{parseQuick(addText, today, settings.areas).title || addText}” as a to-do
              </button>
            </>
          )}
          <button className="btn btn-primary voice-again" onClick={() => speech.listen(heard)}>
            🎤 {said ? 'Try again' : 'Speak'}
          </button>
        </>
      )}
    </Sheet>
  )
}
