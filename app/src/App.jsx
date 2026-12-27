import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Database,
  Info,
  LayoutDashboard,
  Mic,
  Plus,
  PlusCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import AddTransactionView from './components/AddTransactionView'
import AdjustmentModal from './components/AdjustmentModal'
import AskCredoraView from './components/AskCredoraView'
import ConfirmModal from './components/ConfirmModal'
import CustomerModal from './components/CustomerModal'
import CustomersView from './components/CustomersView'
import DashboardView from './components/DashboardView'
import LedgerView from './components/LedgerView'
import ReceiptModal from './components/ReceiptModal'
import SpeakEntryModal from './components/SpeakEntryModal'
import ThemeSwitcher from './components/ThemeSwitcher'
import TransactionForm from './components/TransactionForm'
import { CREDORA_STORAGE_KEY } from './data/seedData'
import {
  clearDemoRecords,
  loadCredoraState,
  restoreDemoRecords,
  saveCredoraState,
} from './data/storage'
import './styles/app.css'
import { computeDashboardKPIs } from './utils/calculations'
import { createId, formatCurrency, getTodayISO } from './utils/format'
import { createReceiptId, getReceiptId } from './utils/receipt'
import {
  applyThemeToDocument,
  loadThemeSettings,
  saveThemeSettings,
} from './utils/theme'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', Icon: LayoutDashboard },
  { id: 'add', label: 'Add Transaction', shortLabel: 'Add', Icon: PlusCircle },
  { id: 'ledger', label: 'Ledger', shortLabel: 'Ledger', Icon: BookOpen },
  { id: 'customers', label: 'Customers', shortLabel: 'People', Icon: Users },
  { id: 'ask', label: 'AskCredora', shortLabel: 'Ask', Icon: Sparkles },
]

const PAGE_META = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Live business overview, KPIs, and recent activity',
  },
  add: {
    title: 'Add Transaction',
    subtitle: 'Record a sale invoice or customer payment',
  },
  ledger: {
    title: 'Ledger',
    subtitle: 'Search, filter, update status, and inspect audit history',
  },
  customers: {
    title: 'Customers',
    subtitle: 'Balances, credit limits, statements, and reminders',
  },
  ask: {
    title: 'AskCredora',
    subtitle: 'Instant offline answers from your local ledger',
  },
}

function makeAuditEntry({
  action,
  entityType,
  entityId,
  summary,
  reason = '',
  before = null,
  after = null,
}) {
  return {
    id: createId('aud'),
    timestamp: new Date().toISOString(),
    action,
    entityType,
    entityId,
    summary,
    reason,
    before,
    after,
    isDemo: false,
  }
}

export default function App() {
  const [state, setState] = useState(() => loadCredoraState())
  const [themeSettings, setThemeSettings] = useState(() => loadThemeSettings())
  const [activeView, setActiveView] = useState('dashboard')

  // Cross-view navigation context
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState('All')
  const [ledgerTab, setLedgerTab] = useState('transactions')
  const [selectedCustomerId, setSelectedCustomerId] = useState(null)
  const [addPrefill, setAddPrefill] = useState({ customerId: '', type: 'sale' })

  // Modals
  const [editingTx, setEditingTx] = useState(null)
  const [customerModal, setCustomerModal] = useState({ open: false, customer: null })
  const [adjustmentTarget, setAdjustmentTarget] = useState(null)
  const [linkedTxForAdjustment, setLinkedTxForAdjustment] = useState(null)
  const [receiptTxId, setReceiptTxId] = useState(null)
  const [speakModalOpen, setSpeakModalOpen] = useState(false)
  const [confirmState, setConfirmState] = useState({ open: false })

  // Toast
  const [toast, setToast] = useState(null)

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone })
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  // Persist every state change to localStorage under credora_v1
  useEffect(() => {
    saveCredoraState(state)
  }, [state])

  // Apply & persist 3-mode theme separately under credora_theme_v1
  useEffect(() => {
    applyThemeToDocument(themeSettings)
    saveThemeSettings(themeSettings)
  }, [themeSettings])

  const handleChangeThemeMode = useCallback((mode) => {
    setThemeSettings((prev) => ({ ...prev, mode }))
  }, [])

  const handleChangeGlassPreset = useCallback((glassPreset) => {
    setThemeSettings((prev) => ({ ...prev, glassPreset, customWallpaper: '' }))
  }, [])

  const handleUploadWallpaper = useCallback(
    (dataUrl, errorMsg) => {
      if (errorMsg || !dataUrl) {
        showToast(errorMsg || 'Could not load wallpaper image', 'warn')
        return
      }
      const next = { ...themeSettings, mode: 'glass', customWallpaper: dataUrl }
      const saved = saveThemeSettings(next)
      setThemeSettings(next)
      showToast(
        saved
          ? 'Custom local wallpaper applied'
          : 'Wallpaper applied for this session (too large to persist)',
        saved ? 'success' : 'warn',
      )
    },
    [showToast, themeSettings],
  )

  const handleClearWallpaper = useCallback(() => {
    setThemeSettings((prev) => ({ ...prev, customWallpaper: '' }))
    showToast('Switched back to CSS gradient backdrop', 'info')
  }, [showToast])

  // Close edit transaction modal on Escape
  useEffect(() => {
    if (!editingTx) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') setEditingTx(null)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [editingTx])

  const todayISO = getTodayISO()

  const customerMap = useMemo(
    () => new Map(state.customers.map((c) => [c.id, c])),
    [state.customers],
  )

  const kpis = useMemo(
    () => computeDashboardKPIs(state.customers, state.transactions, todayISO),
    [state.customers, state.transactions, todayISO],
  )

  const demoCounts = useMemo(() => {
    const customers = state.customers.filter((c) => c.isDemo).length
    const transactions = state.transactions.filter((t) => t.isDemo).length
    return { customers, transactions }
  }, [state.customers, state.transactions])

  // ---------- CRUD Handlers ----------
  const handleCreateCustomer = useCallback(
    (payload) => {
      const newCustomer = {
        id: createId('cust'),
        name: payload.name,
        businessName: payload.businessName || '',
        phone: payload.phone || '',
        creditLimit: Number(payload.creditLimit) || 0,
        notes: payload.notes || '',
        createdAt: new Date().toISOString(),
        isDemo: false,
      }
      const audit = makeAuditEntry({
        action: 'Customer Added',
        entityType: 'customer',
        entityId: newCustomer.id,
        summary: `Added customer ${newCustomer.name}${newCustomer.businessName ? ` (${newCustomer.businessName})` : ''}`,
        after: `Limit ${formatCurrency(newCustomer.creditLimit)}`,
      })
      setState((prev) => ({
        ...prev,
        customers: [newCustomer, ...prev.customers],
        auditEntries: [audit, ...prev.auditEntries],
      }))
      showToast(`Customer "${newCustomer.name}" added`)
      return newCustomer
    },
    [showToast],
  )

  const handleSaveCustomerModal = (payload) => {
    if (payload.id) {
      setState((prev) => {
        const existing = prev.customers.find((c) => c.id === payload.id)
        if (!existing) return prev
        const updated = {
          ...existing,
          name: payload.name,
          businessName: payload.businessName,
          phone: payload.phone,
          creditLimit: payload.creditLimit,
          notes: payload.notes,
        }
        const audit = makeAuditEntry({
          action: 'Customer Updated',
          entityType: 'customer',
          entityId: existing.id,
          summary: `Updated profile for ${updated.name}`,
          before: `${existing.name} · Limit ${formatCurrency(existing.creditLimit)}`,
          after: `${updated.name} · Limit ${formatCurrency(updated.creditLimit)}`,
        })
        return {
          ...prev,
          customers: prev.customers.map((c) => (c.id === payload.id ? updated : c)),
          auditEntries: [audit, ...prev.auditEntries],
        }
      })
      showToast(`Updated "${payload.name}"`)
    } else {
      handleCreateCustomer(payload)
    }
    setCustomerModal({ open: false, customer: null })
  }

  const handleRequestDeleteCustomer = (stat) => {
    const { customer, transactionCount } = stat
    setConfirmState({
      open: true,
      title: `Delete ${customer.name}?`,
      message:
        transactionCount > 0
          ? `This will permanently delete ${customer.name} and ${transactionCount} linked transaction${transactionCount === 1 ? '' : 's'} from this browser.`
          : `This will permanently remove ${customer.name} from your customer list.`,
      detail: 'KPIs and outstanding credit will recalculate automatically.',
      confirmLabel: 'Delete Customer',
      tone: 'danger',
      onConfirm: () => {
        setState((prev) => {
          const remainingCustomers = prev.customers.filter((c) => c.id !== customer.id)
          const remainingTx = prev.transactions.filter((t) => t.customerId !== customer.id)
          const removedTx = prev.transactions.length - remainingTx.length
          const audit = makeAuditEntry({
            action: 'Customer Deleted',
            entityType: 'customer',
            entityId: customer.id,
            summary: `Deleted ${customer.name} and ${removedTx} linked transaction${removedTx === 1 ? '' : 's'}`,
            before: `${customer.name}`,
            after: 'Removed',
          })
          return {
            ...prev,
            customers: remainingCustomers,
            transactions: remainingTx,
            auditEntries: [audit, ...prev.auditEntries],
          }
        })
        if (selectedCustomerId === customer.id) setSelectedCustomerId(null)
        setConfirmState({ open: false })
        showToast(`Deleted customer "${customer.name}"`, 'warn')
      },
    })
  }

  const handleAddTransaction = (payload) => {
    const now = new Date().toISOString()
    const newTx = {
      id: createId('tx'),
      customerId: payload.customerId,
      date: payload.date,
      amount: payload.amount,
      type: payload.type,
      status: payload.status,
      paymentMethod: payload.paymentMethod,
      reference:
        payload.reference ||
        `${payload.type === 'payment' ? 'PAY' : 'INV'}-${String(
          state.transactions.length + 101,
        )}`,
      receiptId: createReceiptId(payload.date),
      description: payload.description,
      item: payload.item || '',
      quantity: payload.quantity ?? null,
      unit: payload.unit || null,
      unitPrice: payload.unitPrice ?? null,
      transcript: payload.transcript || '',
      entryLanguage: payload.entryLanguage || '',
      entrySource: payload.entrySource || 'manual',
      createdAt: now,
      updatedAt: now,
      isDemo: false,
    }
    const custName =
      payload.customerNameHint ||
      customerMap.get(newTx.customerId)?.name ||
      state.customers.find((c) => c.id === newTx.customerId)?.name ||
      'Customer'
    const isVoice = payload.entrySource === 'voice-text'
    const overrideNote =
      payload.safetyWarnings?.length > 0
        ? `Approved with warnings: ${payload.safetyWarnings.join('; ')}`
        : ''
    const reasonParts = [
      payload.transcript ? `Transcript (${payload.entryLanguage || 'auto'}): ${payload.transcript}` : '',
      overrideNote,
    ].filter(Boolean)
    const audit = makeAuditEntry({
      action: isVoice
        ? newTx.type === 'payment'
          ? 'Voice Payment Saved'
          : 'Voice Sale Saved'
        : newTx.type === 'payment'
          ? 'Payment Recorded'
          : 'Sale Added',
      entityType: 'transaction',
      entityId: newTx.id,
      summary: `${newTx.reference} (${custName}) — ${formatCurrency(newTx.amount)} [${newTx.status}]`,
      reason: reasonParts.join(' · '),
      after: `${newTx.status} · ${formatCurrency(newTx.amount)}`,
    })
    setState((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions],
      auditEntries: [audit, ...prev.auditEntries],
    }))
    setSpeakModalOpen(false)
    showToast(`${newTx.type === 'payment' ? 'Payment' : 'Sale'} saved for ${custName}`)
    setActiveView('dashboard')
  }

  const handleUpdateTransaction = (payload) => {
    const target = state.transactions.find((t) => t.id === payload.id)
    if (target?.status === 'Disputed') {
      showToast(
        'Disputed transactions are append-only. Record a linked correction instead.',
        'warn',
      )
      setEditingTx(null)
      return
    }
    setState((prev) => {
      const existing = prev.transactions.find((t) => t.id === payload.id)
      if (!existing || existing.status === 'Disputed') return prev
      const updated = {
        ...existing,
        customerId: payload.customerId,
        date: payload.date,
        amount: payload.amount,
        type: payload.type,
        status: payload.status,
        paymentMethod: payload.paymentMethod,
        reference: payload.reference || existing.reference,
        description: payload.description,
        item: payload.item !== undefined ? payload.item : existing.item,
        quantity: payload.quantity !== undefined ? payload.quantity : existing.quantity,
        unit: payload.unit !== undefined ? payload.unit : existing.unit,
        unitPrice: payload.unitPrice !== undefined ? payload.unitPrice : existing.unitPrice,
        updatedAt: new Date().toISOString(),
      }
      const custName = prev.customers.find((c) => c.id === updated.customerId)?.name || 'Customer'
      const overrideNote =
        payload.safetyWarnings?.length > 0
          ? `Approved with warnings: ${payload.safetyWarnings.join('; ')}`
          : ''
      const reasonParts = [payload.adjustmentReason || '', overrideNote].filter(Boolean)
      const audit = makeAuditEntry({
        action: 'Transaction Edited',
        entityType: 'transaction',
        entityId: updated.id,
        summary: `Updated ${updated.reference || updated.type} (${custName})`,
        reason: reasonParts.join(' · '),
        before: `${existing.status} · ${formatCurrency(existing.amount)}`,
        after: `${updated.status} · ${formatCurrency(updated.amount)}`,
      })
      return {
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
        auditEntries: [audit, ...prev.auditEntries],
      }
    })
    setEditingTx(null)
    showToast('Transaction updated and logged')
  }

  const handleQuickStatusUpdate = (txId, nextStatus) => {
    const target = state.transactions.find((t) => t.id === txId)
    if (!target || target.status === nextStatus) return
    if (target.status === 'Disputed') {
      showToast(
        'Disputed transactions are locked (append-only). Add a linked correction instead.',
        'warn',
      )
      return
    }
    setState((prev) => {
      const existing = prev.transactions.find((t) => t.id === txId)
      if (!existing || existing.status === nextStatus || existing.status === 'Disputed') {
        return prev
      }
      const updated = {
        ...existing,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      }
      const custName = prev.customers.find((c) => c.id === existing.customerId)?.name || 'Customer'
      const audit = makeAuditEntry({
        action: 'Status Changed',
        entityType: 'transaction',
        entityId: txId,
        summary: `${existing.reference || existing.type} (${custName}) status changed`,
        before: existing.status,
        after: nextStatus,
      })
      return {
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === txId ? updated : t)),
        auditEntries: [audit, ...prev.auditEntries],
      }
    })
    showToast(`Status updated to ${nextStatus}`, 'info')
  }

  const handleRequestDeleteTransaction = (tx) => {
    if (tx.status === 'Disputed') {
      showToast(
        'Disputed transactions cannot be deleted (append-only). Record a linked correction.',
        'warn',
      )
      return
    }
    const custName = customerMap.get(tx.customerId)?.name || 'Customer'
    setConfirmState({
      open: true,
      title: 'Delete Transaction?',
      message: `Remove ${tx.reference || tx.type} for ${custName} (${formatCurrency(tx.amount)}, ${tx.status})?`,
      detail: 'This action will be recorded in the Audit & Adjustments log and KPIs will update immediately.',
      confirmLabel: 'Delete Entry',
      tone: 'danger',
      onConfirm: () => {
        setState((prev) => {
          const audit = makeAuditEntry({
            action: 'Transaction Deleted',
            entityType: 'transaction',
            entityId: tx.id,
            summary: `Deleted ${tx.reference || tx.type} (${custName}) — ${formatCurrency(tx.amount)}`,
            before: `${tx.status} · ${formatCurrency(tx.amount)}`,
            after: 'Deleted',
          })
          return {
            ...prev,
            transactions: prev.transactions.filter((t) => t.id !== tx.id),
            auditEntries: [audit, ...prev.auditEntries],
          }
        })
        setConfirmState({ open: false })
        showToast('Transaction deleted', 'warn')
      },
    })
  }

  const handleConfirmTransaction = (tx) => {
    if (!tx) return
    if (tx.status === 'Disputed') {
      showToast(
        'Disputed transactions remain append-only. Record a linked correction to resolve.',
        'warn',
      )
      return
    }
    const custName = customerMap.get(tx.customerId)?.name || 'Customer'
    const now = new Date().toISOString()
    setState((prev) => {
      const existing = prev.transactions.find((t) => t.id === tx.id)
      if (!existing || existing.status === 'Disputed') return prev
      const updated = {
        ...existing,
        status: 'Confirmed',
        confirmedAt: now,
        updatedAt: now,
      }
      const audit = makeAuditEntry({
        action: 'Customer Confirmed (Credora)',
        entityType: 'transaction',
        entityId: tx.id,
        summary: `Receipt ${getReceiptId(existing)} (${custName}) confirmed by customer`,
        before: existing.status,
        after: 'Confirmed',
      })
      return {
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === tx.id ? updated : t)),
        auditEntries: [audit, ...prev.auditEntries],
      }
    })
    showToast(`Receipt ${getReceiptId(tx)} marked Confirmed`)
  }

  const handleDisputeTransaction = (tx, reason) => {
    if (!tx) return
    const custName = customerMap.get(tx.customerId)?.name || 'Customer'
    const now = new Date().toISOString()
    // Append-only dispute safety: NEVER overwrite amount, item, qty, date, or customer!
    setState((prev) => {
      const existing = prev.transactions.find((t) => t.id === tx.id)
      if (!existing) return prev
      const updated = {
        ...existing,
        status: 'Disputed',
        disputeReason: reason,
        disputedAt: now,
        updatedAt: now,
      }
      const audit = makeAuditEntry({
        action: 'Customer Disputed (Append-Only)',
        entityType: 'transaction',
        entityId: tx.id,
        summary: `Receipt ${getReceiptId(existing)} (${custName}) flagged Disputed — original entry locked`,
        reason,
        before: `${existing.status} · ${formatCurrency(existing.amount)}`,
        after: `Disputed · Original preserved`,
      })
      return {
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === tx.id ? updated : t)),
        auditEntries: [audit, ...prev.auditEntries],
      }
    })
    showToast(`Receipt ${getReceiptId(tx)} marked Disputed (locked)`, 'warn')
  }

  const handleOpenLinkedCorrection = (tx) => {
    const stat = kpis.customerStats.byId.get(tx.customerId)
    if (!stat) return
    setReceiptTxId(null)
    setLinkedTxForAdjustment(tx)
    setAdjustmentTarget(stat)
  }

  const handleSaveAdjustment = ({
    customerId,
    direction,
    amount,
    date,
    reason,
    linkedTransactionId = null,
    linkedReceiptId = null,
  }) => {
    const now = new Date().toISOString()
    const custName = customerMap.get(customerId)?.name || 'Customer'
    const adjTx = {
      id: createId('adj'),
      customerId,
      date,
      amount,
      type: 'adjustment',
      adjustmentDirection: direction,
      status: 'Confirmed',
      paymentMethod: 'Adjustment',
      reference: `ADJ-${String(state.auditEntries.length + 101)}`,
      receiptId: createReceiptId(date),
      linkedTransactionId,
      linkedReceiptId,
      description: reason,
      createdAt: now,
      updatedAt: now,
      isDemo: false,
    }
    const sign = direction === 'decrease' ? '−' : '+'
    const audit = makeAuditEntry({
      action: linkedReceiptId ? 'Linked Correction Added' : 'Balance Adjusted',
      entityType: 'adjustment',
      entityId: adjTx.id,
      summary: linkedReceiptId
        ? `${custName}: ${sign}${formatCurrency(amount)} correction linked to ${linkedReceiptId}`
        : `${custName}: ${sign}${formatCurrency(amount)} adjustment (${adjTx.reference})`,
      reason,
      after: `${sign}${formatCurrency(amount)} · ${getReceiptId(adjTx)}`,
    })
    setState((prev) => ({
      ...prev,
      transactions: [adjTx, ...prev.transactions],
      auditEntries: [audit, ...prev.auditEntries],
    }))
    setAdjustmentTarget(null)
    setLinkedTxForAdjustment(null)
    showToast(
      linkedReceiptId
        ? `Linked correction saved for ${linkedReceiptId}`
        : `Adjustment recorded for ${custName}`,
    )
  }

  const handleRequestClearDemoData = () => {
    const { customers, transactions } = demoCounts
    setConfirmState({
      open: true,
      title: 'Clear Demo Data?',
      message: `This will remove ${customers} demo customer${customers === 1 ? '' : 's'} and ${transactions} demo transaction${transactions === 1 ? '' : 's'} from this browser.`,
      detail: 'Any customers or transactions you created yourself will be kept safely.',
      confirmLabel: 'Clear Demo Data',
      tone: 'danger',
      onConfirm: () => {
        setState((prev) => clearDemoRecords(prev))
        setSelectedCustomerId(null)
        setConfirmState({ open: false })
        showToast('Demo data cleared from this browser', 'info')
      },
    })
  }

  const handleRestoreDemoData = () => {
    setState((prev) => restoreDemoRecords(prev))
    showToast('Sample demo data restored')
  }

  // ---------- Navigation Helpers ----------
  const handleQuickAddForCustomer = (customerId, type = 'sale') => {
    setAddPrefill({ customerId, type })
    setActiveView('add')
  }

  const handleOpenLedgerStatus = (status = 'All', tab = 'transactions') => {
    setLedgerStatusFilter(status)
    setLedgerTab(tab)
    setActiveView('ledger')
  }

  const handleOpenCustomer = (customerId) => {
    setSelectedCustomerId(customerId)
    setActiveView('customers')
  }

  const handleAskNavigateAction = (action) => {
    if (action.view === 'ledger') {
      setLedgerStatusFilter(action.statusFilter || 'All')
      setLedgerTab(action.ledgerTab || 'transactions')
    }
    if (action.view === 'customers' && action.customerId) {
      setSelectedCustomerId(action.customerId)
    }
    setActiveView(action.view)
  }

  const pageMeta = PAGE_META[activeView] || PAGE_META.dashboard

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Wallet size={20} />
          </div>
          <div>
            <div className="brand-title">Credora</div>
            <div className="brand-sub">Business Credit Ledger</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeView === id
            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  if (id === 'add') setAddPrefill({ customerId: '', type: 'sale' })
                  setActiveView(id)
                }}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
                {id === 'ledger' && kpis.disputedCount > 0 ? (
                  <span className="nav-badge" title={`${kpis.disputedCount} disputed`}>
                    {kpis.disputedCount}
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <ThemeSwitcher
            settings={themeSettings}
            onChangeMode={handleChangeThemeMode}
            onChangePreset={handleChangeGlassPreset}
            onUploadWallpaper={handleUploadWallpaper}
            onClearWallpaper={handleClearWallpaper}
            showWallpaperControls
          />
          <div className="storage-pill">
            <Database size={14} aria-hidden="true" />
            <span>
              Local key: <code>{CREDORA_STORAGE_KEY}</code>
            </span>
          </div>
          {state.hasDemoData ? (
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              style={{ width: '100%' }}
              onClick={handleRequestClearDemoData}
            >
              <Trash2 size={14} aria-hidden="true" />
              Clear Demo Data
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-blue-soft btn-sm"
              style={{ width: '100%' }}
              onClick={handleRestoreDemoData}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Load Demo Data
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <div className="mobile-brand-mark" aria-hidden="true">
              <Wallet size={18} />
            </div>
            <div>
              <h1 className="page-title">{pageMeta.title}</h1>
              <p className="page-subtitle">{pageMeta.subtitle}</p>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="topbar-theme-wrap">
              <ThemeSwitcher
                settings={themeSettings}
                onChangeMode={handleChangeThemeMode}
                compact
              />
            </div>
            <button
              type="button"
              className="btn btn-blue-soft btn-sm"
              aria-label="Speak Entry"
              onClick={() => setSpeakModalOpen(true)}
            >
              <Mic size={15} aria-hidden="true" />
              <span className="topbar-add-label">Speak Entry</span>
            </button>
            {activeView !== 'add' ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                aria-label="Add Transaction"
                onClick={() => {
                  setAddPrefill({ customerId: '', type: 'sale' })
                  setActiveView('add')
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span className="topbar-add-label">Add Transaction</span>
              </button>
            ) : null}
          </div>
        </header>

        <main className="content-container">
          {themeSettings.mode === 'glass' ? (
            <div className="mobile-wallpaper-bar">
              <ThemeSwitcher
                settings={themeSettings}
                onChangeMode={handleChangeThemeMode}
                onChangePreset={handleChangeGlassPreset}
                onUploadWallpaper={handleUploadWallpaper}
                onClearWallpaper={handleClearWallpaper}
                showWallpaperControls
              />
            </div>
          ) : null}

          {/* Persistent Demo Data Tag Banner */}
          {state.hasDemoData ? (
            <div className="demo-banner" role="status">
              <div className="demo-banner-info">
                <span className="demo-tag demo-tag-solid">
                  <Info size={12} aria-hidden="true" />
                  Demo Data (Stored in this browser)
                </span>
                <span>
                  Sample records for <strong>Ramesh</strong>, <strong>Ayesha</strong>, and{' '}
                  <strong>Imran</strong> are pre-loaded in localStorage (
                  <code>{CREDORA_STORAGE_KEY}</code>).
                </span>
              </div>
              <div className="demo-banner-actions">
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  onClick={handleRequestClearDemoData}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Clear Demo Data
                </button>
              </div>
            </div>
          ) : state.customers.length === 0 && state.transactions.length === 0 ? (
            <div className="demo-banner empty-banner" role="status">
              <div className="demo-banner-info">
                <Database size={16} aria-hidden="true" />
                <span>
                  Clean ledger ready — all entries you add are stored locally in this
                  browser (<code>{CREDORA_STORAGE_KEY}</code>).
                </span>
              </div>
              <div className="demo-banner-actions">
                <button
                  type="button"
                  className="btn btn-blue-soft btn-sm"
                  onClick={handleRestoreDemoData}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Load Sample Demo Data
                </button>
              </div>
            </div>
          ) : null}

          {/* Active View */}
          {activeView === 'dashboard' ? (
            <DashboardView
              kpis={kpis}
              customerMap={customerMap}
              auditEntries={state.auditEntries}
              onNavigate={setActiveView}
              onQuickAddForCustomer={handleQuickAddForCustomer}
              onEditTransaction={setEditingTx}
              onDeleteTransaction={handleRequestDeleteTransaction}
              onOpenReceipt={(tx) => setReceiptTxId(tx.id)}
              onOpenLinkedCorrection={handleOpenLinkedCorrection}
              onOpenLedgerStatus={handleOpenLedgerStatus}
              onOpenCustomer={handleOpenCustomer}
            />
          ) : null}

          {activeView === 'add' ? (
            <AddTransactionView
              customers={state.customers}
              transactions={state.transactions}
              prefillCustomerId={addPrefill.customerId}
              prefillType={addPrefill.type}
              onSaveTransaction={handleAddTransaction}
              onQuickCreateCustomer={handleCreateCustomer}
              onCancel={() => setActiveView('dashboard')}
            />
          ) : null}

          {activeView === 'ledger' ? (
            <LedgerView
              customers={state.customers}
              transactions={state.transactions}
              auditEntries={state.auditEntries}
              customerMap={customerMap}
              initialStatusFilter={ledgerStatusFilter}
              initialTab={ledgerTab}
              onTabChange={setLedgerTab}
              onStatusFilterChange={setLedgerStatusFilter}
              onQuickStatusUpdate={handleQuickStatusUpdate}
              onEditTransaction={setEditingTx}
              onDeleteTransaction={handleRequestDeleteTransaction}
              onOpenReceipt={(tx) => setReceiptTxId(tx.id)}
              onOpenLinkedCorrection={handleOpenLinkedCorrection}
              onAddNew={() => {
                setAddPrefill({ customerId: '', type: 'sale' })
                setActiveView('add')
              }}
            />
          ) : null}

          {activeView === 'customers' ? (
            <CustomersView
              customerStats={kpis.customerStats}
              transactions={state.transactions}
              selectedCustomerId={selectedCustomerId}
              onSelectCustomer={setSelectedCustomerId}
              onAddCustomer={() => setCustomerModal({ open: true, customer: null })}
              onEditCustomer={(customer) =>
                setCustomerModal({ open: true, customer })
              }
              onDeleteCustomer={handleRequestDeleteCustomer}
              onQuickAddForCustomer={handleQuickAddForCustomer}
              onOpenAdjustment={(stat) => {
                setLinkedTxForAdjustment(null)
                setAdjustmentTarget(stat)
              }}
              onOpenReceipt={(tx) => setReceiptTxId(tx.id)}
              onOpenLinkedCorrection={handleOpenLinkedCorrection}
              onEditTransaction={setEditingTx}
              onCopySuccess={(msg) => showToast(msg, 'info')}
            />
          ) : null}

          {activeView === 'ask' ? (
            <AskCredoraView
              state={state}
              onNavigateAction={handleAskNavigateAction}
              onOpenReceiptById={(txId) => setReceiptTxId(txId)}
            />
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ id, shortLabel, Icon }) => {
          const isActive = activeView === id
          return (
            <button
              key={id}
              type="button"
              className={`mobile-nav-btn ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (id === 'add') setAddPrefill({ customerId: '', type: 'sale' })
                setActiveView(id)
              }}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{shortLabel}</span>
            </button>
          )
        })}
      </nav>

      {/* Quick Voice / Text Entry Modal */}
      {speakModalOpen ? (
        <SpeakEntryModal
          customers={state.customers}
          transactions={state.transactions}
          onSave={handleAddTransaction}
          onQuickCreateCustomer={handleCreateCustomer}
          onClose={() => setSpeakModalOpen(false)}
        />
      ) : null}

      {/* Edit Transaction Modal */}
      {editingTx ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Edit transaction"
          onClick={() => setEditingTx(null)}
        >
          <div
            className="modal-card wide"
            style={{ maxWidth: '920px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title">
                Edit Transaction {editingTx.reference ? `— ${editingTx.reference}` : ''}
              </h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close dialog"
                onClick={() => setEditingTx(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <TransactionForm
                customers={state.customers}
                transactions={state.transactions}
                initialTransaction={editingTx}
                submitLabel="Save Changes"
                onSubmit={handleUpdateTransaction}
                onCancel={() => setEditingTx(null)}
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Add / Edit Customer Modal */}
      {customerModal.open ? (
        <CustomerModal
          key={customerModal.customer?.id || 'new'}
          customer={customerModal.customer}
          onSave={handleSaveCustomerModal}
          onClose={() => setCustomerModal({ open: false, customer: null })}
        />
      ) : null}

      {/* Digital Receipt Modal (Credora Verified Hisaab) */}
      {receiptTxId ? (
        (() => {
          const receiptTx = state.transactions.find((t) => t.id === receiptTxId)
          if (!receiptTx) return null
          const linkedAdj = state.transactions.filter(
            (t) => t.linkedTransactionId === receiptTx.id,
          )
          const parentTx = receiptTx.linkedTransactionId
            ? state.transactions.find((t) => t.id === receiptTx.linkedTransactionId)
            : null
          return (
            <ReceiptModal
              key={receiptTx.id}
              transaction={receiptTx}
              customer={customerMap.get(receiptTx.customerId)}
              linkedAdjustments={linkedAdj}
              parentTransaction={parentTx}
              onConfirmTransaction={handleConfirmTransaction}
              onDisputeTransaction={handleDisputeTransaction}
              onOpenLinkedCorrection={handleOpenLinkedCorrection}
              onCopySuccess={(msg) => showToast(msg, 'info')}
              onClose={() => setReceiptTxId(null)}
            />
          )
        })()
      ) : null}

      {/* Balance Adjustment / Linked Correction Modal */}
      {adjustmentTarget ? (
        <AdjustmentModal
          key={`${adjustmentTarget.customer.id}_${linkedTxForAdjustment?.id || 'plain'}`}
          customerStat={adjustmentTarget}
          linkedTransaction={linkedTxForAdjustment}
          onSave={handleSaveAdjustment}
          onClose={() => {
            setAdjustmentTarget(null)
            setLinkedTxForAdjustment(null)
          }}
        />
      ) : null}

      {/* Accessible Confirmation Modal */}
      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        detail={confirmState.detail}
        confirmLabel={confirmState.confirmLabel}
        tone={confirmState.tone}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState({ open: false })}
      />

      {/* Toast Feedback */}
      {toast ? (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`toast ${toast.tone}`}>
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{toast.message}</span>
          </div>
        </div>
      ) : null}
    </div>
  )
}
