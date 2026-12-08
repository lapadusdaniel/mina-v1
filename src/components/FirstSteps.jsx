import { useEffect, useRef, useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { tt } from '../i18n'
import './FirstSteps.css'

// "First steps" for a new photographer: a welcome card while there are no
// galleries, then a small progress pill in the galleries page that opens the
// list. actions: { [stepId]: () => void } for the step links.

function StepsList({ steps, nextId, actions }) {
  return (
    <ul className="fs-list">
      {steps.map(({ id, done }) => (
        <li key={id} className={`fs-step${done ? ' is-done' : ''}${id === nextId ? ' is-next' : ''}`}>
          <span className="fs-check" aria-hidden="true">{done && <Check size={12} strokeWidth={2.2} />}</span>
          <div className="fs-text">
            <div className="fs-title">{tt(`steps.${id}`)}</div>
            {!done && <div className="fs-desc">{tt(`steps.${id}_desc`)}</div>}
          </div>
          {!done && actions?.[id] && (
            <button type="button" className="fs-go" onClick={actions[id]}>
              {tt(`steps.${id}_go`)} →
            </button>
          )}
          <span className="fs-sr">{done ? tt('steps.done') : tt('steps.todo')}</span>
        </li>
      ))}
    </ul>
  )
}

function ProgressRing({ done, total }) {
  const radius = 9
  const length = 2 * Math.PI * radius
  return (
    <svg className="fs-ring" viewBox="0 0 22 22" aria-hidden="true">
      <circle className="fs-ring-bg" cx="11" cy="11" r={radius} />
      <circle className="fs-ring-fg" cx="11" cy="11" r={radius} strokeDasharray={`${(length * done) / total} ${length}`} />
    </svg>
  )
}

export function FirstStepsWelcome({ steps, nextId, actions, onCreateGallery }) {
  return (
    <section className="fs-welcome">
      <div className="fs-welcome-intro">
        <div className="fs-eyebrow">{tt('steps.welcome_eyebrow')}</div>
        <h2 className="fs-welcome-title">{tt('steps.welcome_title')}</h2>
        <div className="fs-rule" aria-hidden="true" />
        <p className="fs-welcome-text">{tt('steps.welcome_text')}</p>
        <button type="button" className="fs-primary" onClick={onCreateGallery}>
          <Plus size={15} strokeWidth={1.6} />
          {tt('steps.create_first')}
        </button>
      </div>
      <StepsList steps={steps} nextId={nextId} actions={actions} />
    </section>
  )
}

export function FirstStepsPill({ steps, nextId, doneCount, total, actions, onDismiss }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const left = total - doneCount
  const runAndClose = (fn) => () => { setOpen(false); fn?.() }
  const panelActions = Object.fromEntries(Object.entries(actions || {}).map(([id, fn]) => [id, runAndClose(fn)]))

  return (
    <div className="fs-pill-root" ref={rootRef}>
      <button type="button" className="fs-pill" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <ProgressRing done={doneCount} total={total} />
        <span className="fs-pill-label">{tt('steps.title')}</span>
        <span className="fs-pill-count">{doneCount} / {total}</span>
      </button>
      {open && (
        <>
          <div className="fs-scrim" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="fs-panel" role="dialog" aria-label={tt('steps.title')}>
            <div className="fs-panel-head">
              <div className="fs-eyebrow">{tt('steps.title')} · {tt('steps.progress', { done: doneCount, total })}</div>
              <h3 className="fs-panel-title">
                {left === 1 ? tt('steps.left_one') : tt('steps.left_many', { n: left })}
              </h3>
              <div className="fs-bar"><i style={{ width: `${(doneCount / total) * 100}%` }} /></div>
            </div>
            <StepsList steps={steps} nextId={nextId} actions={panelActions} />
            <div className="fs-panel-foot">
              <span>{tt('steps.disappears')}</span>
              <button type="button" onClick={() => { setOpen(false); onDismiss?.() }}>{tt('steps.hide')}</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
