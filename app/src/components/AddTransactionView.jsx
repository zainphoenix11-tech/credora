import { useState } from 'react'
import { FileText, Mic } from 'lucide-react'
import SpeakEntryFlow from './SpeakEntryFlow'
import TransactionForm from './TransactionForm'

export default function AddTransactionView({
  customers,
  transactions,
  prefillCustomerId,
  prefillType,
  initialMode = 'voice',
  onSaveTransaction,
  onQuickCreateCustomer,
  onCancel,
}) {
  const [entryMode, setEntryMode] = useState(initialMode)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div className="mode-switch-bar">
        <div className="tabs-bar" role="tablist" aria-label="Transaction entry mode">
          <button
            type="button"
            role="tab"
            aria-selected={entryMode === 'voice'}
            className={`tab-btn ${entryMode === 'voice' ? 'active' : ''}`}
            onClick={() => setEntryMode('voice')}
          >
            <Mic size={15} aria-hidden="true" />
            Speak / Smart Entry
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={entryMode === 'manual'}
            className={`tab-btn ${entryMode === 'manual' ? 'active' : ''}`}
            onClick={() => setEntryMode('manual')}
          >
            <FileText size={15} aria-hidden="true" />
            Standard Form
          </button>
        </div>
      </div>

      {entryMode === 'voice' ? (
        <SpeakEntryFlow
          key={`voice_${prefillCustomerId || 'none'}_${prefillType || 'sale'}`}
          customers={customers}
          transactions={transactions}
          defaultCustomerId={prefillCustomerId}
          defaultType={prefillType || 'sale'}
          onSave={onSaveTransaction}
          onQuickCreateCustomer={onQuickCreateCustomer}
          onCancel={onCancel}
        />
      ) : (
        <TransactionForm
          key={`manual_${prefillCustomerId || 'none'}_${prefillType || 'sale'}`}
          customers={customers}
          transactions={transactions}
          defaultCustomerId={prefillCustomerId}
          defaultType={prefillType || 'sale'}
          submitLabel="Save Transaction"
          onSubmit={onSaveTransaction}
          onQuickCreateCustomer={onQuickCreateCustomer}
          onCancel={onCancel}
        />
      )}
    </div>
  )
}
