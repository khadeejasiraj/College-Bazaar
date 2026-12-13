import { Link } from 'react-router-dom';
import { ArrowLeftRight, Check, X, Eye, Ban, Quote, PackageCheck } from 'lucide-react';
import Avatar from '../common/Avatar';
import Button from '../common/Button';
import ProductThumb from './ProductThumb';
import { RequestStatusBadge, RequestTypeBadge } from './RequestBadges';
import { ACADEMIC_YEAR_LABELS, formatDate, formatINR, timeAgo } from '../../utils/format';

/**
 * One request in Incoming Requests / My Requests.
 * `perspective` is 'incoming' (I am the seller) or 'mine' (I am the requester).
 * `onAction(action, request)` opens the matching confirmation dialog.
 */
export default function RequestCard({ request: r, perspective, onAction }) {
  const other = perspective === 'incoming' ? r.requester : r.seller;
  const can = (a) => r.allowedActions.includes(a);
  const detailsHref = `/requests/${r.id}`;
  return (
    <article className="card p-4 sm:p-5" data-testid="request-card">
      <div className="flex flex-wrap items-center gap-2">
        <RequestTypeBadge type={r.requestType} />
        <RequestStatusBadge status={r.status} />
        <span className="ml-auto text-xs text-muted" title={formatDate(r.createdAt)}>Requested {timeAgo(r.createdAt)}</span>
      </div>

      <div className="mt-3 flex gap-3.5">
        <Link to={r.product ? `/products/${r.product.id}` : detailsHref} className="shrink-0"><ProductThumb src={r.product?.primaryImage} /></Link>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-ink"><Link to={detailsHref} className="hover:text-brand-700">{r.product?.title || r.productTitle}</Link></h3>
          <p className="text-sm text-muted">
            {r.requestType === 'PURCHASE' ? <>Price <b className="text-ink">{formatINR(r.agreedPrice)}</b></> : r.requestType === 'DONATION' ? <b className="text-emerald-600">FREE</b> : 'Exchange offer'}
            {r.product?.category && <> · {r.product.category.name}</>}
          </p>
          {r.offeredProduct && (
            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-sky-800">
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{perspective === 'incoming' ? 'Offers' : 'You offered'}: <b>{r.offeredProduct.title}</b></span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-gray-50 p-2.5">
        <Avatar src={other?.profileImage} name={other?.fullName} size="sm" />
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium text-ink"><span className="font-normal text-muted">{perspective === 'incoming' ? 'From ' : 'Seller: '}</span>{other?.fullName}</p>
          <p className="truncate text-xs text-muted">{other?.department || '—'}{other?.academicYear ? ` · ${ACADEMIC_YEAR_LABELS[other.academicYear]}` : ''}</p>
        </div>
      </div>

      {r.message && (
        <p className="mt-3 flex gap-2 text-sm text-ink"><Quote className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" /><span className="line-clamp-3 break-words">{r.message}</span></p>
      )}
      {r.responseMessage && (
        <p className="mt-2 rounded-lg border-l-2 border-brand-300 bg-brand-50/50 px-3 py-1.5 text-sm text-ink">
          <span className="block text-xs font-semibold text-brand-700">{perspective === 'incoming' ? 'Your reply' : 'Seller replied'}</span>
          <span className="break-words">{r.responseMessage}</span>
        </p>
      )}
      {r.status === 'CANCELLED' && r.cancelReason && <p className="mt-2 text-xs text-muted">Cancelled: {r.cancelReason}</p>}
      {r.status === 'ACCEPTED' && (
        <p className="mt-2 text-xs font-medium text-brand-700">
          Handover: {r.confirmations.requester && r.confirmations.seller ? 'both confirmed' : r.confirmations[perspective === 'incoming' ? 'seller' : 'requester'] ? 'you confirmed, waiting for the other person' : 'arrange the handover, then confirm it'}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
        {can('ACCEPT') && <Button size="sm" variant="success" leftIcon={Check} onClick={() => onAction('ACCEPT', r)}>Accept</Button>}
        {can('REJECT') && <Button size="sm" variant="danger-outline" leftIcon={X} onClick={() => onAction('REJECT', r)}>Reject</Button>}
        {can('CONFIRM_HANDOVER') && <Button size="sm" leftIcon={PackageCheck} onClick={() => onAction('CONFIRM_HANDOVER', r)}>Confirm handover</Button>}
        {can('CANCEL') && <Button size="sm" variant="outline" leftIcon={Ban} onClick={() => onAction('CANCEL', r)}>{r.status === 'ACCEPTED' ? 'Call off' : 'Cancel request'}</Button>}
        <Button size="sm" variant="ghost" leftIcon={Eye} to={detailsHref} className="ml-auto">View Details</Button>
      </div>
    </article>
  );
}

export function RequestCardSkeleton() {
  return (
    <div className="card space-y-3 p-5" aria-hidden>
      <div className="flex gap-2"><div className="h-5 w-20 animate-pulse rounded-full bg-gray-200/70" /><div className="h-5 w-16 animate-pulse rounded-full bg-gray-200/70" /></div>
      <div className="flex gap-3"><div className="h-16 w-16 animate-pulse rounded-xl bg-gray-200/70" /><div className="flex-1 space-y-2"><div className="h-4 w-2/3 animate-pulse rounded bg-gray-200/70" /><div className="h-3 w-1/3 animate-pulse rounded bg-gray-200/70" /></div></div>
      <div className="h-12 animate-pulse rounded-xl bg-gray-200/70" />
    </div>
  );
}
