import { useMemo, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  Clock,
  IndianRupee,
  Plus,
  TrendingUp,
} from 'lucide-react'
import {
  formatCurrency,
  formatDateShort,
  formatTimestamp,
  getTodayISO,
} from '../utils/format'

const RANGE_OPTIONS = [
  { id: 7, label: '7 Days' },
  { id: 14, label: '14 Days' },
  { id: 30, label: '30 Days' },
]

function formatCompactINR(value) {
  if (value >= 100000) return `₹${(value / 100000).toFixed(value % 100000 === 0 ? 0 : 1)}L`
  if (value >= 1000) return `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`
  return `₹${Math.round(value)}`
}

function getNiceCeiling(maxValue) {
  if (maxValue <= 0) return 1000
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxValue)))
  const normalized = maxValue / magnitude
  let nice = 10
  if (normalized <= 1) nice = 1
  else if (normalized <= 2) nice = 2
  else if (normalized <= 2.5) nice = 2.5
  else if (normalized <= 5) nice = 5
  else if (normalized <= 7.5) nice = 7.5
  return nice * magnitude
}

export default function ActivityView({
  transactions,
  auditEntries,
  onNavigate,
  onOpenAuditLog,
}) {
  const [rangeDays, setRangeDays] = useState(7)
  const [hoveredDate, setHoveredDate] = useState(null)

  const todayISO = getTodayISO(0)

  const chartData = useMemo(() => {
    const byDate = new Map()

    for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
      const iso = getTodayISO(-offset)
      byDate.set(iso, {
        date: iso,
        shortLabel: formatDateShort(iso),
        sales: 0,
        saleCount: 0,
        settledSales: 0,
        creditSales: 0,
        disputedSales: 0,
        payments: 0,
      })
    }

    for (const tx of transactions) {
      const bucket = byDate.get(tx.date)
      if (!bucket) continue
      const amount = Math.max(0, Number(tx.amount) || 0)

      if (tx.type === 'sale') {
        bucket.sales += amount
        bucket.saleCount += 1
        if (tx.status === 'Paid' || tx.status === 'Confirmed') {
          bucket.settledSales += amount
        } else if (tx.status === 'Credit') {
          bucket.creditSales += amount
        } else if (tx.status === 'Disputed') {
          bucket.disputedSales += amount
        }
      } else if (
        tx.type === 'payment' &&
        (tx.status === 'Paid' || tx.status === 'Confirmed')
      ) {
        bucket.payments += amount
      }
    }

    const points = Array.from(byDate.values())
    const totalSales = points.reduce((sum, p) => sum + p.sales, 0)
    const totalPayments = points.reduce((sum, p) => sum + p.payments, 0)
    const totalSaleCount = points.reduce((sum, p) => sum + p.saleCount, 0)
    const avgDailySales = totalSales / rangeDays
    const maxSales = points.reduce((max, p) => Math.max(max, p.sales), 0)
    const peakPoint =
      maxSales > 0 ? points.find((p) => p.sales === maxSales) || null : null
    const ceiling = getNiceCeiling(maxSales)

    return {
      points,
      totalSales,
      totalPayments,
      totalSaleCount,
      avgDailySales,
      maxSales,
      peakPoint,
      ceiling,
    }
  }, [transactions, rangeDays])

  const activePoint = useMemo(() => {
    if (!hoveredDate) return null
    return chartData.points.find((p) => p.date === hoveredDate) || null
  }, [chartData.points, hoveredDate])

  // SVG chart coordinate system
  const svgWidth = 760
  const svgHeight = 260
  const padLeft = 58
  const padRight = 20
  const padTop = 20
  const padBottom = 38
  const plotWidth = svgWidth - padLeft - padRight
  const plotHeight = svgHeight - padTop - padBottom
  const count = chartData.points.length
  const slotWidth = plotWidth / Math.max(count, 1)
  const barWidth = Math.max(8, Math.min(44, slotWidth * 0.56))
  const labelStep = rangeDays === 30 ? 5 : rangeDays === 14 ? 2 : 1
  const yTicks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Sales Graph Card */}
      <section className="card" aria-label="Daily sales graph">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2 className="card-title">
              <BarChart3 size={18} color="var(--accent-icon)" aria-hidden="true" />
              Sales Graph
            </h2>
            <p className="card-subtitle">
              Daily sales totals aggregated live from your saved transactions
            </p>
          </div>

          <div className="tabs-bar" role="group" aria-label="Sales graph range">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`tab-btn ${rangeDays === opt.id ? 'active' : ''}`}
                aria-pressed={rangeDays === opt.id}
                onClick={() => {
                  setRangeDays(opt.id)
                  setHoveredDate(null)
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="summary-strip">
          <div className="summary-item">
            <span>Total Sales ({rangeDays}d)</span>
            <strong style={{ color: 'var(--accent-text)' }}>
              {formatCurrency(chartData.totalSales)}
            </strong>
          </div>
          <div className="summary-item">
            <span>Daily Average</span>
            <strong>{formatCurrency(Math.round(chartData.avgDailySales))}</strong>
          </div>
          <div className="summary-item">
            <span>Peak Day</span>
            <strong>
              {chartData.peakPoint
                ? `${formatCurrency(chartData.peakPoint.sales)} (${chartData.peakPoint.shortLabel})`
                : '₹0'}
            </strong>
          </div>
          <div className="summary-item">
            <span>Payments Collected</span>
            <strong style={{ color: 'var(--positive-text)' }}>
              {formatCurrency(chartData.totalPayments)}
            </strong>
          </div>
        </div>

        <div className="card-body">
          {chartData.totalSaleCount === 0 && chartData.totalPayments === 0 ? (
            <div className="empty-state" style={{ padding: '28px 16px' }}>
              <span className="empty-state-icon">
                <TrendingUp size={22} aria-hidden="true" />
              </span>
              <h3>No sales activity in the last {rangeDays} days</h3>
              <p>
                Add a sale or payment to see live daily totals plotted here automatically.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNavigate('add')}
              >
                <Plus size={14} aria-hidden="true" />
                Add Transaction
              </button>
            </div>
          ) : (
            <div className="sales-chart-container">
              <div className="sales-chart-inspector" role="status" aria-live="polite">
                {activePoint ? (
                  <>
                    <span className="sales-inspector-date">
                      {activePoint.shortLabel} ({activePoint.date})
                    </span>
                    <span className="sales-inspector-stats">
                      <strong>{formatCurrency(activePoint.sales)}</strong> sales (
                      {activePoint.saleCount})
                      {activePoint.creditSales > 0
                        ? ` · ${formatCurrency(activePoint.creditSales)} credit`
                        : ''}
                      {activePoint.settledSales > 0
                        ? ` · ${formatCurrency(activePoint.settledSales)} settled`
                        : ''}
                      {activePoint.disputedSales > 0
                        ? ` · ${formatCurrency(activePoint.disputedSales)} disputed`
                        : ''}
                      {activePoint.payments > 0
                        ? ` · ${formatCurrency(activePoint.payments)} paid`
                        : ''}
                    </span>
                  </>
                ) : (
                  <span className="sales-inspector-hint">
                    Hover, focus, or tap a bar to inspect that day&apos;s breakdown
                  </span>
                )}
              </div>

              <div className="sales-chart-scroll">
                <svg
                  className="sales-chart-svg"
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  role="img"
                  aria-label={`Daily sales bar chart for the last ${rangeDays} days totalling ${formatCurrency(chartData.totalSales)}`}
                  onMouseLeave={() => setHoveredDate(null)}
                >
                  <defs>
                    <linearGradient id="credoraBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue-500)" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="var(--blue-700)" stopOpacity="0.72" />
                    </linearGradient>
                    <linearGradient id="credoraBarActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue-300)" stopOpacity="1" />
                      <stop offset="100%" stopColor="var(--blue-600)" stopOpacity="0.95" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Y-axis gridlines & ₹ labels */}
                  {yTicks.map((ratio) => {
                    const y = padTop + plotHeight - ratio * plotHeight
                    const value = chartData.ceiling * ratio
                    return (
                      <g key={ratio}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={svgWidth - padRight}
                          y2={y}
                          className={`chart-gridline ${ratio === 0 ? 'baseline' : ''}`}
                        />
                        <text
                          x={padLeft - 10}
                          y={y + 4}
                          textAnchor="end"
                          className="chart-axis-label"
                        >
                          {formatCompactINR(value)}
                        </text>
                      </g>
                    )
                  })}

                  {/* Bars & X-axis labels */}
                  {chartData.points.map((point, index) => {
                    const centerX = padLeft + index * slotWidth + slotWidth / 2
                    const barHeight =
                      point.sales > 0
                        ? Math.max(4, (point.sales / chartData.ceiling) * plotHeight)
                        : 2
                    const barY = padTop + plotHeight - barHeight
                    const isHovered = hoveredDate === point.date
                    const isToday = point.date === todayISO
                    const showLabel =
                      index === 0 ||
                      index === count - 1 ||
                      index % labelStep === 0

                    return (
                      <g
                        key={point.date}
                        className="chart-bar-group"
                        tabIndex={0}
                        role="button"
                        aria-label={`${point.shortLabel} (${point.date}): ${formatCurrency(point.sales)} sales across ${point.saleCount} sale${point.saleCount === 1 ? '' : 's'}`}
                        onMouseEnter={() => setHoveredDate(point.date)}
                        onFocus={() => setHoveredDate(point.date)}
                        onBlur={() => setHoveredDate(null)}
                        onClick={() =>
                          setHoveredDate((prev) =>
                            prev === point.date ? null : point.date,
                          )
                        }
                      >
                        {/* Wide invisible hit area for effortless hovering */}
                        <rect
                          x={padLeft + index * slotWidth}
                          y={padTop}
                          width={slotWidth}
                          height={plotHeight}
                          fill="transparent"
                        />

                        {isHovered ? (
                          <rect
                            x={centerX - barWidth / 2 - 4}
                            y={padTop}
                            width={barWidth + 8}
                            height={plotHeight}
                            rx={6}
                            className="chart-hover-band"
                          />
                        ) : null}

                        <rect
                          x={centerX - barWidth / 2}
                          y={barY}
                          width={barWidth}
                          height={barHeight}
                          rx={Math.min(6, barWidth / 2)}
                          fill={
                            point.sales === 0
                              ? 'var(--border-strong)'
                              : isHovered
                                ? 'url(#credoraBarActive)'
                                : 'url(#credoraBarGrad)'
                          }
                          opacity={point.sales === 0 ? 0.55 : 1}
                          className="chart-bar"
                        />

                        {/* Value label above bar on 7d view or hovered */}
                        {(rangeDays === 7 && point.sales > 0) ||
                        (isHovered && point.sales > 0) ? (
                          <text
                            x={centerX}
                            y={Math.max(12, barY - 6)}
                            textAnchor="middle"
                            className={`chart-value-label ${isHovered ? 'active' : ''}`}
                          >
                            {formatCompactINR(point.sales)}
                          </text>
                        ) : null}

                        {showLabel ? (
                          <text
                            x={centerX}
                            y={svgHeight - 14}
                            textAnchor="middle"
                            className={`chart-axis-label ${isToday ? 'today' : ''}`}
                          >
                            {point.shortLabel}
                          </text>
                        ) : null}
                      </g>
                    )
                  })}
                </svg>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Recent Audit & Adjustments Card (moved from Dashboard) */}
      <section className="card" aria-label="Recent audit and adjustments">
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
            onClick={onOpenAuditLog}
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
            {auditEntries.slice(0, 8).map((entry) => (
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
                  {entry.before || entry.after || entry.reason ? (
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
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
