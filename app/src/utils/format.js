/**
 * Formatting, date, ID, and export utilities for Credora.
 * All date keys use local YYYY-MM-DD so "Today's sales" matches the user's browser clock.
 */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

const inrExactFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(amount, { exact = false } = {}) {
  const num = Number(amount)
  if (!Number.isFinite(num)) return exact ? '₹0.00' : '₹0'
  return exact ? inrExactFormatter.format(num) : inrFormatter.format(num)
}

export function getTodayISO(offsetDays = 0) {
  const date = new Date()
  if (offsetDays !== 0) {
    date.setDate(date.getDate() + offsetDays)
  }
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function formatDateShort(isoDate) {
  if (!isoDate) return '—'
  const today = getTodayISO(0)
  const yesterday = getTodayISO(-1)
  if (isoDate === today) return 'Today'
  if (isoDate === yesterday) return 'Yesterday'

  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function getInitials(name) {
  if (!name || typeof name !== 'string') return '?'
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

export function csvEscape(value) {
  const str = String(value ?? '')
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function downloadTransactionsCSV(transactions, customerMap) {
  const headers = [
    'Date',
    'Reference',
    'Customer',
    'Type',
    'Status',
    'Amount (INR)',
    'Payment Method',
    'Description',
    'Demo Tag',
  ]
  const rows = transactions.map((tx) => [
    tx.date,
    tx.reference || '',
    customerMap.get(tx.customerId)?.name || 'Unknown Customer',
    tx.type,
    tx.status,
    Number(tx.amount).toFixed(2),
    tx.paymentMethod || '',
    tx.description || '',
    tx.isDemo ? 'Demo' : 'User',
  ])

  const csvContent = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ].join('\r\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `credora-ledger-${getTodayISO()}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
