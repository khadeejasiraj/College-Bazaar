import { Tag, Repeat, Gift, CheckCircle2, Archive, CircleDot, HeartHandshake, ArrowLeftRight } from 'lucide-react';
import Badge from '../common/Badge';

const TYPE = {
  FOR_SALE: { tone: 'brand', icon: Tag, label: 'For Sale' },
  FOR_EXCHANGE: { tone: 'sky', icon: Repeat, label: 'Exchange' },
  FREE_DONATION: { tone: 'green', icon: Gift, label: 'Free Donation' },
};
const STATUS = {
  ACTIVE: { tone: 'green', icon: CircleDot, label: 'Active' },
  SOLD: { tone: 'amber', icon: CheckCircle2, label: 'Sold' },
  ARCHIVED: { tone: 'gray', icon: Archive, label: 'Archived' },
  DONATED: { tone: 'green', icon: HeartHandshake, label: 'Donated' },
  EXCHANGED: { tone: 'sky', icon: ArrowLeftRight, label: 'Exchanged' },
};

export const ListingTypeBadge = ({ type, className }) => {
  const t = TYPE[type];
  return t ? <Badge tone={t.tone} icon={t.icon} className={className}>{t.label}</Badge> : null;
};

export const StatusBadge = ({ status, className }) => {
  const s = STATUS[status];
  return s ? <Badge tone={s.tone} icon={s.icon} className={className}>{s.label}</Badge> : null;
};
