import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Task } from '../lib/types'
import { IconClose } from './Icons'

export interface UI {
  editTask: (task: Task | 'new') => void
  toast: (message: string, undo?: () => void, action?: { label: string; run: () => void }) => void
  /** Open Start Mode for a task, a chain step, or a built-in tiny step (string). */
  start: (target: StartTarget) => void
  /** Something was just finished: show what comes next in its chains. */
  afterDone: (done: { taskId?: string; chainId?: string; nodeId?: string }) => void
  whatNow: () => void
  openLookback: () => void
  shrink: (task: Task) => void
}
export interface ChainStepTarget {
  chainId: string
  nodeId: string
  title: string
  note?: string
  chainTitle: string
}
export type StartTarget = Task | string | ChainStepTarget
export const isChainStep = (t: StartTarget): t is ChainStepTarget => typeof t === 'object' && 'nodeId' in t

export const UIContext = createContext<UI>({
  editTask: () => {},
  toast: () => {},
  start: () => {},
  afterDone: () => {},
  whatNow: () => {},
  openLookback: () => {},
  shrink: () => {},
})
export const useUI = () => useContext(UIContext)

export function Segmented<T extends string>(props: {
  value: T
  options: { value: T; label: ReactNode; className?: string }[]
  onChange: (v: T) => void
  ariaLabel: string
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={props.ariaLabel}>
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={props.value === o.value}
          className={`seg-btn ${o.className ?? ''}`}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Sheet(props: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const close = useRef(props.onClose)
  useLayoutEffect(() => {
    close.current = props.onClose
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <div className="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={props.title}>
        <div className="sheet-head">
          <h2>{props.title}</h2>
          <button className="icon-btn" onClick={props.onClose} aria-label="Close">
            <IconClose />
          </button>
        </div>
        <div className="sheet-body">{props.children}</div>
        {props.footer && <div className="sheet-foot">{props.footer}</div>}
      </div>
    </div>
  )
}

export function Field(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field">
      <div className="field-label">
        {props.label}
        {props.hint && <span className="field-hint">{props.hint}</span>}
      </div>
      {props.children}
    </div>
  )
}

export function ProgressBar(props: { value: number; max: number; label?: string }) {
  const pct = props.max > 0 ? Math.min(100, (props.value / props.max) * 100) : 0
  return (
    <div className="progress" role="progressbar" aria-valuenow={props.value} aria-valuemax={props.max} aria-label={props.label}>
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  )
}
