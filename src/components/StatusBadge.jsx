import { STATUS_META } from '../utils/bookingUtils'
import { Badge } from './ui/primitives'

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || {
    label: status || 'Unknown',
    className: 'bg-slate-100 text-slate-700 ring-slate-200',
  }
  return <Badge className={meta.className}>{meta.label}</Badge>
}
