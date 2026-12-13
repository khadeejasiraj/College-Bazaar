import { Clock, BadgeCheck, XCircle } from 'lucide-react';
import Badge from '../common/Badge';

const MAP = { PENDING: ['amber', Clock, 'Pending'], APPROVED: ['green', BadgeCheck, 'Approved'], REJECTED: ['red', XCircle, 'Rejected'] };

export function VerificationBadge({ status }) {
  const [tone, icon, label] = MAP[status] || MAP.PENDING;
  return <Badge tone={tone} icon={icon}>{label}</Badge>;
}
