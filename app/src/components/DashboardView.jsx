import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FileText,
  IndianRupee,
  Lock,
  Pencil,
  Plus,
  ReceiptText,
  Scale,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import {
  formatCurrency,
  formatDateShort,
  formatTimestamp,
} from '../utils/format'
import StatusBadge from './StatusBadge'

export default function DashboardView({
  kpis,
  customerMap,
  auditEntries,
  onNavigate,
  onEditTransaction,
  onDeleteTransaction,
  onOpenReceipt,
  onOpenLinkedCorrection,
  onOpenLedgerStatus,
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Automatic KPI Strip */}
      <section className="kpi-grid" aria-label="Key performance indicators">
        <div className="kpi-card highlight">
          <div className="kpi-top">
            <span className="kpi-label">Today&apos;s Sales</span>
            <span className="kpi-icon">
              <TrendingUp size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value">{formatCurrency(kpis.todaySales)}</div>
          <div className="kpi-meta">
            <span>
              {kpis.todaySalesCount} sale{kpis.todaySalesCount === 1 ? '' : 's'} today
            </span>
            {kpis.todayPayments > 0 ? (
              <span>· {formatCurrency(kpis.todayPayments)} collected</span>
            ) : null}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Outstanding Credit</span>
            <span className="kpi-icon amber">
              <Wallet size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value">{formatCurrency(kpis.totalOutstandingCredit)}</div>
          <div className="kpi-meta">
            <span>
              Across {kpis.customersWithBalance} open account
              {kpis.customersWithBalance === 1 ? '' : 's'}
            </span>
            {kpis.totalDisputed > 0 ? (
              <span className="inline-alert-pill">
                <AlertTriangle size={11} aria-hidden="true" />
                {formatCurrency(kpis.totalDisputed)} disputed
              </span>
            ) : null}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Customers</span>
            <span className="kpi-icon">
              <Users size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value">{kpis.customerCount}</div>
          <div className="kpi-meta">
            <span>
              {kpis.customerCount - kpis.customersWithBalance} settled ·{' '}
              {kpis.customersWithBalance} due
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Recent Transactions</span>
            <span className="kpi-icon emerald">
              <ReceiptText size={18} aria-hidden="true" />
            </span>
          </div>
          <div className="kpi-value">{kpis.totalTransactionCount}</div>
          <div className="kpi-meta">
            <span>
              {kpis.disputedCount > 0
                ? `${kpis.disputedCount} flagged for review`
                : `${formatCurrency(kpis.totalPayments)} total received`}
            </span>
          </div>
        </div>
      </section>

      {/* Recent Transactions (full width) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Transactions</h2>
            <p className="card-subtitle">
              Latest sales, payments, and adjustments — auto-synced
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-blue-soft btn-sm"
              onClick={() => onNavigate('add')}
            >
              <Plus size={14} aria-hidden="true" />
              Add
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('ledger')}
            >
              View Ledger
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        {kpis.recentTransactions.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">
              <ReceiptText size={22} aria-hidden="true" />
            </span>
            <h3>No transactions recorded yet</h3>
            <p>
              Add your first sale or payment to start tracking daily totals and
              customer credit balances.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate('add')}
            >
              <Plus size={14} aria-hidden="true" />
              Add First Transaction
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer / Ref</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {kpis.recentTransactions.map((tx) => {
                  const customer = customerMap.get(tx.customerId)
                  const isDisputed = tx.status === 'Disputed'
                  return (
                    <tr key={tx.id}>
                      <td>
                        <div className="cell-primary">
                          <span>{customer?.name || 'Unknown'}</span>
                          {tx.isDemo ? <span className="demo-tag">Demo</span> : null}
                          {isDisputed ? (
                            <span className="locked-pill" title="Append-only protected">
                              <Lock size={11} aria-hidden="true" />
                              Locked
                            </span>
                          ) : null}
                        </div>
                        <div className="cell-secondary">
                          {tx.reference || tx.type}
                          {tx.description ? ` · ${tx.description}` : ''}
                        </div>
                      </td>
                      <td>{formatDateShort(tx.date)}</td>
                      <td>
                        <StatusBadge status={tx.status} />
                      </td>
                      <td
                        className={`text-right amount-cell ${
                          tx.type === 'payment' ? 'payment' : 'sale'
                        }`}
                      >
                        {tx.type === 'payment' ? '−' : ''}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="text-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            title="View digital receipt"
                            aria-label="View digital receipt"
                            onClick={() => onOpenReceipt(tx)}
                          >
                            <FileText size={15} />
                          </button>
                          {isDisputed ? (
                            <button
                              type="button"
                              className="icon-btn"
                              title="Add linked correction (original locked)"
                              aria-label="Add linked correction"
                              onClick={() => onOpenLinkedCorrection(tx)}
                            >
                              <Scale size={15} />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Edit transaction"
                                aria-label="Edit transaction"
                                onClick={() => onEditTransaction(tx)}
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Delete transaction"
                                aria-label="Delete transaction"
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

      {/* Bottom Row: Recent Audit & Adjustments + AskCredora Shortcut */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Clock size={17} color="var(--accent-icon)" aria-hidden="true" />
                Recent Audit &amp; Adjustments
              </h2>
              <p className="card-subtitle">
                Automatic change log stored in browser localStorage
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onOpenLedgerStatus('All', 'audit')}
            >
              Full log
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
          {auditEntries.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px' }}>
              <p>Every add, edit, adjustment, and delete will appear here.</p>
            </div>
          ) : (
            <div className="audit-list">
              {auditEntries.slice(0, 3).map((entry) => (
                <div key={entry.id} className="audit-item">
                  <div className="audit-icon">
                    <IndianRupee size={15} aria-hidden="true" />
                  </div>
                  <div className="audit-content">
                    <div className="audit-head">
                      <span className="audit-action">{entry.action}</span>
                      <span className="audit-time">
                        {formatTimestamp(entry.timestamp)}
                      </span>
                    </div>
                    <p className="audit-summary">{entry.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          className="card"
          style={{
            background: 'var(--bg-tint-blue)',
            borderColor: 'var(--border-tint-blue)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            className="card-body"
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              flex: 1,
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: 'var(--accent-text)',
                  fontWeight: 700,
                }}
              >
                <Sparkles size={18} aria-hidden="true" />
                AskCredora (Offline Assistant)
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--accent-text-strong)' }}>
                Ask instant questions like &ldquo;Who owes the most?&rdquo; or &ldquo;Show
                disputed transactions&rdquo; — computed locally with zero API calls.
              </p>
            </div>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNavigate('ask')}
              >
                Open AskCredora
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
