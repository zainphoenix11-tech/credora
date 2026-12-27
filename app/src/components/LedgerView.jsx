import { useMemo, useState } from 'react'
import {
  Calendar,
  Download,
  FileText,
  History,
  Link2,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Scale,
  Search,
  Trash2,
} from 'lucide-react'
import {
  computeCustomerStats,
  computeRunningBalancesByTransactionId,
  sortTransactionsNewestFirst,
  TRANSACTION_STATUSES,
} from '../utils/calculations'
import {
  downloadTransactionsCSV,
  formatCurrency,
  formatDateShort,
  formatTimestamp,
  getTodayISO,
} from '../utils/format'

const FILTER_STATUSES = ['All', ...TRANSACTION_STATUSES]

export default function LedgerView({
  customers,
  transactions,
  auditEntries,
  customerMap,
  initialStatusFilter = 'All',
  initialTab = 'transactions',
  onTabChange,
  onStatusFilterChange,
  onQuickStatusUpdate,
  onEditTransaction,
  onDeleteTransaction,
  onOpenReceipt,
  onOpenLinkedCorrection,
  onAddNew,
}) {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [customerFilter, setCustomerFilter] = useState('All')
  const [datePreset, setDatePreset] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [sortOrder, setSortOrder] = useState('newest')

  const runningBalances = useMemo(
    () => computeRunningBalancesByTransactionId(transactions),
    [transactions],
  )

  const customerStatsById = useMemo(
    () => computeCustomerStats(customers, transactions).byId,
    [customers, transactions],
  )

  const selectedCustomerStat =
    customerFilter !== 'All' ? customerStatsById.get(customerFilter) : null

  const hasActiveFilters =
    search.trim() !== '' ||
    initialStatusFilter !== 'All' ||
    typeFilter !== 'All' ||
    customerFilter !== 'All' ||
    datePreset !== 'all' ||
    dateFrom !== '' ||
    dateTo !== ''

  const handleDatePresetChange = (preset) => {
    setDatePreset(preset)
    if (preset === 'all') {
      setDateFrom('')
      setDateTo('')
    } else if (preset === 'today') {
      const today = getTodayISO(0)
      setDateFrom(today)
      setDateTo(today)
    } else if (preset === '7d') {
      setDateFrom(getTodayISO(-6))
      setDateTo(getTodayISO(0))
    } else if (preset === '30d') {
      setDateFrom(getTodayISO(-29))
      setDateTo(getTodayISO(0))
    }
  }

  const handleResetFilters = () => {
    setSearch('')
    setTypeFilter('All')
    setCustomerFilter('All')
    setDatePreset('all')
    setDateFrom('')
    setDateTo('')
    onStatusFilterChange('All')
  }

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = transactions.filter((tx) => {
      if (initialStatusFilter !== 'All' && tx.status !== initialStatusFilter) {
        return false
      }
      if (typeFilter !== 'All' && tx.type !== typeFilter) {
        return false
      }
      if (customerFilter !== 'All' && tx.customerId !== customerFilter) {
        return false
      }
      if (dateFrom && (tx.date || '') < dateFrom) {
        return false
      }
      if (dateTo && (tx.date || '') > dateTo) {
        return false
      }
      if (q) {
        const custName = (customerMap.get(tx.customerId)?.name || '').toLowerCase()
        const ref = (tx.reference || '').toLowerCase()
        const desc = (tx.description || '').toLowerCase()
        const item = (tx.item || '').toLowerCase()
        const method = (tx.paymentMethod || '').toLowerCase()
        return (
          custName.includes(q) ||
          ref.includes(q) ||
          desc.includes(q) ||
          item.includes(q) ||
          method.includes(q) ||
          tx.status.toLowerCase().includes(q)
        )
      }
      return true
    })

    const sorted = sortTransactionsNewestFirst(list)
    if (sortOrder === 'oldest') return sorted.reverse()
    if (sortOrder === 'highest') {
      return [...list].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))
    }
    return sorted
  }, [
    transactions,
    initialStatusFilter,
    typeFilter,
    customerFilter,
    dateFrom,
    dateTo,
    search,
    customerMap,
    sortOrder,
  ])

  const filteredTotals = useMemo(() => {
    let sales = 0
    let payments = 0
    let disputed = 0
    for (const tx of filteredTransactions) {
      const amount = Math.max(0, Number(tx.amount) || 0)
      if (tx.type === 'sale') sales += amount
      if (tx.type === 'payment') payments += amount
      if (tx.status === 'Disputed') disputed += amount
    }
    return {
      count: filteredTransactions.length,
      sales,
      payments,
      disputed,
    }
  }, [filteredTransactions])

  const filteredAudits = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return auditEntries
    return auditEntries.filter((entry) => {
      return (
        (entry.action || '').toLowerCase().includes(q) ||
        (entry.summary || '').toLowerCase().includes(q) ||
        (entry.reason || '').toLowerCase().includes(q) ||
        (entry.after || '').toLowerCase().includes(q)
      )
    })
  }, [auditEntries, search])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Sub-navigation & Export */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div className="tabs-bar" role="tablist" aria-label="Ledger view">
          <button
            type="button"
            role="tab"
            aria-selected={initialTab === 'transactions'}
            className={`tab-btn ${initialTab === 'transactions' ? 'active' : ''}`}
            onClick={() => onTabChange('transactions')}
          >
            <ReceiptText size={15} aria-hidden="true" />
            Customer Ledger ({transactions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={initialTab === 'audit'}
            className={`tab-btn ${initialTab === 'audit' ? 'active' : ''}`}
            onClick={() => onTabChange('audit')}
          >
            <History size={15} aria-hidden="true" />
            Audit &amp; Adjustments ({auditEntries.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {initialTab === 'transactions' ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={filteredTransactions.length === 0}
              onClick={() => downloadTransactionsCSV(filteredTransactions, customerMap)}
            >
              <Download size={14} aria-hidden="true" />
              Export CSV
            </button>
          ) : null}
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddNew}>
            <Plus size={14} aria-hidden="true" />
            Add Transaction
          </button>
        </div>
      </div>

      {initialTab === 'transactions' ? (
        <section className="card">
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className="form-input"
                placeholder="Search customer, item, ref #, note, method..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '150px' }}
              aria-label="Filter by customer"
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
            >
              <option value="All">All customers</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '125px' }}
              aria-label="Filter by entry type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="All">All types</option>
              <option value="sale">Sales</option>
              <option value="payment">Payments</option>
              <option value="adjustment">Adjustments</option>
            </select>

            <select
              className="form-select"
              style={{ width: 'auto', minWidth: '130px' }}
              aria-label="Sort transactions"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="highest">Highest amount</option>
            </select>

            {/* Date Filter Row */}
            <div className="date-filter-group" style={{ width: '100%' }}>
              <Calendar size={15} color="var(--text-muted)" aria-hidden="true" />
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: '132px', padding: '6px 10px', fontSize: '0.82rem' }}
                aria-label="Date range preset"
                value={datePreset}
                onChange={(e) => handleDatePresetChange(e.target.value)}
              >
                <option value="all">All dates</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="custom">Custom range</option>
              </select>

              <input
                type="date"
                className="form-input"
                style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
                aria-label="From date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value)
                  setDatePreset('custom')
                }}
              />
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>to</span>
              <input
                type="date"
                className="form-input"
                style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
                aria-label="To date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value)
                  setDatePreset('custom')
                }}
              />

              {hasActiveFilters ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Reset Filters
                </button>
              ) : null}
            </div>

            <div className="filter-pills" style={{ width: '100%' }}>
              {FILTER_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`pill-btn ${initialStatusFilter === st ? 'active' : ''}`}
                  onClick={() => onStatusFilterChange(st)}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Live Selected Customer Balance Banner */}
          {selectedCustomerStat ? (
            <div className="ledger-customer-banner" role="status">
              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--accent-text-strong)' }}>
                  {selectedCustomerStat.customer.name} — Live Account Balance
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {selectedCustomerStat.customer.businessName ||
                    selectedCustomerStat.customer.phone ||
                    'Auto-recalculated from all saved ledger entries'}
                </div>
              </div>
              <div className="ledger-customer-banner-stats">
                <div>
                  <span>Total Sales</span>
                  <strong>{formatCurrency(selectedCustomerStat.totalSales)}</strong>
                </div>
                <div>
                  <span>Payments</span>
                  <strong style={{ color: 'var(--positive-text)' }}>
                    {formatCurrency(selectedCustomerStat.paymentsReceived)}
                  </strong>
                </div>
                <div>
                  <span>Disputed</span>
                  <strong
                    style={{
                      color:
                        selectedCustomerStat.disputedAmount > 0
                          ? 'var(--danger-text)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {formatCurrency(selectedCustomerStat.disputedAmount)}
                  </strong>
                </div>
                <div>
                  <span>Live Balance</span>
                  <strong style={{ color: 'var(--accent-text)' }}>
                    {formatCurrency(selectedCustomerStat.outstandingCredit)}
                  </strong>
                </div>
              </div>
            </div>
          ) : null}

          <div className="summary-strip">
            <div className="summary-item">
              <span>Matching Entries</span>
              <strong>{filteredTotals.count}</strong>
            </div>
            <div className="summary-item">
              <span>Sales (Filtered)</span>
              <strong>{formatCurrency(filteredTotals.sales)}</strong>
            </div>
            <div className="summary-item">
              <span>Payments (Filtered)</span>
              <strong style={{ color: 'var(--positive-text)' }}>
                {formatCurrency(filteredTotals.payments)}
              </strong>
            </div>
            <div className="summary-item">
              <span>Disputed (Filtered)</span>
              <strong style={{ color: filteredTotals.disputed > 0 ? 'var(--danger-text)' : undefined }}>
                {formatCurrency(filteredTotals.disputed)}
              </strong>
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">
                <ReceiptText size={22} aria-hidden="true" />
              </span>
              <h3>No matching transactions</h3>
              <p>
                {transactions.length === 0
                  ? 'Your ledger is empty. Add a transaction to begin.'
                  : 'Try adjusting your search, date range, or status filters.'}
              </p>
              {transactions.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleResetFilters}
                >
                  Reset Filters
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onAddNew}
                >
                  <Plus size={14} aria-hidden="true" />
                  Add Transaction
                </button>
              )}
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Customer &amp; Details</th>
                    <th>Type</th>
                    <th>Status (Quick Edit)</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Running Balance</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => {
                    const customer = customerMap.get(tx.customerId)
                    const running = runningBalances.get(tx.id) ?? 0
                    const displayRunning = Math.max(0, running)
                    const isDisputed = tx.status === 'Disputed'
                    const itemMeta =
                      tx.item && tx.quantity
                        ? `${tx.quantity} ${tx.unit || 'pcs'} ${tx.item}`
                        : tx.item || ''

                    return (
                      <tr key={tx.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div className="cell-primary">{formatDateShort(tx.date)}</div>
                          <div className="cell-secondary">{tx.date}</div>
                        </td>
                        <td>
                          <div className="cell-primary" style={{ flexWrap: 'wrap' }}>
                            <span>{customer?.name || 'Unknown'}</span>
                            {tx.reference ? (
                              <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                                #{tx.reference}
                              </span>
                            ) : null}
                            {tx.isDemo ? <span className="demo-tag">Demo</span> : null}
                            {tx.linkedReceiptId ? (
                              <span className="link-tag" title={`Linked to ${tx.linkedReceiptId}`}>
                                <Link2 size={11} aria-hidden="true" />
                                Linked
                              </span>
                            ) : null}
                            {isDisputed ? (
                              <span className="locked-pill" title="Append-only dispute protection">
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
                          <span className={`type-badge ${tx.type}`}>
                            {tx.type === 'adjustment'
                              ? tx.adjustmentDirection === 'decrease'
                                ? 'Adj (−)'
                                : 'Adj (+)'
                              : tx.type}
                          </span>
                        </td>
                        <td>
                          {isDisputed ? (
                            <span
                              className="locked-pill"
                              title="Disputed entries cannot be overwritten. Use Linked Correction."
                            >
                              <Lock size={11} aria-hidden="true" />
                              Disputed
                            </span>
                          ) : (
                            <select
                              className={`status-select-inline ${tx.status.toLowerCase()}`}
                              aria-label={`Change status for ${customer?.name || 'entry'}`}
                              value={tx.status}
                              onChange={(e) => onQuickStatusUpdate(tx.id, e.target.value)}
                            >
                              {TRANSACTION_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          )}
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
                        <td
                          className={`text-right running-bal-cell ${
                            displayRunning === 0 ? 'settled' : ''
                          }`}
                          title={`Live balance for ${customer?.name || 'customer'} after this entry`}
                        >
                          {formatCurrency(displayRunning)}
                        </td>
                        <td className="text-right">
                          <div className="row-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              title="View Credora digital receipt"
                              aria-label="View digital receipt"
                              onClick={() => onOpenReceipt(tx)}
                            >
                              <FileText size={15} />
                            </button>
                            {isDisputed ? (
                              <button
                                type="button"
                                className="icon-btn"
                                title="Record linked correction (original stays locked)"
                                aria-label="Record linked correction"
                                onClick={() => onOpenLinkedCorrection(tx)}
                              >
                                <Scale size={15} />
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Edit entry"
                                  aria-label="Edit entry"
                                  onClick={() => onEditTransaction(tx)}
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  type="button"
                                  className="icon-btn danger"
                                  title="Delete entry"
                                  aria-label="Delete entry"
                                  onClick={() => onDeleteTransaction(tx)}
                                >
                                  <Trash2 size={15} />
                                </button>
                              </>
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
        </section>
      ) : (
        <section className="card">
          <div className="filter-bar">
            <div className="search-box">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className="form-input"
                placeholder="Search audit events, reasons, overrides, before/after..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {filteredAudits.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">
                <History size={22} aria-hidden="true" />
              </span>
              <h3>No audit entries found</h3>
              <p>
                Every add, edit, status change, safety override, adjustment, delete, and
                demo reset is logged here for full traceability.
              </p>
            </div>
          ) : (
            <div className="audit-list">
              {filteredAudits.map((entry) => (
                <div key={entry.id} className="audit-item">
                  <div className="audit-icon">
                    <History size={15} aria-hidden="true" />
                  </div>
                  <div className="audit-content">
                    <div className="audit-head">
                      <span
                        className="audit-action"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        {entry.action}
                        {entry.isDemo ? <span className="demo-tag">Demo</span> : null}
                      </span>
                      <span className="audit-time">
                        {formatTimestamp(entry.timestamp)}
                      </span>
                    </div>
                    <p className="audit-summary">{entry.summary}</p>
                    <div className="audit-meta">
                      {entry.before ? (
                        <span className="diff-chip">Before: {entry.before}</span>
                      ) : null}
                      {entry.after ? (
                        <span className="diff-chip after">After: {entry.after}</span>
                      ) : null}
                      {entry.reason ? (
                        <span className="diff-chip">Note: {entry.reason}</span>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
