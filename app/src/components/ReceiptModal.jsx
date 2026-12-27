import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Lock,
  Printer,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react'
import { formatCurrency, formatDateShort, formatTimestamp } from '../utils/format'
import {
  buildDigitalReceiptText,
  formatReceiptItemsText,
  getReceiptId,
} from '../utils/receipt'
import StatusBadge from './StatusBadge'

export default function ReceiptModal({
  transaction,
  customer,
  linkedAdjustments = [],
  parentTransaction = null,
  onConfirmTransaction,
  onDisputeTransaction,
  onOpenLinkedCorrection,
  onCopySuccess,
  onClose,
}) {
  const [showDisputeForm, setShowDisputeForm] = useState(false)
  const [disputeReason, setDisputeReason] = useState('')
  const [disputeError, setDisputeError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  if (!transaction) return null

  const receiptId = getReceiptId(transaction)
  const isDisputed = transaction.status === 'Disputed'
  const isConfirmed = transaction.status === 'Confirmed'
  const isAdjustment = transaction.type === 'adjustment'

  const netLinkedEffect = linkedAdjustments.reduce((sum, adj) => {
    const amt = Math.max(0, Number(adj.amount) || 0)
    return sum + (adj.adjustmentDirection === 'decrease' ? -amt : amt)
  }, 0)

  const handleCopy = async () => {
    const text = buildDigitalReceiptText(transaction, customer, linkedAdjustments)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      onCopySuccess(`Receipt ${receiptId} copied`)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      onCopySuccess('Copy unavailable in this browser context.')
    }
  }

  const handleDisputeSubmit = (event) => {
    event.preventDefault()
    if (!disputeReason.trim()) {
      setDisputeError('Enter a clear reason/explanation for disputing this transaction.')
      return
    }
    setDisputeError('')
    onDisputeTransaction(transaction, disputeReason.trim())
    setShowDisputeForm(false)
    setDisputeReason('')
  }

  return (
    <div
      className="modal-backdrop receipt-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      onClick={onClose}
    >
      <div className="modal-card wide receipt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header no-print">
          <h2 id="receipt-modal-title" className="modal-title">
            <ShieldCheck size={19} color="var(--accent-icon)" aria-hidden="true" />
            Credora Verified Hisaab — Digital Receipt
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close receipt"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: '16px' }}>
          {/* Printable Digital Receipt Card */}
          <div className="receipt-paper">
            <div className="receipt-brand-bar">
              <div>
                <div className="receipt-brand">Credora</div>
                <div className="receipt-tagline">Verified Digital Hisaab Receipt</div>
              </div>
              <StatusBadge status={transaction.status} />
            </div>

            <div className="receipt-id-strip">
              <div>
                <span>Unique Receipt ID</span>
                <code>{receiptId}</code>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span>Bill / Ref #</span>
                <strong>{transaction.reference || transaction.type.toUpperCase()}</strong>
              </div>
            </div>

            <div className="receipt-details-grid">
              <div className="receipt-field">
                <span>Customer Name</span>
                <strong>{customer?.name || 'Unknown Customer'}</strong>
                {customer?.businessName ? (
                  <small>{customer.businessName}</small>
                ) : null}
              </div>
              <div className="receipt-field">
                <span>Transaction Date</span>
                <strong>{formatDateShort(transaction.date)}</strong>
                <small>{transaction.date}</small>
              </div>
              <div className="receipt-field">
                <span>Entry Type</span>
                <strong style={{ textTransform: 'capitalize' }}>
                  {isAdjustment
                    ? transaction.adjustmentDirection === 'decrease'
                      ? 'Linked Correction (Credit Note −)'
                      : 'Linked Correction (Debit Note +)'
                    : transaction.type}
                </strong>
              </div>
              <div className="receipt-field">
                <span>Payment Method</span>
                <strong>{transaction.paymentMethod || '—'}</strong>
              </div>
              <div className="receipt-field span-2">
                <span>Item(s) / Particulars</span>
                <strong dir="auto">{formatReceiptItemsText(transaction)}</strong>
                {transaction.description && transaction.item ? (
                  <small dir="auto">{transaction.description}</small>
                ) : null}
              </div>
            </div>

            <div className="receipt-amount-box">
              <div>
                <span>Original Transaction Amount</span>
                {linkedAdjustments.length > 0 ? (
                  <small>
                    Net after {linkedAdjustments.length} linked correction
                    {linkedAdjustments.length === 1 ? '' : 's'}:{' '}
                    {formatCurrency(Math.max(0, Number(transaction.amount) + netLinkedEffect))}
                  </small>
                ) : null}
              </div>
              <strong>
                {transaction.type === 'payment' ||
                (isAdjustment && transaction.adjustmentDirection === 'decrease')
                  ? '−'
                  : ''}
                {formatCurrency(transaction.amount)}
              </strong>
            </div>

            {parentTransaction ? (
              <div className="receipt-link-note">
                <Link2 size={14} aria-hidden="true" />
                <span>
                  This adjustment is linked to original receipt{' '}
                  <code>{getReceiptId(parentTransaction)}</code> (
                  {formatCurrency(parentTransaction.amount)}, {parentTransaction.status}).
                </span>
              </div>
            ) : null}

            {isDisputed ? (
              <div className="receipt-dispute-box">
                <div className="receipt-dispute-head">
                  <Lock size={14} aria-hidden="true" />
                  <span>Append-Only Dispute Protected</span>
                </div>
                <p>
                  This original transaction is locked from overwriting or deletion so the
                  audit trail stays intact.
                </p>
                {transaction.disputeReason ? (
                  <div className="receipt-dispute-reason">
                    <strong>Dispute Explanation:</strong> {transaction.disputeReason}
                  </div>
                ) : null}
                {transaction.disputedAt ? (
                  <small>Flagged at {formatTimestamp(transaction.disputedAt)}</small>
                ) : null}
              </div>
            ) : null}

            {isConfirmed && transaction.confirmedAt ? (
              <div className="receipt-confirmed-note">
                <ShieldCheck size={14} aria-hidden="true" />
                <span>
                  Customer confirmed at {formatTimestamp(transaction.confirmedAt)}
                </span>
              </div>
            ) : null}

            {linkedAdjustments.length > 0 ? (
              <div className="receipt-linked-section">
                <div className="receipt-linked-title">
                  Linked Corrections &amp; Adjustments ({linkedAdjustments.length})
                </div>
                {linkedAdjustments.map((adj) => (
                  <div key={adj.id} className="receipt-linked-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>
                        <code>{getReceiptId(adj)}</code> · {formatDateShort(adj.date)}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {adj.description || 'Linked correction'}
                      </div>
                    </div>
                    <strong
                      style={{
                        color:
                          adj.adjustmentDirection === 'decrease' ? 'var(--positive-text)' : 'var(--warning-text)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {adj.adjustmentDirection === 'decrease' ? '−' : '+'}
                      {formatCurrency(adj.amount)}
                    </strong>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Simulated Customer Actions (Credora Verified Hisaab) */}
          {!isAdjustment ? (
            <div className="customer-verify-panel no-print">
              <div className="customer-verify-head">
                <div>
                  <strong>Simulated Customer Actions</strong>
                  <span>Preview how a customer verifies or disputes this receipt</span>
                </div>
                <div className="customer-verify-btns">
                  <button
                    type="button"
                    className="btn btn-blue-soft btn-sm"
                    disabled={isConfirmed || isDisputed}
                    title={
                      isDisputed
                        ? 'Disputed entries are append-only. Record a linked correction instead.'
                        : undefined
                    }
                    onClick={() => onConfirmTransaction(transaction)}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    {isConfirmed ? 'Confirmed' : 'Confirm Transaction'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={isDisputed}
                    onClick={() => setShowDisputeForm((prev) => !prev)}
                  >
                    <AlertTriangle size={14} aria-hidden="true" />
                    {isDisputed ? 'Already Disputed' : 'Dispute Transaction'}
                  </button>
                  {isDisputed ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onOpenLinkedCorrection(transaction)}
                    >
                      <Scale size={14} aria-hidden="true" />
                      Record Linked Correction
                    </button>
                  ) : null}
                </div>
              </div>

              {showDisputeForm && !isDisputed ? (
                <form className="dispute-inline-form" onSubmit={handleDisputeSubmit}>
                  <label className="form-label" htmlFor="dispute-reason-input">
                    Reason for Dispute (original record will stay untouched)
                  </label>
                  <textarea
                    id="dispute-reason-input"
                    className="form-textarea"
                    style={{ minHeight: '64px' }}
                    placeholder="e.g. Customer says rate was ₹110/kg instead of ₹120/kg"
                    value={disputeReason}
                    onChange={(e) => setDisputeReason(e.target.value)}
                    autoFocus
                  />
                  {disputeError ? (
                    <p className="form-error" role="alert">
                      {disputeError}
                    </p>
                  ) : null}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setShowDisputeForm(false)
                        setDisputeError('')
                      }}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-danger btn-sm">
                      <AlertTriangle size={14} aria-hidden="true" />
                      Mark as Disputed (Append-Only)
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="modal-footer no-print">
          <button type="button" className="btn btn-secondary" onClick={handleCopy}>
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {copied ? 'Copied!' : 'Copy Receipt'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" />
            Print
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
