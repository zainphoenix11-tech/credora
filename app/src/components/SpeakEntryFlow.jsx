import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Info,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Wand2,
} from 'lucide-react'
import {
  computeCustomerStats,
  computeTransactionBalanceImpact,
  PAYMENT_METHODS,
} from '../utils/calculations'
import { formatCurrency, getTodayISO } from '../utils/format'
import {
  buildParsedDescription,
  parseVoiceTransaction,
  VOICE_LANGUAGES,
} from '../utils/voiceParser'
import { runTransactionSafetyChecks } from '../utils/safetyChecker'
import SafetyCheckModal from './SafetyCheckModal'

const STATUS_OPTIONS = [
  { value: 'Paid', label: 'Paid', Icon: CheckCircle2 },
  { value: 'Credit', label: 'Credit', Icon: Clock },
  { value: 'Confirmed', label: 'Confirmed', Icon: ShieldCheck },
  { value: 'Disputed', label: 'Disputed', Icon: AlertTriangle },
]

const UNIT_OPTIONS = ['kg', 'g', 'litre', 'ml', 'packet', 'bag', 'box', 'bottle', 'dozen', 'pcs']

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

function ConfidenceTag({ level }) {
  if (!level) return null
  const label =
    level === 'high' ? 'Detected' : level === 'medium' ? 'Check' : 'Needs input'
  return <span className={`conf-tag ${level}`}>{label}</span>
}

export default function SpeakEntryFlow({
  customers,
  transactions,
  defaultCustomerId = '',
  defaultType = 'sale',
  compact = false,
  onSave,
  onQuickCreateCustomer,
  onCancel,
}) {
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), [])
  const recognitionRef = useRef(null)
  const transcriptRef = useRef('')

  const [languageCode, setLanguageCode] = useState('en-IN')
  const [activeLangUsed, setActiveLangUsed] = useState('en-IN')
  const [usedFallbackLocale, setUsedFallbackLocale] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interimText, setInterimText] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [voiceMessage, setVoiceMessage] = useState(null)

  // Step state: 'speak' | 'verify'
  const [step, setStep] = useState('speak')
  const [parsedMeta, setParsedMeta] = useState(null)

  // Editable Verify fields
  const [type, setType] = useState(defaultType)
  const [customerId, setCustomerId] = useState(defaultCustomerId || '')
  const [newCustomerName, setNewCustomerName] = useState('')
  const [item, setItem] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('kg')
  const [unitPrice, setUnitPrice] = useState('')
  const [totalAmount, setTotalAmount] = useState('')
  const [status, setStatus] = useState(defaultType === 'payment' ? 'Paid' : 'Credit')
  const [paymentMethod, setPaymentMethod] = useState(
    defaultType === 'payment' ? 'Cash' : 'Pending',
  )
  const [date, setDate] = useState(getTodayISO())
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [safetyModal, setSafetyModal] = useState(null)

  const activeLanguage = useMemo(
    () => VOICE_LANGUAGES.find((l) => l.code === languageCode) || VOICE_LANGUAGES[0],
    [languageCode],
  )

  const customerStats = useMemo(
    () => computeCustomerStats(customers, transactions).byId,
    [customers, transactions],
  )

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null
        recognitionRef.current.onerror = null
        recognitionRef.current.onend = null
        recognitionRef.current.stop()
      } catch {
        // Ignore stop errors if already ended
      }
      recognitionRef.current = null
    }
    setIsListening(false)
    setInterimText('')
  }, [])

  useEffect(() => {
    transcriptRef.current = transcript
  }, [transcript])

  useEffect(() => {
    return () => stopListening()
  }, [stopListening])

  const applyParsedResult = useCallback(
    (rawText) => {
      const parsed = parseVoiceTransaction(rawText, customers)
      if (!parsed) {
        setVoiceMessage({
          tone: 'warn',
          text: 'Speak or type a sentence first, then click Understand.',
        })
        return
      }

      setParsedMeta(parsed)
      setType(parsed.type)
      if (parsed.customerId) {
        setCustomerId(parsed.customerId)
        setNewCustomerName('')
      } else if (defaultCustomerId && !parsed.customerName) {
        setCustomerId(defaultCustomerId)
        setNewCustomerName('')
      } else {
        setCustomerId('__new__')
        setNewCustomerName(parsed.customerName)
      }

      setItem(parsed.item)
      setQuantity(parsed.quantity !== '' ? String(parsed.quantity) : '')
      setUnit(parsed.unit || 'kg')
      setUnitPrice(parsed.unitPrice !== '' ? String(parsed.unitPrice) : '')
      setTotalAmount(parsed.totalAmount !== '' ? String(parsed.totalAmount) : '')
      setStatus(parsed.status)
      setPaymentMethod(parsed.paymentMethod)
      setNotes(parsed.rawText)
      setFormError('')
      setStep('verify')
      setVoiceMessage({
        tone: 'info',
        text: 'Parsed into editable fields below. Review and fix anything before saving.',
      })
    },
    [customers, defaultCustomerId],
  )

  const startRecognition = useCallback(
    (requestedLang, isFallback = false) => {
      const Ctor = getSpeechRecognitionCtor()
      if (!Ctor) {
        setVoiceMessage({
          tone: 'warn',
          text: 'Voice input is not supported in this browser. Type or paste the entry in the text box instead.',
        })
        return
      }

      const runLocale = (locale, fallbackMode) => {
        stopListening()
        const recognition = new Ctor()
        recognition.lang = locale
        recognition.continuous = false
        recognition.interimResults = true
        recognition.maxAlternatives = 1

        let finalCaptured = ''
        recognitionRef.current = recognition
        setActiveLangUsed(locale)
        setIsListening(true)
        setInterimText('')
        setVoiceMessage({
          tone: 'listening',
          text: fallbackMode
            ? `Listening with fallback locale ${locale}… speak clearly.`
            : `Listening in ${activeLanguage.label} (${locale})… tap Stop when done.`,
        })

        recognition.onresult = (event) => {
          let interim = ''
          let finalized = ''
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const piece = event.results[i][0]?.transcript || ''
            if (event.results[i].isFinal) {
              finalized += `${piece} `
            } else {
              interim += piece
            }
          }
          if (finalized) {
            finalCaptured = `${finalCaptured} ${finalized}`.trim()
            const combined = `${transcriptRef.current ? `${transcriptRef.current} ` : ''}${finalized.trim()}`.trim()
            transcriptRef.current = combined
            setTranscript(combined)
          }
          setInterimText(interim)
        }

        recognition.onerror = (event) => {
          const err = event?.error
          // Urdu ur-IN -> ur-PK automatic fallback when unsupported
          if (
            err === 'language-not-supported' &&
            !fallbackMode &&
            activeLanguage.fallbacks.length > 1
          ) {
            const fallbackCode = activeLanguage.fallbacks[1]
            setUsedFallbackLocale(true)
            runLocale(fallbackCode, true)
            return
          }

          stopListening()
          if (err === 'not-allowed' || err === 'service-not-allowed') {
            setVoiceMessage({
              tone: 'error',
              text: 'Microphone permission was denied. Allow mic access in your browser settings or type the entry below.',
            })
          } else if (err === 'no-speech') {
            setVoiceMessage({
              tone: 'warn',
              text: 'No speech detected. Try again closer to the microphone or type the entry below.',
            })
          } else if (err === 'network') {
            setVoiceMessage({
              tone: 'warn',
              text: 'Browser speech service is unavailable offline. Type or paste your sentence in the box below.',
            })
          } else if (err === 'language-not-supported') {
            setVoiceMessage({
              tone: 'warn',
              text: `Speech recognition for ${locale} is not installed on this device. You can still type in this language and parse it below.`,
            })
          } else {
            setVoiceMessage({
              tone: 'warn',
              text: 'Could not capture audio. Please try again or type your transaction below.',
            })
          }
        }

        recognition.onend = () => {
          setIsListening(false)
          setInterimText('')
          recognitionRef.current = null
          const combinedText = (transcriptRef.current || finalCaptured).trim()
          if (finalCaptured.trim() && combinedText) {
            applyParsedResult(combinedText)
          }
        }

        try {
          recognition.start()
        } catch {
          stopListening()
          setVoiceMessage({
            tone: 'warn',
            text: 'Could not start microphone right now. Please type the entry below.',
          })
        }
      }

      runLocale(requestedLang, isFallback)
    },
    [activeLanguage, applyParsedResult, stopListening],
  )

  const handleMicToggle = () => {
    if (isListening) {
      stopListening()
      if (transcript.trim()) {
        applyParsedResult(transcript.trim())
      }
      return
    }
    setUsedFallbackLocale(false)
    startRecognition(languageCode, false)
  }

  const handleQuantityChange = (val) => {
    setQuantity(val)
    const q = Number(val)
    const up = Number(unitPrice)
    const tot = Number(totalAmount)
    if (Number.isFinite(q) && q > 0) {
      if (Number.isFinite(up) && up > 0) {
        setTotalAmount(String(Math.round(q * up * 100) / 100))
      } else if (Number.isFinite(tot) && tot > 0) {
        setUnitPrice(String(Math.round((tot / q) * 100) / 100))
      }
    }
  }

  const handleUnitPriceChange = (val) => {
    setUnitPrice(val)
    const up = Number(val)
    const q = Number(quantity)
    if (Number.isFinite(up) && up > 0 && Number.isFinite(q) && q > 0) {
      setTotalAmount(String(Math.round(q * up * 100) / 100))
    }
  }

  const handleTotalChange = (val) => {
    setTotalAmount(val)
    const tot = Number(val)
    const q = Number(quantity)
    if (Number.isFinite(tot) && tot > 0 && Number.isFinite(q) && q > 0) {
      setUnitPrice(String(Math.round((tot / q) * 100) / 100))
    }
  }

  const handleReset = () => {
    stopListening()
    setTranscript('')
    setParsedMeta(null)
    setStep('speak')
    setVoiceMessage(null)
    setFormError('')
    setItem('')
    setQuantity('')
    setUnitPrice('')
    setTotalAmount('')
    setNewCustomerName('')
    setNotes('')
    setReference('')
    setUsedFallbackLocale(false)
  }

  const commitSave = (safetyWarnings = []) => {
    const parsedTotal = Number(totalAmount)
    let resolvedCustomerId = customerId
    let resolvedCustomerName = ''
    if (!resolvedCustomerId || resolvedCustomerId === '__new__') {
      const trimmedName = newCustomerName.trim()
      const created = onQuickCreateCustomer({
        name: trimmedName,
        phone: '',
        businessName: '',
        creditLimit: 10000,
        notes: 'Created from quick voice/text entry',
      })
      resolvedCustomerId = created.id
      resolvedCustomerName = created.name
    } else {
      resolvedCustomerName =
        customers.find((c) => c.id === resolvedCustomerId)?.name || ''
    }

    const descriptionSummary = buildParsedDescription({
      type,
      item,
      quantity,
      unit,
      unitPrice,
      totalAmount: parsedTotal,
    })

    setSafetyModal(null)
    setFormError('')
    onSave({
      customerId: resolvedCustomerId,
      customerNameHint: resolvedCustomerName,
      type,
      amount: Math.round(parsedTotal * 100) / 100,
      date,
      status,
      paymentMethod,
      reference: reference.trim(),
      description:
        notes.trim() && notes.trim() !== descriptionSummary
          ? `${descriptionSummary} — ${notes.trim()}`
          : descriptionSummary,
      item: item.trim(),
      quantity: quantity !== '' ? Number(quantity) : null,
      unit: quantity !== '' ? unit : null,
      unitPrice: unitPrice !== '' ? Number(unitPrice) : null,
      transcript: transcript.trim(),
      entryLanguage: activeLangUsed || languageCode,
      entrySource: transcript.trim() ? 'voice-text' : 'manual',
      safetyWarnings,
    })
  }

  const handleSaveEntry = (event) => {
    event.preventDefault()
    setFormError('')

    const existingCustomer =
      customerId && customerId !== '__new__'
        ? customers.find((c) => c.id === customerId)
        : null
    const draftCustomerName =
      existingCustomer?.name || (customerId === '__new__' ? newCustomerName.trim() : '')

    const draftForCheck = {
      customerId: existingCustomer?.id || '',
      type,
      item: item.trim(),
      quantity,
      unit,
      unitPrice,
      amount: totalAmount,
      date,
      status,
    }

    const report = runTransactionSafetyChecks(draftForCheck, transactions, {
      customerName: draftCustomerName,
    })

    if (!report.ok) {
      setSafetyModal({
        report,
        draftSummary: {
          customerName: draftCustomerName,
          amount: totalAmount,
          status,
          item: item.trim(),
        },
      })
      return
    }

    commitSave([])
  }

  const selectedCustomerStat =
    customerId && customerId !== '__new__' ? customerStats.get(customerId) : null
  const previewImpact = computeTransactionBalanceImpact({
    type,
    status,
    amount: Number(totalAmount) || 0,
  })
  const projectedBalance = Math.max(
    0,
    (selectedCustomerStat?.rawBalance || 0) + previewImpact,
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* 4-Step Visual Progress: Speak -> Understand -> Verify -> Save */}
      <div className="flow-stepper" role="list" aria-label="Entry workflow steps">
        <div className={`flow-step ${step === 'speak' ? 'active' : 'done'}`} role="listitem">
          <span className="flow-step-num">1</span>
          <span>Speak / Type</span>
        </div>
        <div className={`flow-step ${parsedMeta ? 'done' : ''}`} role="listitem">
          <span className="flow-step-num">2</span>
          <span>Understand</span>
        </div>
        <div className={`flow-step ${step === 'verify' ? 'active' : ''}`} role="listitem">
          <span className="flow-step-num">3</span>
          <span>Verify Fields</span>
        </div>
        <div className="flow-step" role="listitem">
          <span className="flow-step-num">4</span>
          <span>Save to Ledger</span>
        </div>
      </div>

      {/* Step 1: Speak / Type */}
      <section className="speak-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <Mic size={17} color="var(--accent-icon)" aria-hidden="true" />
              Speak or Type Entry
            </h2>
            <p className="card-subtitle">
              Choose Hindi, Kannada, Urdu, or English/Mixed — runs locally with zero APIs.
            </p>
          </div>
          {step === 'verify' || transcript ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleReset}>
              <RotateCcw size={14} aria-hidden="true" />
              Reset
            </button>
          ) : null}
        </div>

        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Language Selection */}
          <div className="lang-row" role="group" aria-label="Speech and parsing language">
            {VOICE_LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                type="button"
                className={`lang-pill ${languageCode === lang.code ? 'active' : ''}`}
                onClick={() => {
                  if (isListening) stopListening()
                  setLanguageCode(lang.code)
                  setActiveLangUsed(lang.code)
                }}
              >
                {lang.nativeLabel}
              </button>
            ))}
          </div>

          {!speechSupported ? (
            <div className="voice-notice warn" role="status">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
              <span>
                Web Speech API is not supported in this browser (try Chrome/Edge for voice).
                You can still type or paste Hindi, Kannada, Urdu, or mixed text below and
                click <strong>Understand</strong>.
              </span>
            </div>
          ) : null}

          <div className="speak-input-row">
            <button
              type="button"
              className={`mic-btn ${isListening ? 'listening' : ''}`}
              disabled={!speechSupported}
              onClick={handleMicToggle}
              aria-pressed={isListening}
              aria-label={isListening ? 'Stop listening' : 'Start voice input'}
            >
              {isListening ? <MicOff size={22} /> : <Mic size={22} />}
              <span>{isListening ? 'Stop' : 'Speak'}</span>
            </button>

            <textarea
              className="transcript-box"
              dir="auto"
              placeholder={activeLanguage.placeholder}
              value={interimText ? `${transcript}${transcript ? ' ' : ''}${interimText}` : transcript}
              onChange={(e) => setTranscript(e.target.value)}
              aria-label="Transaction sentence input"
            />
          </div>

          {voiceMessage ? (
            <div className={`voice-notice ${voiceMessage.tone}`} role="status">
              <Info size={16} style={{ flexShrink: 0, marginTop: '1px' }} aria-hidden="true" />
              <span>{voiceMessage.text}</span>
            </div>
          ) : null}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <div className="example-chips" aria-label="Try an example sentence">
              {activeLanguage.examples.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  className="example-chip"
                  onClick={() => {
                    setTranscript(ex.text)
                    applyParsedResult(ex.text)
                  }}
                >
                  Try: {ex.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              disabled={!transcript.trim()}
              onClick={() => applyParsedResult(transcript)}
            >
              <Wand2 size={16} aria-hidden="true" />
              Understand Entry
            </button>
          </div>
        </div>
      </section>

      {/* Step 3 & 4: Verify & Save Editable Form */}
      {step === 'verify' ? (
        <form onSubmit={handleSaveEntry} className="card" noValidate>
          <div className="card-header">
            <div>
              <h2 className="card-title">
                <Sparkles size={17} color="var(--accent-icon)" aria-hidden="true" />
                Verify Extracted Details
              </h2>
              <p className="card-subtitle">
                Fix any extraction mistake below before saving to your local ledger.
              </p>
            </div>
            {usedFallbackLocale ? (
              <span className="demo-tag">Fallback: {activeLangUsed}</span>
            ) : null}
          </div>

          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {parsedMeta?.warnings?.length > 0 ? (
              <div className="warning-list" role="status">
                <strong>Please double-check:</strong>
                <ul>
                  {parsedMeta.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="verify-grid">
              {/* Entry Type */}
              <div className="form-field span-3">
                <span className="form-label">Entry Type</span>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={`segmented-btn ${type === 'sale' ? 'active' : ''}`}
                    onClick={() => setType('sale')}
                  >
                    <ArrowUpRight size={15} aria-hidden="true" />
                    Sale / Item Given
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${type === 'payment' ? 'active payment-mode' : ''}`}
                    onClick={() => {
                      setType('payment')
                      if (status === 'Credit') setStatus('Paid')
                    }}
                  >
                    <ArrowDownLeft size={15} aria-hidden="true" />
                    Payment Received
                  </button>
                </div>
              </div>

              {/* Customer */}
              <div className="form-field span-2">
                <label className="form-label" htmlFor="verify-customer">
                  <span>Customer</span>
                  <ConfidenceTag level={parsedMeta?.customerConfidence} />
                </label>
                <select
                  id="verify-customer"
                  className="form-select"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.businessName ? ` — ${c.businessName}` : ''}
                    </option>
                  ))}
                  <option value="__new__">+ Create new customer</option>
                </select>
              </div>

              {/* Date */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-date">
                  Date
                </label>
                <input
                  id="verify-date"
                  type="date"
                  className="form-input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>

              {/* New customer name field when unmatched */}
              {customerId === '__new__' ? (
                <div className="form-field span-3">
                  <label className="form-label" htmlFor="verify-new-cust">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <UserPlus size={14} color="var(--accent-icon)" aria-hidden="true" />
                      New Customer Name (will be created on save)
                    </span>
                  </label>
                  <input
                    id="verify-new-cust"
                    type="text"
                    dir="auto"
                    className="form-input"
                    placeholder="Enter customer name"
                    value={newCustomerName}
                    onChange={(e) => setNewCustomerName(e.target.value)}
                  />
                </div>
              ) : null}

              {/* Item */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-item">
                  <span>Item</span>
                  <ConfidenceTag level={type === 'sale' ? parsedMeta?.itemConfidence : null} />
                </label>
                <input
                  id="verify-item"
                  type="text"
                  dir="auto"
                  className="form-input"
                  placeholder="e.g. rice, oil, sugar"
                  value={item}
                  onChange={(e) => setItem(e.target.value)}
                />
              </div>

              {/* Quantity */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-qty">
                  <span>Quantity</span>
                  <ConfidenceTag level={parsedMeta?.quantityConfidence === 'high' ? 'high' : null} />
                </label>
                <input
                  id="verify-qty"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  className="form-input"
                  placeholder="e.g. 2"
                  value={quantity}
                  onChange={(e) => handleQuantityChange(e.target.value)}
                />
              </div>

              {/* Unit */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-unit">
                  Unit
                </label>
                <select
                  id="verify-unit"
                  className="form-select"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              {/* Unit Price */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-unit-price">
                  <span>Unit Price (₹/{unit})</span>
                </label>
                <input
                  id="verify-unit-price"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className="form-input"
                  placeholder="Auto-calculated"
                  value={unitPrice}
                  onChange={(e) => handleUnitPriceChange(e.target.value)}
                />
              </div>

              {/* Total Amount */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-total">
                  <span>Total Amount (₹) *</span>
                  <ConfidenceTag level={parsedMeta?.amountConfidence} />
                </label>
                <input
                  id="verify-total"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  className="form-input"
                  style={{ fontWeight: 700 }}
                  placeholder="0.00"
                  value={totalAmount}
                  onChange={(e) => handleTotalChange(e.target.value)}
                />
              </div>

              {/* Payment Method */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-method">
                  Payment Method
                </label>
                <select
                  id="verify-method"
                  className="form-select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Status */}
              <div className="form-field span-3">
                <div className="form-label">
                  <span>Payment Status</span>
                  <ConfidenceTag level={parsedMeta?.statusConfidence} />
                </div>
                <div className="status-choice-grid" role="group" aria-label="Payment status">
                  {STATUS_OPTIONS.map((opt) => {
                    const Icon = opt.Icon
                    const active = status === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className={`status-choice-btn ${active ? `active ${opt.value.toLowerCase()}` : ''}`}
                        onClick={() => {
                          setStatus(opt.value)
                          if (opt.value === 'Credit' || opt.value === 'Disputed') {
                            setPaymentMethod('Pending')
                          } else if (paymentMethod === 'Pending') {
                            setPaymentMethod('Cash')
                          }
                        }}
                      >
                        <Icon size={14} aria-hidden="true" />
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Reference & Notes */}
              <div className="form-field">
                <label className="form-label" htmlFor="verify-ref">
                  Reference / Bill #
                </label>
                <input
                  id="verify-ref"
                  type="text"
                  className="form-input"
                  placeholder="Optional"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>

              <div className="form-field span-2">
                <label className="form-label" htmlFor="verify-notes">
                  Original Transcript / Note
                </label>
                <input
                  id="verify-notes"
                  type="text"
                  dir="auto"
                  className="form-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            {selectedCustomerStat ? (
              <div className="preview-total">
                <span>
                  {selectedCustomerStat.customer.name}&apos;s balance:{' '}
                  {formatCurrency(selectedCustomerStat.outstandingCredit)} → Projected
                </span>
                <strong>{formatCurrency(projectedBalance)}</strong>
              </div>
            ) : null}

            {formError ? (
              <p className="form-error" role="alert">
                {formError}
              </p>
            ) : null}

            <div className="form-actions" style={{ justifyContent: compact ? 'space-between' : 'flex-end' }}>
              {onCancel ? (
                <button type="button" className="btn btn-secondary" onClick={onCancel}>
                  Cancel
                </button>
              ) : null}
              <button type="submit" className="btn btn-primary">
                <CheckCircle2 size={16} aria-hidden="true" />
                Save Verified Entry
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {safetyModal ? (
        <SafetyCheckModal
          report={safetyModal.report}
          draftSummary={safetyModal.draftSummary}
          onEditDetails={() => setSafetyModal(null)}
          onClose={() => setSafetyModal(null)}
          onApproveAnyway={() =>
            commitSave(safetyModal.report.warnings.map((w) => w.title))
          }
        />
      ) : null}
    </div>
  )
}
