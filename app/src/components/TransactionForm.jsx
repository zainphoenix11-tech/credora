import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react'
import {
  computeCustomerStats,
  computeTransactionBalanceImpact,
  PAYMENT_METHODS,
} from '../utils/calculations'
import { formatCurrency, getTodayISO } from '../utils/format'
import { runTransactionSafetyChecks } from '../utils/safetyChecker'
import SafetyCheckModal from './SafetyCheckModal'

const STATUS_OPTIONS = [
  { value: 'Paid', label: 'Paid', Icon: CheckCircle2 },
  { value: 'Confirmed', label: 'Confirmed', Icon: ShieldCheck },
  { value: 'Credit', label: 'Credit', Icon: Clock },
  { value: 'Disputed', label: 'Disputed', Icon: AlertTriangle },
]

const UNIT_OPTIONS = ['kg', 'g', 'litre', 'ml', 'packet', 'bag', 'box', 'bottle', 'dozen', 'pcs']

export default function TransactionForm({
  customers,
  transactions,
  initialTransaction = null,
  defaultCustomerId = '',
  defaultType = 'sale',
  submitLabel,
  onSubmit,
  onQuickCreateCustomer,
  onCancel,
}) {
  const isEditing = Boolean(initialTransaction)
  const [type, setType] = useState(
    initialTransaction?.type === 'payment' ? 'payment' : defaultType,
  )
  const [customerId, setCustomerId] = useState(
    initialTransaction?.customerId || defaultCustomerId || customers[0]?.id || '',
  )
  const [item, setItem] = useState(initialTransaction?.item || '')
  const [quantity, setQuantity] = useState(
    initialTransaction?.quantity != null ? String(initialTransaction.quantity) : '',
  )
  const [unit, setUnit] = useState(initialTransaction?.unit || 'kg')
  const [unitPrice, setUnitPrice] = useState(
    initialTransaction?.unitPrice != null ? String(initialTransaction.unitPrice) : '',
  )
  const [amount, setAmount] = useState(
    initialTransaction ? String(initialTransaction.amount) : '',
  )
  const [date, setDate] = useState(initialTransaction?.date || getTodayISO())
  const [status, setStatus] = useState(
    initialTransaction?.status || (defaultType === 'payment' ? 'Confirmed' : 'Credit'),
  )
  const [paymentMethod, setPaymentMethod] = useState(
    initialTransaction?.paymentMethod || (defaultType === 'payment' ? 'UPI' : 'Pending'),
  )
  const [reference, setReference] = useState(initialTransaction?.reference || '')
  const [description, setDescription] = useState(initialTransaction?.description || '')
  const [adjustmentReason, setAdjustmentReason] = useState('')
  const [error, setError] = useState('')

  // Safety Checker modal state
  const [safetyModal, setSafetyModal] = useState(null)

  // Inline quick-add customer state when user wants to add a customer on the fly
  const [showQuickAdd, setShowQuickAdd] = useState(customers.length === 0)
  const [quickName, setQuickName] = useState('')
  const [quickPhone, setQuickPhone] = useState('')

  const customerStats = useMemo(
    () => computeCustomerStats(customers, transactions).byId,
    [customers, transactions],
  )

  const activeCustomerStat = customerId ? customerStats.get(customerId) : null
  const parsedAmount = Number(amount) || 0
  const effectiveType = initialTransaction?.type === 'adjustment' ? 'adjustment' : type

  const balancePreview = useMemo(() => {
    const draft = {
      type: effectiveType,
      adjustmentDirection: initialTransaction?.adjustmentDirection,
      status,
      amount: parsedAmount,
    }
    const draftImpact = computeTransactionBalanceImpact(draft)
    const currentBalance = activeCustomerStat?.outstandingCredit || 0
    const rawCurrent = activeCustomerStat?.rawBalance || 0

    if (isEditing && initialTransaction) {
      const oldImpact = computeTransactionBalanceImpact(initialTransaction)
      const projectedRaw = rawCurrent - oldImpact + draftImpact
      return {
        currentBalance,
        impact: draftImpact - oldImpact,
        projectedBalance: Math.max(0, projectedRaw),
        projectedAdvance: projectedRaw < 0 ? Math.abs(projectedRaw) : 0,
      }
    }

    const projectedRaw = rawCurrent + draftImpact
    return {
      currentBalance,
      impact: draftImpact,
      projectedBalance: Math.max(0, projectedRaw),
      projectedAdvance: projectedRaw < 0 ? Math.abs(projectedRaw) : 0,
    }
  }, [activeCustomerStat, effectiveType, initialTransaction, isEditing, parsedAmount, status])

  const handleTypeChange = (nextType) => {
    setType(nextType)
    if (!isEditing) {
      if (nextType === 'payment') {
        setStatus('Confirmed')
        if (paymentMethod === 'Pending') setPaymentMethod('UPI')
      } else {
        setStatus('Credit')
        setPaymentMethod('Pending')
      }
    }
  }

  const handleStatusChange = (nextStatus) => {
    setStatus(nextStatus)
    if (nextStatus === 'Credit' || nextStatus === 'Disputed') {
      if (!isEditing) setPaymentMethod('Pending')
    } else if (paymentMethod === 'Pending') {
      setPaymentMethod('UPI')
    }
  }

  const handleQuickCreate = () => {
    const trimmed = quickName.trim()
    if (!trimmed) {
      setError('Enter a customer name before adding.')
      return
    }
    const created = onQuickCreateCustomer({
      name: trimmed,
      phone: quickPhone.trim(),
      businessName: '',
      creditLimit: 10000,
      notes: '',
    })
    if (created) {
      setCustomerId(created.id)
      setQuickName('')
      setQuickPhone('')
      setShowQuickAdd(false)
      setError('')
    }
  }

  const buildPayload = (safetyWarnings = []) => ({
    id: initialTransaction?.id,
    customerId,
    type: effectiveType,
    adjustmentDirection: initialTransaction?.adjustmentDirection,
    item: item.trim(),
    quantity: quantity !== '' ? Number(quantity) : null,
    unit: quantity !== '' ? unit : null,
    unitPrice: unitPrice !== '' ? Number(unitPrice) : null,
    amount: Math.round(parsedAmount * 100) / 100,
    date,
    status,
    paymentMethod,
    reference: reference.trim(),
    description: description.trim(),
    adjustmentReason: adjustmentReason.trim(),
    safetyWarnings,
  })

  const commitSave = (safetyWarnings = []) => {
    onSubmit(buildPayload(safetyWarnings))
    setSafetyModal(null)
    if (!isEditing) {
      setItem('')
      setQuantity('')
      setUnitPrice('')
      setAmount('')
      setReference('')
      setDescription('')
      setAdjustmentReason('')
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!date) {
      setError('Choose a transaction date.')
      return
    }
    setError('')

    const draftForCheck = {
      customerId,
      type: effectiveType,
      item: item.trim(),
      quantity,
      unit,
      unitPrice,
      amount,
      date,
      status,
    }
    const report = runTransactionSafetyChecks(draftForCheck, transactions, {
      excludeId: initialTransaction?.id || null,
      customerName: activeCustomerStat?.customer.name || '',
    })

    if (!report.ok) {
      setSafetyModal({
        report,
        draftSummary: {
          customerName: activeCustomerStat?.customer.name || '',
          amount,
          status,
          item: item.trim(),
        },
      })
      return
    }

    commitSave([])
  }

  const liveMathNote = useMemo(() => {
    const q = Number(quantity)
    const up = Number(unitPrice)
    const tot = Number(amount)
    if (quantity !== '' && unitPrice !== '' && q > 0 && up > 0) {
      const expected = Math.round(q * up * 100) / 100
      if (amount !== '' && tot > 0 && Math.abs(tot - expected) > 0.05) {
        return {
          mismatch: true,
          text: `${q} × ${formatCurrency(up)} = ${formatCurrency(expected)} (differs from entered Total ${formatCurrency(tot)})`,
          expected,
        }
      }
      return {
        mismatch: false,
        text: `${q} ${unit} × ${formatCurrency(up)} = ${formatCurrency(expected)}`,
        expected,
      }
    }
    return null
  }, [quantity, unitPrice, amount, unit])

  return (
    <>
      <form onSubmit={handleSubmit} className="form-layout" noValidate>
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {isEditing ? 'Edit Ledger Entry' : 'Transaction Details'}
              </h2>
              <p className="card-subtitle">
                {isEditing
                  ? 'Safety checks run before saving; changes are logged automatically.'
                  : 'Safety checks catch missing items, duplicates, and math mismatches.'}
              </p>
            </div>
          </div>
          <div className="card-body">
            <div className="form-grid">
              {effectiveType !== 'adjustment' ? (
                <div className="form-field full">
                  <span className="form-label">Entry Type</span>
                  <div className="segmented-control" role="group" aria-label="Entry type">
                    <button
                      type="button"
                      className={`segmented-btn ${type === 'sale' ? 'active' : ''}`}
                      onClick={() => handleTypeChange('sale')}
                    >
                      <ArrowUpRight size={16} aria-hidden="true" />
                      Sale / Invoice
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${type === 'payment' ? 'active payment-mode' : ''}`}
                      onClick={() => handleTypeChange('payment')}
                    >
                      <ArrowDownLeft size={16} aria-hidden="true" />
                      Payment Received
                    </button>
                  </div>
                </div>
              ) : (
                <div className="form-field full">
                  <span className="type-badge adjustment">
                    Balance Adjustment (
                    {initialTransaction.adjustmentDirection === 'decrease'
                      ? 'Credit Note −'
                      : 'Debit Note +'}
                    )
                  </span>
                </div>
              )}

              <div className="form-field full">
                <div className="form-label">
                  <label htmlFor="tx-customer">Customer</label>
                  {onQuickCreateCustomer && !isEditing ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 6px' }}
                      onClick={() => setShowQuickAdd((prev) => !prev)}
                    >
                      <UserPlus size={14} aria-hidden="true" />
                      {showQuickAdd ? 'Hide quick add' : 'New customer'}
                    </button>
                  ) : null}
                </div>

                {customers.length > 0 ? (
                  <select
                    id="tx-customer"
                    className="form-select"
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                  >
                    <option value="">Select customer...</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                        {customer.businessName ? ` — ${customer.businessName}` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="form-hint">No customers yet. Add your first customer below.</div>
                )}

                {showQuickAdd && onQuickCreateCustomer && !isEditing ? (
                  <div className="inline-quick-add">
                    <div className="form-field">
                      <label className="form-label" htmlFor="quick-cust-name">
                        Customer Name
                      </label>
                      <input
                        id="quick-cust-name"
                        type="text"
                        className="form-input"
                        placeholder="e.g. Suresh"
                        value={quickName}
                        onChange={(e) => setQuickName(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="quick-cust-phone">
                        Phone (optional)
                      </label>
                      <input
                        id="quick-cust-phone"
                        type="text"
                        className="form-input"
                        placeholder="+91 98..."
                        value={quickPhone}
                        onChange={(e) => setQuickPhone(e.target.value)}
                      />
                    </div>
                    <div
                      className="form-field full"
                      style={{ flexDirection: 'row', justifyContent: 'flex-end' }}
                    >
                      <button
                        type="button"
                        className="btn btn-blue-soft btn-sm"
                        onClick={handleQuickCreate}
                      >
                        <UserPlus size={14} aria-hidden="true" />
                        Add &amp; Select Customer
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {effectiveType === 'sale' ? (
                <>
                  <div className="form-field full">
                    <label className="form-label" htmlFor="tx-item">
                      Item Name
                    </label>
                    <input
                      id="tx-item"
                      type="text"
                      dir="auto"
                      className="form-input"
                      placeholder="e.g. rice, cooking oil, sugar"
                      value={item}
                      onChange={(e) => setItem(e.target.value)}
                    />
                  </div>

                  <div className="form-field">
                    <label className="form-label" htmlFor="tx-qty">
                      Quantity (optional)
                    </label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        id="tx-qty"
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        className="form-input"
                        placeholder="e.g. 2"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                      />
                      <select
                        aria-label="Unit"
                        className="form-select"
                        style={{ width: '104px', flexShrink: 0 }}
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                      >
                        {UNIT_OPTIONS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="form-field">
                    <label className="form-label" htmlFor="tx-unit-price">
                      Unit Price (₹/{unit}, optional)
                    </label>
                    <input
                      id="tx-unit-price"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      className="form-input"
                      placeholder="e.g. 120"
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                    />
                  </div>
                </>
              ) : null}

              <div className="form-field">
                <label className="form-label" htmlFor="tx-amount">
                  Total Amount (₹)
                </label>
                <input
                  id="tx-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  className="form-input"
                  style={{ fontWeight: 700 }}
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                {liveMathNote ? (
                  <div
                    className="form-hint"
                    style={{
                      color: liveMathNote.mismatch ? 'var(--warning-text)' : 'var(--positive-text)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{liveMathNote.text}</span>
                    {liveMathNote.mismatch ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '1px 6px', fontSize: '0.73rem', color: 'var(--accent-text)' }}
                        onClick={() => setAmount(String(liveMathNote.expected))}
                      >
                        Use {formatCurrency(liveMathNote.expected)}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="tx-date">
                  Date
                </label>
                <input
                  id="tx-date"
                  type="date"
                  className="form-input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              <div className="form-field full">
                <span className="form-label">Payment Status</span>
                <div className="status-choice-grid" role="group" aria-label="Payment status">
                  {STATUS_OPTIONS.map((opt) => {
                    const Icon = opt.Icon
                    const active = status === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className={`status-choice-btn ${active ? `active ${opt.value.toLowerCase()}` : ''}`}
                        onClick={() => handleStatusChange(opt.value)}
                      >
                        <Icon size={14} aria-hidden="true" />
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="tx-method">
                  Payment Method
                </label>
                <select
                  id="tx-method"
                  className="form-select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="tx-ref">
                  Reference / Bill #
                </label>
                <input
                  id="tx-ref"
                  type="text"
                  className="form-input"
                  placeholder={type === 'payment' ? 'e.g. PAY-312' : 'e.g. INV-1051'}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>

              <div className="form-field full">
                <label className="form-label" htmlFor="tx-desc">
                  Notes / Description
                </label>
                <textarea
                  id="tx-desc"
                  className="form-textarea"
                  placeholder="Order details, UPI reference, or settlement note..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {isEditing ? (
                <div className="form-field full">
                  <label className="form-label" htmlFor="tx-reason">
                    Adjustment / Edit Reason (Audit Log)
                  </label>
                  <input
                    id="tx-reason"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Corrected invoice total after bill check"
                    value={adjustmentReason}
                    onChange={(e) => setAdjustmentReason(e.target.value)}
                  />
                </div>
              ) : null}

              {error ? (
                <div className="form-field full">
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="form-actions">
              {onCancel ? (
                <button type="button" className="btn btn-secondary" onClick={onCancel}>
                  Cancel
                </button>
              ) : null}
              <button type="submit" className="btn btn-primary">
                {submitLabel || (isEditing ? 'Save Changes' : 'Save Transaction')}
              </button>
            </div>
          </div>
        </div>

        {/* Live Balance Impact Preview */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Live Balance Impact</h3>
              <p className="card-subtitle">
                Preview before saving to <code>credora_v1</code>
              </p>
            </div>
          </div>
          <div className="card-body preview-panel">
            <div className="preview-row">
              <span>Customer</span>
              <strong>{activeCustomerStat?.customer.name || 'Not selected'}</strong>
            </div>
            <div className="preview-row">
              <span>Current Outstanding</span>
              <strong>{formatCurrency(balancePreview.currentBalance)}</strong>
            </div>
            <div className="preview-row">
              <span>Entry Amount</span>
              <strong>{formatCurrency(parsedAmount)}</strong>
            </div>
            <div className="preview-row">
              <span>Net Balance Change</span>
              <strong
                style={{
                  color:
                    balancePreview.impact > 0
                      ? 'var(--warning-text)'
                      : balancePreview.impact < 0
                        ? 'var(--positive-text)'
                        : 'var(--text-secondary)',
                }}
              >
                {balancePreview.impact > 0 ? '+' : balancePreview.impact < 0 ? '−' : ''}
                {formatCurrency(Math.abs(balancePreview.impact))}
              </strong>
            </div>
            <hr className="preview-divider" />
            <div className="preview-total">
              <span>Projected Balance</span>
              <strong>{formatCurrency(balancePreview.projectedBalance)}</strong>
            </div>
            {balancePreview.projectedAdvance > 0 ? (
              <div className="storage-pill">
                <span>
                  Customer will have an advance credit of{' '}
                  <strong>{formatCurrency(balancePreview.projectedAdvance)}</strong>.
                </span>
              </div>
            ) : null}
            <p className="form-hint">
              <strong>Safety Check:</strong> Every save checks for missing customer/amount/item,
              likely duplicates within 3 days, and qty × unit price vs total mismatches.
            </p>
          </div>
        </div>
      </form>

      {safetyModal ? (
        <SafetyCheckModal
          report={safetyModal.report}
          draftSummary={safetyModal.draftSummary}
          onEditDetails={() => setSafetyModal(null)}
          onClose={() => setSafetyModal(null)}
          onApproveAnyway={() =>
            commitSave(safetyModal.report.warnings.map((w) => w.title))
          }
        />
      ) : null}
    </>
  )
}
