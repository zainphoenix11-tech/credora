import { useEffect } from 'react'
import { AlertOctagon, AlertTriangle, CheckCircle2, Edit3, X } from 'lucide-react'
import { formatCurrency } from '../utils/format'

export default function SafetyCheckModal({
  report,
  draftSummary,
  onEditDetails,
  onApproveAnyway,
  onClose,
}) {
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  if (!report) return null

  const { hasBlockers, blockers, warnings } = report

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
      onClick={onClose}
    >
      <div className="modal-card wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="safety-modal-title" className="modal-title">
            {hasBlockers ? (
              <AlertOctagon size={20} color="var(--danger-text)" aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} color="var(--warning-text)" aria-hidden="true" />
            )}
            Transaction Safety Check
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close safety check dialog"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ gap: '14px' }}>
          <p>
            {hasBlockers
              ? 'Fix the required issue(s) below before saving this transaction:'
              : 'Please review the warning(s) below before saving to your ledger:'}
          </p>

          {draftSummary ? (
            <div className="safety-summary-bar">
              <span>
                <strong>Customer:</strong> {draftSummary.customerName || 'Not set'}
              </span>
              <span>
                <strong>Amount:</strong>{' '}
                {Number(draftSummary.amount) > 0
                  ? formatCurrency(draftSummary.amount)
                  : 'Invalid / Missing'}
              </span>
              <span>
                <strong>Status:</strong> {draftSummary.status}
              </span>
              {draftSummary.item ? (
                <span>
                  <strong>Item:</strong> {draftSummary.item}
                </span>
              ) : null}
            </div>
          ) : null}

          {blockers.length > 0 ? (
            <div className="safety-list blocker" role="alert">
              <div className="safety-list-heading">Required Fixes</div>
              {blockers.map((issue) => (
                <div key={issue.code} className="safety-item">
                  <AlertOctagon size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <div>
                    <div className="safety-item-title">{issue.title}</div>
                    <div className="safety-item-msg">{issue.message}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {warnings.length > 0 ? (
            <div className="safety-list warning" role="status">
              <div className="safety-list-heading">Warnings Detected ({warnings.length})</div>
              {warnings.map((issue) => (
                <div key={issue.code} className="safety-item">
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                  <div>
                    <div className="safety-item-title">{issue.title}</div>
                    <div className="safety-item-msg">{issue.message}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {!hasBlockers ? (
            <p className="form-hint">
              If you approve and save anyway, these warnings will be noted in the Audit &amp;
              Adjustments log for future review.
            </p>
          ) : null}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onEditDetails}>
            <Edit3 size={15} aria-hidden="true" />
            Edit Details
          </button>
          {!hasBlockers ? (
            <button type="button" className="btn btn-primary" onClick={onApproveAnyway}>
              <CheckCircle2 size={15} aria-hidden="true" />
              Approve &amp; Save Anyway
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
