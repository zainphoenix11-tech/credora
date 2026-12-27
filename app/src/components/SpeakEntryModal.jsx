import { useEffect } from 'react'
import { Mic, X } from 'lucide-react'
import SpeakEntryFlow from './SpeakEntryFlow'

export default function SpeakEntryModal({
  customers,
  transactions,
  defaultCustomerId = '',
  defaultType = 'sale',
  onSave,
  onQuickCreateCustomer,
  onClose,
}) {
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="speak-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-card wide"
        style={{ maxWidth: '820px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="speak-modal-title" className="modal-title">
            <Mic size={18} color="var(--accent-icon)" aria-hidden="true" />
            Quick Voice / Text Transaction Entry
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close voice entry modal"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>
        <div className="modal-body" style={{ background: 'var(--bg-canvas)' }}>
          <SpeakEntryFlow
            customers={customers}
            transactions={transactions}
            defaultCustomerId={defaultCustomerId}
            defaultType={defaultType}
            compact
            onSave={onSave}
            onQuickCreateCustomer={onQuickCreateCustomer}
            onCancel={onClose}
          />
        </div>
      </div>
    </div>
  )
}
