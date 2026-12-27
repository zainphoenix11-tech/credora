/**
 * Digital Receipt utilities for Credora Verified Hisaab.
 * Generates deterministic, unique receipt IDs and shareable receipt text.
 */

import { formatCurrency, formatDateShort } from './format.js'

export function getReceiptId(tx) {
  if (tx?.receiptId) return tx.receiptId
  const datePart = String(tx?.date || '0000-00-00').replace(/-/g, '')
  const idTail = String(tx?.id || 'entry')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-5)
    .toUpperCase()
  return `VKH-${datePart}-${idTail}`
}

export function createReceiptId(dateISO) {
  const datePart = String(dateISO || '').replace(/-/g, '') || '00000000'
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase()
      : Math.random().toString(36).slice(2, 7).toUpperCase()
  return `VKH-${datePart}-${rand}`
}

export function formatReceiptItemsText(tx) {
  if (tx.item && tx.quantity) {
    const base = `${tx.quantity} ${tx.unit || 'pcs'} ${tx.item}`
    if (tx.unitPrice && Number(tx.unitPrice) > 0 && Number(tx.unitPrice) !== Number(tx.amount)) {
      return `${base} (@ ${formatCurrency(tx.unitPrice)}/${tx.unit || 'pcs'})`
    }
    return base
  }
  if (tx.item) return tx.item
  if (tx.type === 'payment') return tx.description || 'Payment received'
  if (tx.type === 'adjustment') {
    const dir = tx.adjustmentDirection === 'decrease' ? 'Credit Note (−)' : 'Debit Note (+)'
    return `${dir}: ${tx.description || 'Balance adjustment'}`
  }
  return tx.description || 'Ledger entry'
}

export function buildDigitalReceiptText(tx, customer, linkedAdjustments = []) {
  const receiptId = getReceiptId(tx)
  const lines = [
    '================================',
    '  CREDORA · VERIFIED HISAAB',
    '================================',
    `Receipt ID : ${receiptId}`,
    `Reference  : ${tx.reference || tx.type.toUpperCase()}`,
    `Customer   : ${customer?.name || 'Unknown Customer'}`,
    `Date       : ${tx.date} (${formatDateShort(tx.date)})`,
    `Type       : ${tx.type.toUpperCase()}`,
    `Item(s)    : ${formatReceiptItemsText(tx)}`,
    `Amount     : ${formatCurrency(tx.amount)}`,
    `Method     : ${tx.paymentMethod || '—'}`,
    `Status     : ${tx.status.toUpperCase()}`,
  ]

  if (tx.disputeReason) {
    lines.push(`Dispute    : ${tx.disputeReason}`)
  }
  if (tx.linkedReceiptId) {
    lines.push(`Linked To  : ${tx.linkedReceiptId}`)
  }

  if (linkedAdjustments.length > 0) {
    lines.push('--------------------------------')
    lines.push('Linked Corrections (Append-Only):')
    for (const adj of linkedAdjustments) {
      const sign = adj.adjustmentDirection === 'decrease' ? '−' : '+'
      lines.push(
        `• ${getReceiptId(adj)} (${adj.date}): ${sign}${formatCurrency(adj.amount)} — ${adj.description || 'Adjustment'}`,
      )
    }
  }

  lines.push('--------------------------------')
  lines.push('Stored locally in browser (credora_v1)')
  return lines.join('\n')
}
