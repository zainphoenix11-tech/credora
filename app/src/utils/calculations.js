/**
 * Automatic KPI, customer balance, and status summary calculations.
 * Every view reads directly from these pure helpers so add/edit/delete
 * immediately updates all numbers across the app.
 *
 * Balance rules:
 * - Sale with status "Credit": increases customer's outstanding credit.
 * - Sale with status "Paid" or "Confirmed": settled immediately (0 balance impact).
 * - Sale with status "Disputed": flagged separately under disputedAmount (not silently forgiven).
 * - Payment with status "Paid" or "Confirmed": reduces customer's outstanding credit.
 * - Payment with status "Disputed": flagged separately under disputedAmount.
 * - Payment with status "Credit": pending receipt (does not reduce balance until settled).
 * - Adjustment: signed amount (+ increases receivable, - decreases receivable) when settled/credit.
 */

export const TRANSACTION_STATUSES = ['Paid', 'Credit', 'Confirmed', 'Disputed']

export const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank Transfer', 'Cheque', 'Pending']

export function computeTransactionBalanceImpact(tx) {
  const amount = Math.max(0, Number(tx.amount) || 0)

  if (tx.type === 'sale') {
    return tx.status === 'Credit' ? amount : 0
  }

  if (tx.type === 'payment') {
    return tx.status === 'Paid' || tx.status === 'Confirmed' ? -amount : 0
  }

  if (tx.type === 'adjustment') {
    if (tx.status === 'Disputed') return 0
    return tx.adjustmentDirection === 'decrease' ? -amount : amount
  }

  return 0
}

export function sortTransactionsNewestFirst(transactions) {
  return [...transactions].sort((a, b) => {
    const dateDiff = (b.date || '').localeCompare(a.date || '')
    if (dateDiff !== 0) return dateDiff
    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
  })
}

export function computeRunningBalancesByTransactionId(transactions) {
  const chronological = [...transactions].sort((a, b) => {
    const dateDiff = (a.date || '').localeCompare(b.date || '')
    if (dateDiff !== 0) return dateDiff
    return (a.createdAt || a.updatedAt || '').localeCompare(b.createdAt || b.updatedAt || '')
  })

  const balanceByCustomer = new Map()
  const runningByTxId = new Map()

  for (const tx of chronological) {
    const prev = balanceByCustomer.get(tx.customerId) || 0
    const next = prev + computeTransactionBalanceImpact(tx)
    balanceByCustomer.set(tx.customerId, next)
    runningByTxId.set(tx.id, next)
  }

  return runningByTxId
}

export function computeCustomerStats(customers, transactions) {
  const statsById = new Map()

  for (const customer of customers) {
    statsById.set(customer.id, {
      customer,
      totalSales: 0,
      creditSales: 0,
      paymentsReceived: 0,
      adjustmentsNet: 0,
      rawBalance: 0,
      outstandingCredit: 0,
      advanceCredit: 0,
      disputedAmount: 0,
      disputedCount: 0,
      transactionCount: 0,
      lastDate: null,
      limitUtilization: 0,
    })
  }

  for (const tx of transactions) {
    const entry = statsById.get(tx.customerId)
    if (!entry) continue

    const amount = Math.max(0, Number(tx.amount) || 0)
    entry.transactionCount += 1

    if (!entry.lastDate || (tx.date && tx.date > entry.lastDate)) {
      entry.lastDate = tx.date
    }

    if (tx.status === 'Disputed') {
      entry.disputedAmount += amount
      entry.disputedCount += 1
    }

    if (tx.type === 'sale') {
      entry.totalSales += amount
      if (tx.status === 'Credit') {
        entry.creditSales += amount
      }
    } else if (tx.type === 'payment') {
      if (tx.status === 'Paid' || tx.status === 'Confirmed') {
        entry.paymentsReceived += amount
      }
    } else if (tx.type === 'adjustment' && tx.status !== 'Disputed') {
      const signed = tx.adjustmentDirection === 'decrease' ? -amount : amount
      entry.adjustmentsNet += signed
    }

    entry.rawBalance += computeTransactionBalanceImpact(tx)
  }

  const list = Array.from(statsById.values()).map((entry) => {
    const outstandingCredit = Math.max(0, entry.rawBalance)
    const advanceCredit = entry.rawBalance < 0 ? Math.abs(entry.rawBalance) : 0
    const limit = Number(entry.customer.creditLimit) || 0
    const limitUtilization = limit > 0 ? Math.min(100, Math.round((outstandingCredit / limit) * 100)) : 0
    return {
      ...entry,
      outstandingCredit,
      advanceCredit,
      limitUtilization,
    }
  })

  list.sort((a, b) => {
    if (b.outstandingCredit !== a.outstandingCredit) {
      return b.outstandingCredit - a.outstandingCredit
    }
    return a.customer.name.localeCompare(b.customer.name)
  })

  return {
    list,
    byId: new Map(list.map((item) => [item.customer.id, item])),
  }
}

export function computeStatusBreakdown(transactions) {
  const breakdown = {
    Paid: { count: 0, amount: 0 },
    Confirmed: { count: 0, amount: 0 },
    Credit: { count: 0, amount: 0 },
    Disputed: { count: 0, amount: 0 },
  }

  for (const tx of transactions) {
    const status = breakdown[tx.status] ? tx.status : 'Paid'
    breakdown[status].count += 1
    breakdown[status].amount += Math.max(0, Number(tx.amount) || 0)
  }

  const totalAmount = Object.values(breakdown).reduce((sum, item) => sum + item.amount, 0)
  return { breakdown, totalAmount }
}

export function computeDashboardKPIs(customers, transactions, todayISO) {
  const customerStats = computeCustomerStats(customers, transactions)
  const sortedTransactions = sortTransactionsNewestFirst(transactions)

  let todaySales = 0
  let todaySalesCount = 0
  let todaySettledSales = 0
  let todayCreditSales = 0
  let todayDisputedSales = 0
  let todayPayments = 0
  let totalSales = 0
  let totalPayments = 0
  let totalDisputed = 0
  let disputedCount = 0

  for (const tx of transactions) {
    const amount = Math.max(0, Number(tx.amount) || 0)

    if (tx.status === 'Disputed') {
      totalDisputed += amount
      disputedCount += 1
    }

    if (tx.type === 'sale') {
      totalSales += amount
      if (tx.date === todayISO) {
        todaySales += amount
        todaySalesCount += 1
        if (tx.status === 'Paid' || tx.status === 'Confirmed') {
          todaySettledSales += amount
        } else if (tx.status === 'Credit') {
          todayCreditSales += amount
        } else if (tx.status === 'Disputed') {
          todayDisputedSales += amount
        }
      }
    } else if (tx.type === 'payment') {
      if (tx.status === 'Paid' || tx.status === 'Confirmed') {
        totalPayments += amount
        if (tx.date === todayISO) {
          todayPayments += amount
        }
      }
    }
  }

  const totalOutstandingCredit = customerStats.list.reduce(
    (sum, item) => sum + item.outstandingCredit,
    0,
  )
  const customersWithBalance = customerStats.list.filter(
    (item) => item.outstandingCredit > 0,
  ).length
  const totalAdvanceCredit = customerStats.list.reduce(
    (sum, item) => sum + item.advanceCredit,
    0,
  )

  return {
    todaySales,
    todaySalesCount,
    todaySettledSales,
    todayCreditSales,
    todayDisputedSales,
    todayPayments,
    totalSales,
    totalPayments,
    totalOutstandingCredit,
    totalAdvanceCredit,
    totalDisputed,
    disputedCount,
    customerCount: customers.length,
    customersWithBalance,
    recentTransactions: sortedTransactions.slice(0, 6),
    totalTransactionCount: transactions.length,
    customerStats,
    statusBreakdown: computeStatusBreakdown(transactions),
  }
}

export function buildCustomerReminderText(stat) {
  const { customer, outstandingCredit, disputedAmount } = stat
  const lines = [
    `Hello ${customer.name},`,
    '',
    `This is a quick ledger update from Credora.`,
    `Current outstanding balance: ₹${outstandingCredit.toLocaleString('en-IN')}`,
  ]
  if (disputedAmount > 0) {
    lines.push(`Amount under review (disputed): ₹${disputedAmount.toLocaleString('en-IN')}`)
  }
  lines.push('Please share payment confirmation once settled. Thank you!')
  return lines.join('\n')
}
