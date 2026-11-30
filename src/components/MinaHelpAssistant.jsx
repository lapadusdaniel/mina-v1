import { useEffect, useMemo, useRef, useState } from 'react'
import { tt } from '../i18n'
import { HelpCircle, Send, Sparkles, X } from 'lucide-react'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../firebase'
import './MinaHelpAssistant.css'

const askMinaAssistant = httpsCallable(functions, 'askMinaAssistant')

const QUICK_QUESTIONS = [
  tt('help.cum_trimit_o_galerie_clientului'),
  tt('help.cum_vad_selectia_clientului'),
  tt('help.cum_protejez_galeria_cu_parola'),
]

function cleanCallableError(error) {
  const message = String(error?.message || '')
    .replace(/^Firebase:\s*/i, '')
    .replace(/^functions\/[a-z-]+:\s*/i, '')
    .trim()
  return message || tt('help.nu_am_putut_raspunde_acum')
}

export default function MinaHelpAssistant({ enabled = true, page = 'dashboard', plan = 'Free' }) {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const inputRef = useRef(null)
  const messagesEndRef = useRef(null)

  const conversationHistory = useMemo(
    () => messages
      .filter((message) => !message.error)
      .slice(-6)
      .map(({ role, content }) => ({ role, content })),
    [messages]
  )

  useEffect(() => {
    if (!open) return
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, open, sending])

  if (!enabled) return null

  const openAssistant = () => {
    setOpen(true)
    window.setTimeout(() => inputRef.current?.focus(), 80)
  }

  const submitQuestion = async (rawQuestion) => {
    const text = String(rawQuestion || '').trim().slice(0, 500)
    if (!text || sending) return

    const history = conversationHistory
    setMessages((current) => [...current, { role: 'user', content: text }])
    setQuestion('')
    setSending(true)

    try {
      const response = await askMinaAssistant({ question: text, history, page, plan })
      const answer = String(response?.data?.answer || '').trim()
      if (!answer) throw new Error('Răspuns gol')
      setMessages((current) => [...current, { role: 'assistant', content: answer }])
    } catch (error) {
      setMessages((current) => [...current, {
        role: 'assistant',
        content: cleanCallableError(error),
        error: true,
      }])
    } finally {
      setSending(false)
      window.setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  return (
    <div className={`mina-help ${open ? 'is-open' : ''}`}>
      {!open && (
        <button type="button" className="mina-help-trigger" onClick={openAssistant} aria-label={tt('help.deschide_ajutor_mina')}>
          <HelpCircle size={18} />
          <span>{tt('help.ajutor')}</span>
        </button>
      )}

      {open && (
        <section className="mina-help-panel" aria-label={tt('help.ajutor_mina')}>
          <header className="mina-help-header">
            <div className="mina-help-heading">
              <span className="mina-help-mark"><Sparkles size={15} /></span>
              <div>
                <strong>{tt('help.ajutor_mina')}</strong>
                <span>{tt('help.intreaba_despre_platforma')}</span>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label={tt('help.inchide_ajutor_mina')}>
              <X size={17} />
            </button>
          </header>

          <div className="mina-help-conversation" aria-live="polite">
            {messages.length === 0 ? (
              <div className="mina-help-welcome">
                <h3>{tt('help.cu_ce_te_pot_ajuta')}</h3>
                <p>{tt('help.iti_explic_rapid_cum_folosesti')}</p>
                <div className="mina-help-suggestions">
                  {QUICK_QUESTIONS.map((item) => (
                    <button type="button" key={item} onClick={() => submitQuestion(item)}>
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mina-help-messages">
                {messages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`mina-help-message is-${message.role}${message.error ? ' is-error' : ''}`}
                  >
                    {message.content}
                  </div>
                ))}
                {sending && <div className="mina-help-message is-assistant is-loading">{tt('help.mina_pregateste_raspunsul')}</div>}
                <span ref={messagesEndRef} aria-hidden="true" />
              </div>
            )}
          </div>

          <form
            className="mina-help-form"
            onSubmit={(event) => {
              event.preventDefault()
              submitQuestion(question)
            }}
          >
            <div className="mina-help-input-row">
              <input
                ref={inputRef}
                type="text"
                value={question}
                maxLength={500}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={tt('help.scrie_intrebarea')}
                disabled={sending}
                aria-label={tt('help.intrebare_pentru_ajutor_mina')}
              />
              <button type="submit" disabled={sending || !question.trim()} aria-label={tt('help.trimite_intrebarea')}>
                <Send size={16} />
              </button>
            </div>
            <p>{tt('help.nu_include_parole_sau_date')}</p>
          </form>
        </section>
      )}
    </div>
  )
}
