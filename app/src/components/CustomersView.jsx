import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  Check,
  Copy,
  FileText,
  Link2,
  Lock,
  Pencil,
  Phone,
  Plus,
  Scale,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  buildCustomerReminderText,
  sortTransactionsNewestFirst,
} from '../utils/calculations'
import {
  formatCurrency,
  formatDateShort,
  getInitials,
} from '../utils/format'
import StatusBadge from './StatusBadge'

export default function CustomersView({
  customerStats,
  transactions,
  selectedCustomerId,
  onSelectCustomer,
  onAddCustomer,
  onEditCustomer,
  onDeleteCustomer,
  onQuickAddForCustomer,
  onOpenAdjustment,
  onOpenReceipt,
  onOpenLinkedCorrection,
  onEditTransaction,
  onCopySuccess,
}) {
  const [search, setSearch] = useState('')
  const [copiedId, setCopiedId] = useState(null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return customerStats.list
    return customerStats.list.filter(({ customer }) => {
      return (
        customer.name.toLowerCase().includes(q) ||
        (customer.businessName || '').toLowerCase().includes(q) ||
        (customer.phone || '').toLowerCase().includes(q)
      )
    })
  }, [customerStats, search])

  const selectedStat = selectedCustomerId
    ? customerStats.byId.get(selectedCustomerId)
    : null

  const selectedTransactions = useMemo(() => {
    if (!selectedCustomerId) return []
    return sortTransactionsNewestFirst(
      transactions.filter((tx) => tx.customerId === selectedCustomerId),
    )
  }, [selectedCustomerId, transactions])

  const handleCopyReminder = async (stat) => {
    const text = buildCustomerReminderText(stat)
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(stat.customer.id)
      onCopySuccess(`Reminder copied for ${stat.customer.name}`)
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      onCopySuccess('Copy unavailable in this browser context — select text manually.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div className="search-box" style={{ maxWidth: '340px' }}>
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="form-input"
            placeholder="Search customers by name or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <button type="button" className="btn btn-primary" onClick={onAddCustomer}>
          <UserPlus size={16} aria-hidden="true" />
          Add Customer
        </button>
      </div>

      {/* Customer Cards Grid */}
      {filtered.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <span className="empty-state-icon">
              <Users size={22} aria-hidden="true" />
            </span>
            <h3>
              {customerStats.list.length === 0
                ? 'No customers yet'
                : 'No customers match your search'}
            </h3>
            <p>
              {customerStats.list.length === 0
                ? 'Add a customer profile to start tracking credit limits, sales, and settlements.'
                : 'Try searching with a different name or phone number.'}
            </p>
            {customerStats.list.length === 0 ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={onAddCustomer}>
                <UserPlus size={14} aria-hidden="true" />
                Add First Customer
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="customers-grid">
          {filtered.map((stat) => {
            const { customer } = stat
            const isSelected = customer.id === selectedCustomerId
            const fillClass =
              stat.limitUtilization >= 85
                ? 'danger'
                : stat.limitUtilization >= 60
                  ? 'warn'
                  : ''

            return (
              <article
                key={customer.id}
                className={`customer-card ${isSelected ? 'selected' : ''}`}
              >
                <div className="customer-card-head">
                  <div className="customer-card-id">
                    <div className="avatar lg" aria-hidden="true">
                      {getInitials(customer.name)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="customer-card-name">
                        <span>{customer.name}</span>
                        {customer.isDemo ? <span className="demo-tag">Demo</span> : null}
                      </div>
                      <div className="customer-card-biz">
                        {customer.businessName || 'Customer Account'}
                      </div>
                      {customer.phone ? (
                        <div
                          className="customer-card-biz"
                          style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}
                        >
                          <Phone size={12} aria-hidden="true" />
                          {customer.phone}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit customer"
                      aria-label={`Edit ${customer.name}`}
                      onClick={() => onEditCustomer(customer)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Delete customer"
                      aria-label={`Delete ${customer.name}`}
                      onClick={() => onDeleteCustomer(stat)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="customer-card-balance-box">
                  <div className="customer-card-balance-label">
                    <span>Outstanding Credit</span>
                    {stat.disputedAmount > 0 ? (
                      <span className="inline-alert-pill">
                        {formatCurrency(stat.disputedAmount)} disputed
                      </span>
                    ) : null}
                  </div>
                  <div
                    className={`customer-card-balance-value ${
                      stat.outstandingCredit === 0 ? 'settled' : ''
                    }`}
                  >
                    {formatCurrency(stat.outstandingCredit)}
                  </div>
                  {customer.creditLimit > 0 ? (
                    <>
                      <div className="progress-track">
                        <div
                          className={`progress-fill ${fillClass}`}
                          style={{ width: `${stat.limitUtilization}%` }}
                        />
                      </div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--text-muted)',
                          marginTop: '4px',
                        }}
                      >
                        {stat.limitUtilization}% of {formatCurrency(customer.creditLimit)} limit
                      </div>
                    </>
                  ) : null}
                </div>

                <div className="customer-stats-row">
                  <div className="customer-mini-stat">
                    <span>Total Sales</span>
                    <strong>{formatCurrency(stat.totalSales)}</strong>
                  </div>
                  <div className="customer-mini-stat">
                    <span>Payments Received</span>
                    <strong style={{ color: 'var(--positive-text)' }}>
                      {formatCurrency(stat.paymentsReceived)}
                    </strong>
                  </div>
                  <div className="customer-mini-stat">
                    <span>Transactions</span>
                    <strong>{stat.transactionCount}</strong>
                  </div>
                  <div className="customer-mini-stat">
                    <span>Last Activity</span>
                    <strong>{formatDateShort(stat.lastDate)}</strong>
                  </div>
                </div>

                <div className="customer-card-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onQuickAddForCustomer(customer.id, 'payment')}
                  >
                    <ArrowDownLeft size={14} aria-hidden="true" />
                    Payment
                  </button>
                  <button
                    type="button"
                    className="btn btn-blue-soft btn-sm"
                    onClick={() => onQuickAddForCustomer(customer.id, 'sale')}
                  >
                    <Plus size={14} aria-hidden="true" />
                    Sale
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenAdjustment(stat)}
                  >
                    <Scale size={14} aria-hidden="true" />
                    Adjust
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ marginLeft: 'auto' }}
                    onClick={() =>
                      onSelectCustomer(isSelected ? null : customer.id)
                    }
                  >
                    {isSelected ? 'Hide Statement' : 'Statement'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Selected Customer Statement Panel */}
      {selectedStat ? (
        <section className="card" aria-label={`${selectedStat.customer.name} statement`}>
          <div className="card-header">
            <div>
              <h2 className="card-title">
                {selectedStat.customer.name} — Account Statement
                {selectedStat.customer.isDemo ? (
                  <span className="demo-tag">Demo</span>
                ) : null}
              </h2>
              <p className="card-subtitle">
                {selectedStat.customer.notes || 'Complete transaction history and balance reminder'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-blue-soft btn-sm"
                onClick={() => handleCopyReminder(selectedStat)}
              >
                {copiedId === selectedStat.customer.id ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                {copiedId === selectedStat.customer.id ? 'Copied!' : 'Copy Reminder'}
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close statement"
                onClick={() => onSelectCustomer(null)}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="summary-strip" style={{ borderRadius: '10px', border: '1px solid var(--border-light)' }}>
              <div className="summary-item">
                <span>Outstanding Balance</span>
                <strong style={{ color: 'var(--accent-text)' }}>
                  {formatCurrency(selectedStat.outstandingCredit)}
                </strong>
              </div>
              <div className="summary-item">
                <span>Total Sales</span>
                <strong>{formatCurrency(selectedStat.totalSales)}</strong>
              </div>
              <div className="summary-item">
                <span>Payments Received</span>
                <strong style={{ color: 'var(--positive-text)' }}>
                  {formatCurrency(selectedStat.paymentsReceived)}
                </strong>
              </div>
              <div className="summary-item">
                <span>Net Adjustments</span>
                <strong>{formatCurrency(selectedStat.adjustmentsNet)}</strong>
              </div>
            </div>

            {selectedTransactions.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px' }}>
                <p>No transactions recorded for {selectedStat.customer.name} yet.</p>
              </div>
            ) : (
              <div className="table-wrap" style={{ border: '1px solid var(--border-light)', borderRadius: '10px' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reference / Item / Note</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th className="text-right">Amount</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTransactions.map((tx) => {
                      const isDisputed = tx.status === 'Disputed'
                      const itemMeta =
                        tx.item && tx.quantity
                          ? `${tx.quantity} ${tx.unit || 'pcs'} ${tx.item}`
                          : tx.item || ''
                      return (
                        <tr key={tx.id}>
                          <td>{formatDateShort(tx.date)}</td>
                          <td>
                            <div className="cell-primary" style={{ flexWrap: 'wrap' }}>
                              <span>{tx.reference || tx.type}</span>
                              {tx.linkedReceiptId ? (
                                <span className="link-tag">
                                  <Link2 size={11} aria-hidden="true" />
                                  Linked
                                </span>
                              ) : null}
                              {isDisputed ? (
                                <span className="locked-pill">
                                  <Lock size={11} aria-hidden="true" />
                                  Locked
                                </span>
                              ) : null}
                            </div>
                            <div className="cell-secondary">
                              {itemMeta ? `${itemMeta} · ` : ''}
                              {tx.description || tx.paymentMethod || '—'}
                            </div>
                          </td>
                          <td>
                            <span className={`type-badge ${tx.type}`}>{tx.type}</span>
                          </td>
                          <td>
                            <StatusBadge status={tx.status} />
                          </td>
                          <td
                            className={`text-right amount-cell ${
                              tx.type === 'payment' ||
                              (tx.type === 'adjustment' &&
                                tx.adjustmentDirection === 'decrease')
                                ? 'payment'
                                : 'sale'
                            }`}
                          >
                            {tx.type === 'payment' ||
                            (tx.type === 'adjustment' &&
                              tx.adjustmentDirection === 'decrease')
                              ? '−'
                              : ''}
                            {formatCurrency(tx.amount)}
                          </td>
                          <td className="text-right">
                            <div className="row-actions">
                              <button
                                type="button"
                                className="icon-btn"
                                title="Open digital receipt & verify"
                                aria-label="Open digital receipt"
                                onClick={() => onOpenReceipt(tx)}
                              >
                                <FileText size={15} />
                              </button>
                              {isDisputed ? (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Record linked correction"
                                  aria-label="Record linked correction"
                                  onClick={() => onOpenLinkedCorrection(tx)}
                                >
                                  <Scale size={15} />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  aria-label="Edit transaction"
                                  onClick={() => onEditTransaction(tx)}
                                >
                                  <Pencil size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div>
              <div className="form-label" style={{ marginBottom: '6px' }}>
                Ready-to-share Payment Reminder
              </div>
              <div className="reminder-box">{buildCustomerReminderText(selectedStat)}</div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  )
}
