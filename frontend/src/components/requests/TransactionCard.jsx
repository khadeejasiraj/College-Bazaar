import { Link } from 'react-router-dom';
import { ArrowLeftRight, CalendarCheck } from 'lucide-react';
import Avatar from '../common/Avatar';
import ProductThumb from './ProductThumb';
import { RequestStatusBadge, RequestTypeBadge } from './RequestBadges';
import { TRANSACTION_ROLE_LABELS, formatDate, formatINR } from '../../utils/format';

export default function TransactionCard({ tx }) {
  return (
    <article className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center" data-testid="transaction-card">
      <div className="flex min-w-0 flex-1 gap-3.5">
        <ProductThumb src={tx.product?.primaryImage} />
        <div className="min-w-0">
          <div className="flex flex-wrap gap-1.5"><RequestTypeBadge type={tx.requestType} /><RequestStatusBadge status={tx.status} /></div>
          <h3 className="mt-1.5 truncate text-[15px] font-semibold text-ink"><Link to={`/requests/${tx.id}`} className="hover:text-brand-700">{tx.productTitle}</Link></h3>
          <p className="text-sm text-muted">
            You were the <b className="text-ink">{TRANSACTION_ROLE_LABELS[tx.role]?.toLowerCase()}</b>
            {tx.requestType === 'PURCHASE' && <> · {formatINR(tx.agreedPrice)}</>}
            {tx.requestType === 'DONATION' && <> · <span className="text-emerald-600">Free</span></>}
          </p>
          {tx.offeredProduct && <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-sky-800"><ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />Swapped for {tx.offeredProduct.titleAtRequest || tx.offeredProduct.title}</p>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line pt-3 sm:w-64 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
        <span className="flex min-w-0 items-center gap-2 text-sm">
          <Avatar src={tx.otherParty?.profileImage} name={tx.otherParty?.fullName} size="xs" />
          <span className="truncate text-ink">{tx.otherParty?.fullName}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted"><CalendarCheck className="h-3.5 w-3.5" />{formatDate(tx.completedAt)}</span>
      </div>
    </article>
  );
}
