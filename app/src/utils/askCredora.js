/**
 * Local deterministic AskCredora query engine.
 * Reads ONLY saved localStorage records — never invents names, amounts, or transactions.
 * Zero paid APIs, zero network calls.
 */

import {
  computeDashboardKPIs,
  sortTransactionsNewestFirst,
} from './calculations.js'
import { formatCurrency, formatDateShort, formatTimestamp } from './format.js'
import { getReceiptId } from './receipt.js'

const NATIVE_NAME_ALIASES = {
  रमेश: 'ramesh',
  ರಮೇಶ್: 'ramesh',
  ರಮೇಶ: 'ramesh',
  رمیش: 'ramesh',
  आयशा: 'ayesha',
  आएशा: 'ayesha',
  ಆಯಿಷಾ: 'ayesha',
  ಆಯೇಷಾ: 'ayesha',
  آئشہ: 'ayesha',
  عائشہ: 'ayesha',
  इमरान: 'imran',
  ಇಮ್ರಾನ್: 'imran',
  عمران: 'imran',
}

export function getSuggestedPrompts(customers = []) {
  const firstCustomer = customers[0]?.name
  return [
    firstCustomer ? `How much does ${firstCustomer} owe?` : 'Who owes the most?',
    "Today's sales",
    'Highest debtor',
    'Unpaid transactions',
    'Credit given this week',
    'Show disputed transactions',
    'Recent audit changes',
  ]
}

function getWeekWindowStartISO(todayISO) {
  const parts = String(todayISO).split('-')
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  date.setDate(date.getDate() - 6)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function findCustomerInQuery(queryRaw, customers) {
  const queryLower = queryRaw.toLowerCase()

  // Direct / first-word match against saved customers
  const sorted = [...customers].sort((a, b) => b.name.length - a.name.length)
  for (const customer of sorted) {
    const nameLower = customer.name.toLowerCase().trim()
    const firstWord = nameLower.split(/\s+/)[0]
    if (
      nameLower &&
      (queryLower.includes(nameLower) ||
        (firstWord.length >= 3 && queryLower.includes(firstWord)))
    ) {
      return customer
    }
  }

  // Native-script alias match against saved customers only
  for (const [alias, canonicalLower] of Object.entries(NATIVE_NAME_ALIASES)) {
    if (queryRaw.includes(alias)) {
      const matched = customers.find((c) => c.name.toLowerCase() === canonicalLower)
      if (matched) return matched
    }
  }

  return null
}

function extractUnknownCustomerQueryName(queryRaw) {
  const match = queryRaw.match(
    /how much (?:does|is)\s+([^\s?!.,]+)\s+(?:owe|due|pending|balance)/i,
  )
  if (match) return match[1].trim()
  return null
}

function formatTxSecondary(tx) {
  const itemText =
    tx.item && tx.quantity
      ? `${tx.quantity} ${tx.unit || 'pcs'} ${tx.item}`
      : tx.item || tx.description || tx.paymentMethod || 'Entry'
  return `${formatDateShort(tx.date)} · ${getReceiptId(tx)} · ${itemText}`
}

export function answerCredoraQuestion(rawQuery, state, todayISO) {
  const query = rawQuery.trim()
  const q = query.toLowerCase()
  const { customers, transactions, auditEntries } = state
  const kpis = computeDashboardKPIs(customers, transactions, todayISO)
  const customerMap = new Map(customers.map((c) => [c.id, c]))
  const customerStats = kpis.customerStats.list

  if (!query) {
    return null
  }

  if (customers.length === 0 && transactions.length === 0) {
    return {
      title: 'No saved records yet',
      summary:
        'Your Credora ledger in localStorage (credora_v1) is currently empty. Add a customer or transaction to query live records.',
      metrics: [
        { label: 'Customers', value: '0' },
        { label: 'Transactions', value: '0' },
      ],
      rows: [],
      action: { label: 'Add Transaction', view: 'add' },
    }
  }

  // 1. Specific saved customer query ("How much does Ramesh owe?")
  const matchedCustomer = findCustomerInQuery(query, customers)
  if (matchedCustomer) {
    const stat = kpis.customerStats.byId.get(matchedCustomer.id)
    const custTx = sortTransactionsNewestFirst(
      transactions.filter((t) => t.customerId === matchedCustomer.id),
    )

    return {
      title: `${matchedCustomer.name}'s Account Summary`,
      summary:
        stat.outstandingCredit > 0
          ? `${matchedCustomer.name} currently owes ${formatCurrency(stat.outstandingCredit)} based on ${stat.transactionCount} saved record${stat.transactionCount === 1 ? '' : 's'}${
              stat.disputedAmount > 0
                ? ` (${formatCurrency(stat.disputedAmount)} flagged as Disputed)`
                : ''
            }.`
          : `${matchedCustomer.name} has ₹0 outstanding balance across ${stat.transactionCount} saved record${stat.transactionCount === 1 ? '' : 's'}${
              stat.disputedAmount > 0
                ? ` (${formatCurrency(stat.disputedAmount)} currently under dispute)`
                : ''
            }.`,
      metrics: [
        {
          label: 'Outstanding',
          value: formatCurrency(stat.outstandingCredit),
          tone: stat.outstandingCredit > 0 ? 'blue' : 'green',
        },
        { label: 'Total Billed', value: formatCurrency(stat.totalSales) },
        { label: 'Payments Received', value: formatCurrency(stat.paymentsReceived) },
        {
          label: 'Disputed',
          value: formatCurrency(stat.disputedAmount),
          tone: stat.disputedCount > 0 ? 'red' : 'neutral',
        },
      ],
      rows: custTx.slice(0, 6).map((tx) => ({
        primary: tx.reference || tx.type,
        secondary: formatTxSecondary(tx),
        badge: tx.status,
        amount:
          tx.type === 'payment' ||
          (tx.type === 'adjustment' && tx.adjustmentDirection === 'decrease')
            ? `−${formatCurrency(tx.amount)}`
            : formatCurrency(tx.amount),
        receiptTxId: tx.id,
      })),
      action: {
        label: `Open ${matchedCustomer.name} in Customers`,
        view: 'customers',
        customerId: matchedCustomer.id,
      },
    }
  }

  // 1b. Guard against asking about a customer who is NOT in saved records (never invent data)
  const unknownName = extractUnknownCustomerQueryName(query)
  if (unknownName) {
    const savedNames = customers.map((c) => c.name).slice(0, 5).join(', ')
    return {
      title: `Customer "${unknownName}" Not Found`,
      summary: `No saved customer matching "${unknownName}" exists in localStorage (credora_v1).${
        savedNames ? ` Saved customers: ${savedNames}${customers.length > 5 ? ', …' : ''}.` : ''
      }`,
      metrics: [{ label: 'Saved Customers', value: String(customers.length) }],
      rows: [],
      action: { label: 'Open Customers', view: 'customers' },
    }
  }

  // 2. Credit given this week (7-day rolling window ending todayISO)
  if (q.includes('week') || q.includes('7 day') || q.includes('last 7')) {
    const weekStartISO = getWeekWindowStartISO(todayISO)
    const weekCreditTx = sortTransactionsNewestFirst(
      transactions.filter(
        (t) =>
          t.type === 'sale' &&
          t.status === 'Credit' &&
          t.date >= weekStartISO &&
          t.date <= todayISO,
      ),
    )
    const weekAllSales = transactions.filter(
      (t) => t.type === 'sale' && t.date >= weekStartISO && t.date <= todayISO,
    )
    const weekPayments = transactions.filter(
      (t) =>
        t.type === 'payment' &&
        (t.status === 'Paid' || t.status === 'Confirmed') &&
        t.date >= weekStartISO &&
        t.date <= todayISO,
    )
    const creditSum = weekCreditTx.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    const salesSum = weekAllSales.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    const paymentSum = weekPayments.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)

    return {
      title: 'Credit Given This Week',
      summary: `From ${weekStartISO} to ${todayISO}, ${formatCurrency(creditSum)} was given on credit across ${weekCreditTx.length} saved sale${weekCreditTx.length === 1 ? '' : 's'}.`,
      metrics: [
        { label: 'Credit This Week', value: formatCurrency(creditSum), tone: 'blue' },
        { label: 'Credit Entries', value: String(weekCreditTx.length) },
        { label: 'Total Sales (7d)', value: formatCurrency(salesSum) },
        { label: 'Payments (7d)', value: formatCurrency(paymentSum), tone: 'green' },
      ],
      rows: weekCreditTx.map((tx) => ({
        primary: `${customerMap.get(tx.customerId)?.name || 'Unknown'} · ${tx.reference || tx.type}`,
        secondary: formatTxSecondary(tx),
        badge: tx.status,
        amount: formatCurrency(tx.amount),
        receiptTxId: tx.id,
      })),
      action: { label: 'Filter Ledger by Credit', view: 'ledger', statusFilter: 'Credit' },
    }
  }

  // 3. Disputed transactions
  if (q.includes('dispute') || q.includes('mismatch') || q.includes('issue') || q.includes('flag')) {
    const disputed = sortTransactionsNewestFirst(
      transactions.filter((t) => t.status === 'Disputed'),
    )
    const total = disputed.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    return {
      title: 'Disputed Transactions',
      summary:
        disputed.length > 0
          ? `Found ${disputed.length} disputed transaction${disputed.length === 1 ? '' : 's'} totalling ${formatCurrency(total)}. Original entries remain append-only locked.`
          : 'No saved transactions are currently marked as Disputed.',
      metrics: [
        { label: 'Disputed Entries', value: String(disputed.length) },
        { label: 'Disputed Value', value: formatCurrency(total), tone: disputed.length > 0 ? 'red' : 'green' },
      ],
      rows: disputed.map((tx) => ({
        primary: `${customerMap.get(tx.customerId)?.name || 'Unknown'} · ${tx.reference || tx.type}`,
        secondary: tx.disputeReason ? `${formatDateShort(tx.date)} · ${tx.disputeReason}` : formatTxSecondary(tx),
        badge: tx.status,
        amount: formatCurrency(tx.amount),
        receiptTxId: tx.id,
      })),
      action: { label: 'Filter Ledger by Disputed', view: 'ledger', statusFilter: 'Disputed' },
    }
  }

  // 4. Today's sales
  if (q.includes('today') || q.includes('daily') || q.includes('sales summary')) {
    const todayTx = sortTransactionsNewestFirst(
      transactions.filter((t) => t.date === todayISO),
    )
    return {
      title: "Today's Sales Summary",
      summary:
        kpis.todaySalesCount > 0
          ? `Today (${todayISO}) has ${kpis.todaySalesCount} saved sale${kpis.todaySalesCount === 1 ? '' : 's'} totalling ${formatCurrency(kpis.todaySales)} (${formatCurrency(kpis.todaySettledSales)} settled, ${formatCurrency(kpis.todayCreditSales)} on credit${kpis.todayDisputedSales > 0 ? `, ${formatCurrency(kpis.todayDisputedSales)} disputed` : ''}).`
          : `No sales are recorded for today (${todayISO}) in your saved records.`,
      metrics: [
        { label: "Today's Sales", value: formatCurrency(kpis.todaySales), tone: 'blue' },
        { label: 'Settled Today', value: formatCurrency(kpis.todaySettledSales), tone: 'green' },
        { label: 'Credit Today', value: formatCurrency(kpis.todayCreditSales) },
        { label: 'Payments Today', value: formatCurrency(kpis.todayPayments) },
      ],
      rows: todayTx.map((tx) => ({
        primary: `${customerMap.get(tx.customerId)?.name || 'Unknown'} · ${tx.reference || tx.type}`,
        secondary: formatTxSecondary(tx),
        badge: tx.status,
        amount: formatCurrency(tx.amount),
        receiptTxId: tx.id,
      })),
      action: { label: 'Open Full Ledger', view: 'ledger', statusFilter: 'All' },
    }
  }

  // 5. Highest debtor / who owes the most
  if (
    q.includes('highest') ||
    q.includes('debtor') ||
    q.includes('who owes') ||
    q.includes('owes the most') ||
    q.includes('most') ||
    q.includes('top') ||
    q.includes('limit')
  ) {
    const open = customerStats.filter((item) => item.outstandingCredit > 0)
    const top = open[0]
    return {
      title: 'Highest Debtor & Open Balances',
      summary: top
        ? `${top.customer.name} owes the most at ${formatCurrency(top.outstandingCredit)}. Total outstanding across ${open.length} open account${open.length === 1 ? '' : 's'} is ${formatCurrency(kpis.totalOutstandingCredit)}.`
        : 'All saved customer accounts are currently settled at ₹0 outstanding credit.',
      metrics: [
        {
          label: 'Highest Debtor',
          value: top ? top.customer.name : 'None',
          tone: top ? 'blue' : 'green',
        },
        {
          label: 'Highest Balance',
          value: top ? formatCurrency(top.outstandingCredit) : '₹0',
          tone: top ? 'blue' : 'green',
        },
        { label: 'Total Outstanding', value: formatCurrency(kpis.totalOutstandingCredit) },
        { label: 'Open Accounts', value: `${open.length} of ${customers.length}` },
      ],
      rows: customerStats.map((item) => ({
        primary: item.customer.name,
        secondary: `${item.customer.businessName || item.customer.phone || 'Saved customer'} · ${item.limitUtilization}% of limit`,
        badge: item.outstandingCredit > 0 ? 'Credit' : 'Paid',
        amount: formatCurrency(item.outstandingCredit),
      })),
      action: { label: 'Open Customers', view: 'customers' },
    }
  }

  // 6. Unpaid transactions / credit entries
  if (q.includes('unpaid') || q.includes('credit') || q.includes('udhaar') || q.includes('pending') || q.includes('due')) {
    const creditTx = sortTransactionsNewestFirst(
      transactions.filter((t) => t.status === 'Credit'),
    )
    const creditSum = creditTx.reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
    return {
      title: 'Unpaid / Credit Transactions',
      summary:
        creditTx.length > 0
          ? `Found ${creditTx.length} saved transaction${creditTx.length === 1 ? '' : 's'} with status Credit totalling ${formatCurrency(creditSum)}. Net outstanding after recorded payments is ${formatCurrency(kpis.totalOutstandingCredit)}.`
          : 'No saved transactions currently have status Credit.',
      metrics: [
        { label: 'Unpaid Entries', value: String(creditTx.length) },
        { label: 'Gross Credit Value', value: formatCurrency(creditSum) },
        { label: 'Net Outstanding', value: formatCurrency(kpis.totalOutstandingCredit), tone: 'blue' },
      ],
      rows: creditTx.slice(0, 10).map((tx) => ({
        primary: `${customerMap.get(tx.customerId)?.name || 'Unknown'} · ${tx.reference || tx.type}`,
        secondary: formatTxSecondary(tx),
        badge: tx.status,
        amount: formatCurrency(tx.amount),
        receiptTxId: tx.id,
      })),
      action: { label: 'Filter Ledger by Credit', view: 'ledger', statusFilter: 'Credit' },
    }
  }

  // 7. Audit / adjustment log
  if (q.includes('audit') || q.includes('adjust') || q.includes('history') || q.includes('change') || q.includes('log')) {
    return {
      title: 'Recent Audit & Adjustment Entries',
      summary: `Showing the latest ${Math.min(6, auditEntries.length)} of ${auditEntries.length} saved audit event${auditEntries.length === 1 ? '' : 's'} in credora_v1.`,
      metrics: [{ label: 'Total Audit Events', value: String(auditEntries.length) }],
      rows: auditEntries.slice(0, 6).map((entry) => ({
        primary: entry.action,
        secondary: `${formatTimestamp(entry.timestamp)} · ${entry.summary}`,
        badge: entry.entityType === 'adjustment' ? 'Credit' : 'Confirmed',
        amount: entry.after || 'Logged',
      })),
      action: { label: 'Open Audit Log', view: 'ledger', ledgerTab: 'audit' },
    }
  }

  // 8. Status breakdown / balance overview
  if (q.includes('status') || q.includes('breakdown') || q.includes('paid') || q.includes('confirmed') || q.includes('balance') || q.includes('summary') || q.includes('total')) {
    const { breakdown, totalAmount } = kpis.statusBreakdown
    return {
      title: 'Saved Ledger Breakdown by Status',
      summary: `Across ${transactions.length} saved transactions worth ${formatCurrency(totalAmount)}:`,
      metrics: [
        { label: 'Paid', value: `${formatCurrency(breakdown.Paid.amount)} (${breakdown.Paid.count})`, tone: 'green' },
        { label: 'Confirmed', value: `${formatCurrency(breakdown.Confirmed.amount)} (${breakdown.Confirmed.count})`, tone: 'blue' },
        { label: 'Credit', value: `${formatCurrency(breakdown.Credit.amount)} (${breakdown.Credit.count})` },
        { label: 'Disputed', value: `${formatCurrency(breakdown.Disputed.amount)} (${breakdown.Disputed.count})`, tone: breakdown.Disputed.count > 0 ? 'red' : 'neutral' },
      ],
      rows: ['Paid', 'Confirmed', 'Credit', 'Disputed'].map((status) => ({
        primary: status,
        secondary: `${breakdown[status].count} saved transaction${breakdown[status].count === 1 ? '' : 's'}`,
        badge: status,
        amount: formatCurrency(breakdown[status].amount),
      })),
      action: { label: 'Explore Ledger', view: 'ledger', statusFilter: 'All' },
    }
  }

  // Honest fallback using ONLY live saved totals
  return {
    title: 'Saved Records Snapshot',
    summary:
      'I only query your saved browser records (credora_v1) and never invent entries. Try asking: "How much does <customer> owe?", "Today\'s sales", "Highest debtor", "Unpaid transactions", or "Credit given this week".',
    metrics: [
      { label: "Today's Sales", value: formatCurrency(kpis.todaySales), tone: 'blue' },
      { label: 'Outstanding Credit', value: formatCurrency(kpis.totalOutstandingCredit) },
      { label: 'Saved Customers', value: String(kpis.customerCount) },
      { label: 'Saved Transactions', value: String(kpis.totalTransactionCount) },
    ],
    rows: [],
    action: { label: 'Go to Dashboard', view: 'dashboard' },
  }
}
