/**
 * Persistent localStorage layer under versioned key `credora_v1`.
 * Safely handles missing/corrupted data, quota errors, and schema upgrades.
 */

import {
  CREDORA_SCHEMA_VERSION,
  CREDORA_STORAGE_KEY,
  createDemoSeedState,
} from './seedData.js'

function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (raw.version !== CREDORA_SCHEMA_VERSION) return null

  const customers = Array.isArray(raw.customers) ? raw.customers : []
  const transactions = Array.isArray(raw.transactions) ? raw.transactions : []
  const auditEntries = Array.isArray(raw.auditEntries) ? raw.auditEntries : []

  const hasDemoRecords =
    customers.some((c) => c?.isDemo) ||
    transactions.some((t) => t?.isDemo) ||
    auditEntries.some((a) => a?.isDemo)

  return {
    version: CREDORA_SCHEMA_VERSION,
    hasDemoData: Boolean(raw.hasDemoData && hasDemoRecords) || hasDemoRecords,
    customers,
    transactions,
    auditEntries,
  }
}

export function loadCredoraState() {
  try {
    const serialized = window.localStorage.getItem(CREDORA_STORAGE_KEY)
    if (!serialized) {
      const seeded = createDemoSeedState()
      saveCredoraState(seeded)
      return seeded
    }
    const parsed = JSON.parse(serialized)
    const clean = sanitizeState(parsed)
    if (clean) return clean

    const fallback = createDemoSeedState()
    saveCredoraState(fallback)
    return fallback
  } catch {
    return createDemoSeedState()
  }
}

export function saveCredoraState(state) {
  try {
    window.localStorage.setItem(CREDORA_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function clearDemoRecords(currentState) {
  const remainingCustomers = currentState.customers.filter((c) => !c.isDemo)
  const remainingCustomerIds = new Set(remainingCustomers.map((c) => c.id))
  const remainingTransactions = currentState.transactions.filter(
    (t) => !t.isDemo && remainingCustomerIds.has(t.customerId),
  )
  const remainingAudits = currentState.auditEntries.filter((a) => !a.isDemo)

  const removedCustomers = currentState.customers.length - remainingCustomers.length
  const removedTransactions = currentState.transactions.length - remainingTransactions.length

  const clearedEntry = {
    id: `aud_clear_${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    action: 'Demo Data Cleared',
    entityType: 'system',
    entityId: 'demo_clear',
    summary: `Removed ${removedCustomers} demo customer${removedCustomers === 1 ? '' : 's'} and ${removedTransactions} demo transaction${removedTransactions === 1 ? '' : 's'}`,
    reason: 'Confirmed by user via Clear Demo Data action',
    before: 'Demo data active',
    after:
      remainingCustomers.length === 0 && remainingTransactions.length === 0
        ? 'Clean empty ledger'
        : `${remainingCustomers.length} customer(s) kept`,
    isDemo: false,
  }

  return {
    version: CREDORA_SCHEMA_VERSION,
    hasDemoData: false,
    customers: remainingCustomers,
    transactions: remainingTransactions,
    auditEntries: [clearedEntry, ...remainingAudits],
  }
}

export function restoreDemoRecords(currentState) {
  const seed = createDemoSeedState()
  const existingCustomerIds = new Set(currentState.customers.map((c) => c.id))
  const existingTxIds = new Set(currentState.transactions.map((t) => t.id))

  const mergedCustomers = [
    ...currentState.customers,
    ...seed.customers.filter((c) => !existingCustomerIds.has(c.id)),
  ]
  const mergedTransactions = [
    ...seed.transactions.filter((t) => !existingTxIds.has(t.id)),
    ...currentState.transactions,
  ]

  const restoreAudit = {
    id: `aud_restore_${Date.now().toString(36)}`,
    timestamp: new Date().toISOString(),
    action: 'Demo Data Restored',
    entityType: 'system',
    entityId: 'demo_restore',
    summary: 'Loaded sample customers (Ramesh, Ayesha, Imran) and 9 transactions',
    reason: 'Requested by user to preview sample data',
    before: null,
    after: 'Demo tag active',
    isDemo: true,
  }

  return {
    version: CREDORA_SCHEMA_VERSION,
    hasDemoData: true,
    customers: mergedCustomers,
    transactions: mergedTransactions,
    auditEntries: [restoreAudit, ...seed.auditEntries.slice(0, 2), ...currentState.auditEntries],
  }
}
