import { useMemo, useState } from 'react'
import { ArrowRight, FileText, Send, Sparkles, Trash2 } from 'lucide-react'
import {
  answerCredoraQuestion,
  getSuggestedPrompts,
} from '../utils/AskCredora'
import { getTodayISO } from '../utils/format'
import StatusBadge from './StatusBadge'

export default function AskCredoraView({
  state,
  onNavigateAction,
  onOpenReceiptById,
}) {
  const [input, setInput] = useState('')
  const prompts = useMemo(
    () => getSuggestedPrompts(state.customers),
    [state.customers],
  )
  const [history, setHistory] = useState(() => {
    const initialQuestion = 'Highest debtor'
    const initialAnswer = answerCredoraQuestion(initialQuestion, state, getTodayISO())
    return initialAnswer
      ? [{ id: 'ask_init', question: initialQuestion, answer: initialAnswer }]
      : []
  })

  const runQuery = (text) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const answer = answerCredoraQuestion(trimmed, state, getTodayISO())
    if (!answer) return
    setHistory((prev) => [
      { id: `ask_${Date.now()}`, question: trimmed, answer },
      ...prev,
    ])
    setInput('')
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    runQuery(input)
  }

  const exampleNamesHint =
    state.customers.length > 0
      ? state.customers
          .slice(0, 3)
          .map((c) => c.name)
          .join(', ')
      : 'your saved customers'

  return (
    <div className="ask-shell">
      <section className="ask-hero">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="ask-hero-title">
              <Sparkles size={22} aria-hidden="true" />
              AskCredora
            </div>
            <p className="ask-hero-sub" style={{ marginTop: '6px' }}>
              Deterministic answers strictly from your saved browser records (
              <code>credora_v1</code>). Never invents names, amounts, or entries — zero
              APIs, zero network calls.
            </p>
          </div>
          {history.length > 0 ? (
            <button
              type="button"
              className="btn btn-sm"
              style={{
                background: 'rgba(255,255,255,0.16)',
                color: '#ffffff',
                borderColor: 'rgba(255,255,255,0.28)',
                alignSelf: 'flex-start',
              }}
              onClick={() => setHistory([])}
            >
              <Trash2 size={14} aria-hidden="true" />
              Clear History
            </button>
          ) : null}
        </div>

        <form className="ask-form" onSubmit={handleSubmit}>
          <input
            type="text"
            className="ask-input"
            placeholder={`Ask about ${exampleNamesHint}, today's sales, unpaid bills, or credit this week...`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Ask a question about your saved ledger records"
          />
          <button
            type="submit"
            className="btn"
            style={{ background: 'var(--ask-btn-bg)', color: 'var(--ask-btn-text)', padding: '12px 18px' }}
          >
            <Send size={16} aria-hidden="true" />
            Ask
          </button>
        </form>

        <div className="chip-row" aria-label="Suggested questions">
          {prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="prompt-chip"
              onClick={() => runQuery(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>
      </section>

      {history.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <span className="empty-state-icon">
              <Sparkles size={22} aria-hidden="true" />
            </span>
            <h3>Ask your first question</h3>
            <p>
              Tap any quick chip above or ask about {exampleNamesHint}, today&apos;s
              sales, highest debtor, unpaid transactions, or credit given this week.
            </p>
          </div>
        </div>
      ) : (
        <div className="ask-history">
          {history.map((turn) => {
            // Re-evaluate live from state so answers reflect every add/edit/delete immediately
            const liveAnswer =
              answerCredoraQuestion(turn.question, state, getTodayISO()) || turn.answer
            return (
              <div key={turn.id} className="ask-turn">
                <div className="ask-question-bubble">{turn.question}</div>
                <article className="ask-answer-card">
                  <div className="ask-answer-title">
                    <Sparkles size={16} color="var(--accent-icon)" aria-hidden="true" />
                    {liveAnswer.title}
                  </div>
                  <p className="ask-answer-summary">{liveAnswer.summary}</p>

                  {liveAnswer.metrics.length > 0 ? (
                    <div className="ask-metrics">
                      {liveAnswer.metrics.map((metric) => (
                        <div
                          key={metric.label}
                          className={`ask-metric ${metric.tone || ''}`}
                        >
                          <span>{metric.label}</span>
                          <strong>{metric.value}</strong>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {liveAnswer.rows.length > 0 ? (
                    <div className="ask-rows">
                      {liveAnswer.rows.map((row, index) => (
                        <div key={`${turn.id}_${index}`} className="ask-row">
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                              {row.primary}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {row.secondary}
                            </div>
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              flexShrink: 0,
                            }}
                          >
                            {row.badge ? <StatusBadge status={row.badge} /> : null}
                            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {row.amount}
                            </strong>
                            {row.receiptTxId && onOpenReceiptById ? (
                              <button
                                type="button"
                                className="icon-btn"
                                title="Open digital receipt"
                                aria-label="Open digital receipt"
                                onClick={() => onOpenReceiptById(row.receiptTxId)}
                              >
                                <FileText size={14} />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {liveAnswer.action ? (
                    <div>
                      <button
                        type="button"
                        className="btn btn-blue-soft btn-sm"
                        onClick={() => onNavigateAction(liveAnswer.action)}
                      >
                        {liveAnswer.action.label}
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </article>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
