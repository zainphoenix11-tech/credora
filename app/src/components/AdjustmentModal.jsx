import { useEffect, useState } from 'react'
import { Link2, Scale, X } from 'lucide-react'
import { formatCurrency, getTodayISO } from '../utils/format'
import { getReceiptId } from '../utils/receipt'

export default function AdjustmentModal({
  customerStat,
  linkedTransaction = null,
  onSave,
  onClose,
}) {
  const [direction, setDirection] = useState('decrease')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [date, setDate] = useState(getTodayISO())
  const [error, setError] = useState('')

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  if (!customerStat) return null

  const parsedAmount = Number(amount) || 0
  const current = customerStat.outstandingCredit
  const projected = Math.max(
    0,
    customerStat.rawBalance + (direction === 'decrease' ? -parsedAmount : parsedAmount),
  )

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid adjustment amount greater than ₹0.')
      return
    }
    if (!reason.trim()) {
      setError('A clear reason/explanation is mandatory for append-only audit safety.')
      return
    }
    onSave({
      customerId: customerStat.customer.id,
      direction,
      amount: Math.round(parsedAmount * 100) / 100,
      date,
      reason: reason.trim(),
      linkedTransactionId: linkedTransaction?.id || null,
      linkedReceiptId: linkedTransaction ? getReceiptId(linkedTransaction) : null,
    })
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="adj-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="adj-modal-title" className="modal-title">
            <Scale size={18} color="var(--accent-icon)" aria-hidden="true" />
            {linkedTransaction
              ? `Linked Correction — ${customerStat.customer.name}`
              : `Balance Adjustment — ${customerStat.customer.name}`}
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {linkedTransaction ? (
              <div className="receipt-link-note">
                <Link2 size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>
                  Linked to disputed receipt{' '}
                  <code>{getReceiptId(linkedTransaction)}</code> (
                  {formatCurrency(linkedTransaction.amount)}). The original transaction
                  will remain untouched (append-only).
                </span>
              </div>
            ) : null}

            <div className="segmented-control">
              <button
                type="button"
                className={`segmented-btn ${direction === 'decrease' ? 'active payment-mode' : ''}`}
                onClick={() => setDirection('decrease')}
              >
                Credit Note / Reduce (−)
              </button>
              <button
                type="button"
                className={`segmented-btn ${direction === 'increase' ? 'active' : ''}`}
                onClick={() => setDirection('increase')}
              >
                Debit Note / Increase (+)
              </button>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="adj-amount">
                  Amount (₹)
                </label>
                <input
                  id="adj-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  className="form-input"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="adj-date">
                  Date
                </label>
                <input
                  id="adj-date"
                  type="date"
                  className="form-input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="adj-reason">
                  Mandatory Reason / Explanation *
                </label>
                <textarea
                  id="adj-reason"
                  className="form-textarea"
                  style={{ minHeight: '68px' }}
                  placeholder="e.g. Agreed ₹75 rate reduction after checking dispatch slip"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            </div>

            <div className="preview-total">
              <span>Balance: {formatCurrency(current)} → Projected</span>
              <strong>{formatCurrency(projected)}</strong>
            </div>

            {error ? (
              <p className="form-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {linkedTransaction ? 'Save Linked Correction' : 'Record Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
