/**
 * Transaction Safety Checker for Credora.
 * Validates drafts before saving to prevent accidental bad entries,
 * duplicates, missing fields, and qty * unitPrice != total mismatches.
 */

import { formatCurrency, formatDateShort } from './format.js'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DUPLICATE_WINDOW_DAYS = 3

function daysBetweenISO(isoA, isoB) {
  if (!isoA || !isoB) return Infinity
  const a = new Date(`${isoA}T00:00:00`)
  const b = new Date(`${isoB}T00:00:00`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return Infinity
  return Math.abs(a.getTime() - b.getTime()) / MS_PER_DAY
}

function normalizeText(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

function areItemsSimilar(itemA, itemB) {
  const a = normalizeText(itemA)
  const b = normalizeText(itemB)
  if (!a || !b) return false
  if (a === b) return true
  if (a.length >= 3 && b.includes(a)) return true
  if (b.length >= 3 && a.includes(b)) return true
  return false
}

export function runTransactionSafetyChecks(draft, existingTransactions = [], options = {}) {
  const { excludeId = null, customerName = '' } = options
  const blockers = []
  const warnings = []

  const amount = Number(draft.amount)
  const hasValidAmount = Number.isFinite(amount) && amount > 0
  const hasCustomer = Boolean(draft.customerId || String(customerName || '').trim())
  const isSale = draft.type === 'sale'

  // 1. Missing customer name (blocker)
  if (!hasCustomer) {
    blockers.push({
      code: 'missing_customer',
      title: 'Missing customer name',
      message: 'Select an existing customer or enter a new customer name before saving.',
    })
  }

  // 2. Missing / invalid amount (blocker)
  if (!hasValidAmount) {
    blockers.push({
      code: 'invalid_amount',
      title: 'Missing or invalid amount',
      message: 'Total amount must be a valid number greater than ₹0.',
    })
  }

  // 3. Missing item (warning for sales)
  const itemText = String(draft.item || '').trim()
  if (isSale && !itemText) {
    warnings.push({
      code: 'missing_item',
      title: 'Missing item description',
      message:
        'No item name was provided for this sale. Adding an item helps track history and spot duplicates.',
    })
  }

  // 4. Math mismatch & invalid qty/unitPrice checks
  const rawQtyProvided = draft.quantity !== '' && draft.quantity != null
  const rawUnitPriceProvided = draft.unitPrice !== '' && draft.unitPrice != null
  const qty = Number(draft.quantity)
  const unitPrice = Number(draft.unitPrice)
  const hasQty = rawQtyProvided && Number.isFinite(qty) && qty > 0
  const hasUnitPrice = rawUnitPriceProvided && Number.isFinite(unitPrice) && unitPrice > 0

  if (rawQtyProvided && (!Number.isFinite(qty) || qty <= 0)) {
    warnings.push({
      code: 'invalid_qty',
      title: 'Invalid quantity value',
      message: 'Quantity should be greater than 0 when provided.',
    })
  }
  if (rawUnitPriceProvided && (!Number.isFinite(unitPrice) || unitPrice <= 0)) {
    warnings.push({
      code: 'invalid_unit_price',
      title: 'Invalid unit price value',
      message: 'Unit price should be greater than ₹0 when provided.',
    })
  }

  if (hasQty && hasUnitPrice && hasValidAmount) {
    const expectedTotal = Math.round(qty * unitPrice * 100) / 100
    const diff = Math.round((amount - expectedTotal) * 100) / 100
    if (Math.abs(diff) > 0.05) {
      warnings.push({
        code: 'math_mismatch',
        title: 'Quantity × Unit Price does not match Total',
        message: `${qty} ${draft.unit || 'pcs'} × ${formatCurrency(unitPrice)} = ${formatCurrency(expectedTotal)}, but Total is ${formatCurrency(amount)} (difference: ${diff > 0 ? '+' : '−'}${formatCurrency(Math.abs(diff))}).`,
        meta: { expectedTotal, enteredTotal: amount, diff },
      })
    }
  }

  // 5. Likely duplicate check (same customer + similar amount/item within recent window)
  if (draft.customerId && hasValidAmount) {
    const candidates = existingTransactions.filter((tx) => {
      if (excludeId && tx.id === excludeId) return false
      if (tx.customerId !== draft.customerId) return false
      if (tx.type !== draft.type) return false
      const dayGap = daysBetweenISO(tx.date, draft.date)
      return dayGap <= DUPLICATE_WINDOW_DAYS
    })

    const duplicateMatch = candidates.find((tx) => {
      const txAmount = Number(tx.amount) || 0
      const similarAmount =
        txAmount > 0 && Math.abs(txAmount - amount) <= Math.max(5, amount * 0.05)
      const similarItem =
        areItemsSimilar(itemText, tx.item) ||
        (Boolean(itemText) && normalizeText(tx.description).includes(normalizeText(itemText)))

      if (similarAmount && similarItem) return true
      if (Math.abs(txAmount - amount) < 0.01) return true
      if (similarAmount && daysBetweenISO(tx.date, draft.date) <= 1) return true
      return false
    })

    if (duplicateMatch) {
      const detailParts = [
        duplicateMatch.reference || duplicateMatch.type,
        formatDateShort(duplicateMatch.date),
        formatCurrency(duplicateMatch.amount),
        duplicateMatch.status,
      ]
      if (duplicateMatch.item || duplicateMatch.description) {
        detailParts.push(duplicateMatch.item || duplicateMatch.description)
      }
      warnings.push({
        code: 'likely_duplicate',
        title: 'Likely duplicate transaction',
        message: `A similar recent entry already exists for this customer: ${detailParts.join(' · ')}.`,
        meta: { duplicateId: duplicateMatch.id },
      })
    }
  }

  return {
    ok: blockers.length === 0 && warnings.length === 0,
    hasBlockers: blockers.length > 0,
    hasWarnings: warnings.length > 0,
    blockers,
    warnings,
  }
}
