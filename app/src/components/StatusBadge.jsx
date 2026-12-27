import { AlertTriangle, CheckCircle2, Clock, ShieldCheck } from 'lucide-react'

const STATUS_META = {
  Paid: {
    className: 'paid',
    Icon: CheckCircle2,
    label: 'Paid',
  },
  Confirmed: {
    className: 'confirmed',
    Icon: ShieldCheck,
    label: 'Confirmed',
  },
  Credit: {
    className: 'credit',
    Icon: Clock,
    label: 'Credit',
  },
  Disputed: {
    className: 'disputed',
    Icon: AlertTriangle,
    label: 'Disputed',
  },
}

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.Paid
  const Icon = meta.Icon

  return (
    <span className={`status-badge ${meta.className}`}>
      <Icon size={13} aria-hidden="true" />
      {meta.label}
    </span>
  )
}
