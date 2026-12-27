import { useEffect, useState } from 'react'
import { UserPlus, X } from 'lucide-react'

export default function CustomerModal({
  customer = null,
  onSave,
  onClose,
}) {
  const [name, setName] = useState(customer?.name || '')
  const [businessName, setBusinessName] = useState(customer?.businessName || '')
  const [phone, setPhone] = useState(customer?.phone || '')
  const [creditLimit, setCreditLimit] = useState(
    customer?.creditLimit != null ? String(customer.creditLimit) : '10000',
  )
  const [notes, setNotes] = useState(customer?.notes || '')
  const [error, setError] = useState('')

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!name.trim()) {
      setError('Customer name is required.')
      return
    }
    const parsedLimit = Number(creditLimit)
    if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
      setError('Enter a valid credit limit (0 or more).')
      return
    }
    onSave({
      id: customer?.id,
      name: name.trim(),
      businessName: businessName.trim(),
      phone: phone.trim(),
      creditLimit: Math.round(parsedLimit),
      notes: notes.trim(),
    })
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="customer-modal-title" className="modal-title">
            <UserPlus size={18} color="var(--accent-icon)" aria-hidden="true" />
            {customer ? 'Edit Customer' : 'Add Customer'}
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
            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label" htmlFor="cust-name">
                  Customer Name *
                </label>
                <input
                  id="cust-name"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Ramesh"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cust-biz">
                  Shop / Business Name
                </label>
                <input
                  id="cust-biz"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Ramesh General Traders"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cust-phone">
                  Phone Number
                </label>
                <input
                  id="cust-phone"
                  type="text"
                  className="form-input"
                  placeholder="+91 98..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="cust-limit">
                  Credit Limit (₹)
                </label>
                <input
                  id="cust-limit"
                  type="number"
                  min="0"
                  step="100"
                  className="form-input"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                />
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="cust-notes">
                  Account Notes
                </label>
                <textarea
                  id="cust-notes"
                  className="form-textarea"
                  placeholder="Settlement cycle, billing preferences..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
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
              {customer ? 'Save Customer' : 'Create Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
