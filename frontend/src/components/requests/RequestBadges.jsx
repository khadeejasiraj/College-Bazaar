import { Clock3, CheckCircle2, XCircle, Ban, PackageCheck, ShoppingBag, ArrowLeftRight, HeartHandshake } from 'lucide-react';
import Badge from '../common/Badge';

const STATUS = {
  PENDING: { tone: 'amber', icon: Clock3, label: 'Pending' },
  ACCEPTED: { tone: 'brand', icon: CheckCircle2, label: 'Accepted' },
  REJECTED: { tone: 'red', icon: XCircle, label: 'Rejected' },
  CANCELLED: { tone: 'gray', icon: Ban, label: 'Cancelled' },
  COMPLETED: { tone: 'green', icon: PackageCheck, label: 'Completed' },
};
const TYPE = {
  PURCHASE: { tone: 'indigo', icon: ShoppingBag, label: 'Purchase' },
  EXCHANGE: { tone: 'sky', icon: ArrowLeftRight, label: 'Exchange' },
  DONATION: { tone: 'green', icon: HeartHandshake, label: 'Donation' },
};

export function RequestStatusBadge({ status, className }) {
  const s = STATUS[status];
  return s ? <Badge tone={s.tone} icon={s.icon} className={className}>{s.label}</Badge> : null;
}

export function RequestTypeBadge({ type, className }) {
  const t = TYPE[type];
  return t ? <Badge tone={t.tone} icon={t.icon} className={className}>{t.label}</Badge> : null;
}

export const requestTypeIcon = (type) => TYPE[type]?.icon;
