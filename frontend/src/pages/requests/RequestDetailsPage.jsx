import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight, Check, X, Ban, PackageCheck, Mail, Phone, Quote, CircleCheck, Circle, Lock, FileQuestion, Info } from 'lucide-react';
import Avatar from '../../components/common/Avatar';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import EmptyState from '../../components/common/EmptyState';
import Skeleton from '../../components/common/Skeleton';
import ProductThumb from '../../components/requests/ProductThumb';
import { RequestStatusBadge, RequestTypeBadge } from '../../components/requests/RequestBadges';
import { StatusBadge } from '../../components/products/ListingBadges';
import { useRequestActions } from '../../components/requests/useRequestActions';
import { requestService } from '../../services/requestService';
import { getErrorCode, getErrorMessage } from '../../services/api';
import { ACADEMIC_YEAR_LABELS, CONDITION_LABELS, REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS, formatDateTime, formatINR, priceLabel, shortId } from '../../utils/format';
import ContactSellerButton from '../../components/chat/ContactSellerButton';
import TransactionReviewPanel from '../../components/reviews/TransactionReviewPanel';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const ROLE_NAMES = {
  PURCHASE: { requester: 'Buyer', seller: 'Seller' },
  EXCHANGE: { requester: 'Requester', seller: 'Owner' },
  DONATION: { requester: 'Recipient', seller: 'Donor' },
};

function ProductBox({ product, label, fallbackTitle }) {
  return (
    <div className="flex gap-3.5 rounded-xl border border-line p-3">
      <ProductThumb src={product?.primaryImage} size="h-20 w-20" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        {product ? (
          <Link to={`/products/${product.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">{product.title}</Link>
        ) : <p className="truncate font-semibold text-ink">{fallbackTitle}</p>}
        {product && <p className="text-sm text-muted">{priceLabel(product)} · {CONDITION_LABELS[product.condition]}</p>}
        {product && <StatusBadge status={product.status} className="mt-1.5" />}
      </div>
    </div>
  );
}

function Party({ person, role, isYou, contactHidden }) {
  return (
    <div className="rounded-xl bg-gray-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{role}{isYou && ' (you)'}</p>
      <div className="mt-2 flex items-center gap-3">
        <Avatar src={person.profileImage} name={person.fullName} size="md" />
        <div className="min-w-0">
          {isYou ? <p className="truncate font-semibold text-ink">{person.fullName}</p> : <Link to={`/users/${person.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">{person.fullName}</Link>}
          <p className="truncate text-xs text-muted">{person.department || '—'}{person.academicYear ? ` · ${ACADEMIC_YEAR_LABELS[person.academicYear]}` : ''}</p>
        </div>
      </div>
      {!isYou && (person.email ? (
        <div className="mt-3 space-y-1.5 text-sm">
          <a href={`mailto:${person.email}`} className="flex items-center gap-2 break-all text-brand-700 hover:underline"><Mail className="h-4 w-4 shrink-0" />{person.email}</a>
          {person.phoneNumber && <a href={`tel:${person.phoneNumber}`} className="flex items-center gap-2 text-brand-700 hover:underline"><Phone className="h-4 w-4 shrink-0" />{person.phoneNumber}</a>}
        </div>
      ) : contactHidden && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3.5 w-3.5" />Contact details are shared after the seller accepts.</p>
      ))}
    </div>
  );
}

/** Progress: Requested → Accepted → Both confirmed → Completed. */
function Progress({ r }) {
  const steps = [
    { label: 'Requested', done: true },
    { label: 'Accepted', done: ['ACCEPTED', 'COMPLETED'].includes(r.status) },
    { label: `${ROLE_NAMES[r.requestType].requester} confirmed`, done: Boolean(r.confirmations.requester) },
    { label: `${ROLE_NAMES[r.requestType].seller} confirmed`, done: Boolean(r.confirmations.seller) },
    { label: 'Completed', done: r.status === 'COMPLETED' },
  ];
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Request progress">
      {steps.map((s) => (
        <li key={s.label} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${s.done ? 'bg-emerald-50 text-emerald-800' : 'bg-gray-50 text-muted'}`}>
          {s.done ? <CircleCheck className="h-4 w-4 shrink-0" /> : <Circle className="h-4 w-4 shrink-0" />}<span className="min-w-0">{s.label}</span>
        </li>
      ))}
    </ol>
  );
}

export default function RequestDetailsPage() {
  const { id } = useParams();
  const [state, setState] = useState({ loading: true });
  const r = state.request;
  useDocumentTitle(r ? `${REQUEST_TYPE_LABELS[r.requestType]} request` : 'Request');

  const load = useCallback(() => {
    requestService.get(id)
      .then((res) => setState({ loading: false, request: res.data.request }))
      .catch((e) => setState({ loading: false, error: getErrorMessage(e), code: getErrorCode(e) }));
  }, [id]);
  useEffect(() => { setState({ loading: true }); load(); }, [load]);
  const { act, dialog } = useRequestActions({ onDone: load });

  if (state.loading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-16 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (state.error) {
    if (['REQUEST_NOT_FOUND', 'NOT_REQUEST_PARTICIPANT', 'VALIDATION_ERROR'].includes(state.code)) {
      return <EmptyState icon={FileQuestion} title="Request not available" description={state.code === 'NOT_REQUEST_PARTICIPANT' ? 'Only the requester and the seller can view this request.' : 'This request does not exist.'} action={<Button to="/requests/mine">My Requests</Button>} />;
    }
    return <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{state.error}</Alert>;
  }

  const isSeller = r.viewerRole === 'SELLER';
  const can = (a) => r.allowedActions.includes(a);
  const names = ROLE_NAMES[r.requestType];
  const iConfirmed = Boolean(r.confirmations[isSeller ? 'seller' : 'requester']);
  const closed = ['REJECTED', 'CANCELLED'].includes(r.status);

  return (
    <div>
      <Link to={isSeller ? '/requests/incoming' : '/requests/mine'} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> {isSeller ? 'Incoming Requests' : 'My Requests'}
      </Link>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2"><RequestTypeBadge type={r.requestType} /><RequestStatusBadge status={r.status} /></div>
          <h1 className="mt-2 break-words text-2xl font-bold tracking-tight text-ink">{REQUEST_TYPE_LABELS[r.requestType]} request for “{r.productTitle}”</h1>
          <p className="mt-1 text-sm text-muted">Request ID <span className="font-mono font-semibold text-ink" title={r.id}>#{shortId(r.id)}</span> · Created {formatDateTime(r.createdAt)} · Updated {formatDateTime(r.updatedAt)}</p>
        </div>
      </div>

      {!closed && <div className="mb-6"><Progress r={r} /></div>}
      {r.status === 'REJECTED' && <Alert tone="error" className="mb-6" title={`The ${names.seller.toLowerCase()} rejected this request`}>{r.responseMessage || 'No reason was given.'}</Alert>}
      {r.status === 'CANCELLED' && (
        <Alert tone="warning" className="mb-6" title={r.cancelledBy === 'SYSTEM' ? 'Cancelled automatically' : `Cancelled by the ${r.cancelledBy === 'SELLER' ? names.seller.toLowerCase() : names.requester.toLowerCase()}`}>
          {r.cancelReason || 'No reason was given.'}
        </Alert>
      )}
      {r.status === 'COMPLETED' && <Alert tone="success" className="mb-6" title="Transaction completed">Both of you confirmed the handover on {formatDateTime(r.completedAt)}. It is now part of your transaction history.</Alert>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section className="card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-ink">Product{r.offeredProduct ? 's' : ''}</h2>
            <ProductBox product={r.product} fallbackTitle={r.productTitle} label={r.requestType === 'EXCHANGE' ? 'Requested product' : 'Product'} />
            {r.offeredProduct && (
              <>
                <div className="flex justify-center text-sky-600"><ArrowLeftRight className="h-5 w-5" aria-label="exchanged for" /></div>
                <ProductBox product={r.offeredProduct} label={`Offered by ${isSeller ? 'the requester' : 'you'}`} />
              </>
            )}
            {r.requestType === 'PURCHASE' && <p className="text-sm text-muted">Agreed price (at request time): <b className="text-ink">{formatINR(r.agreedPrice)}</b>. Pay the seller in person; College Bazaar does not process payments.</p>}
          </section>

          <section className="card space-y-4 p-5">
            <h2 className="text-sm font-semibold text-ink">Messages</h2>
            <div>
              <p className="text-xs font-medium text-muted">{names.requester}’s message</p>
              <p className="mt-1 flex gap-2 text-sm text-ink"><Quote className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" /><span className="whitespace-pre-line break-words">{r.message || <span className="text-muted">No message.</span>}</span></p>
            </div>
            {r.responseMessage && r.status !== 'REJECTED' && (
              <div>
                <p className="text-xs font-medium text-muted">{names.seller}’s reply</p>
                <p className="mt-1 whitespace-pre-line break-words text-sm text-ink">{r.responseMessage}</p>
              </div>
            )}
          </section>

          {r.history?.length > 0 && (
            <section className="card p-5">
              <h2 className="mb-3 text-sm font-semibold text-ink">Status history</h2>
              <ol className="relative space-y-4 border-l border-line pl-5">
                {r.history.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-500 ring-1 ring-brand-200" />
                    <p className="text-sm text-ink"><b>{REQUEST_STATUS_LABELS[h.newStatus]}</b>{h.previousStatus && <span className="text-muted"> (from {REQUEST_STATUS_LABELS[h.previousStatus].toLowerCase()})</span>}</p>
                    <p className="text-xs text-muted">{formatDateTime(h.createdAt)} · {h.changedBy ? h.changedBy.fullName : 'System'}</p>
                    {h.note && <p className="mt-0.5 text-xs text-muted">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-6">
          {['PENDING', 'ACCEPTED'].includes(r.status) && (
            <section className="card space-y-3 p-5">
              <h2 className="text-sm font-semibold text-ink">What's next</h2>
              {r.status === 'PENDING' && isSeller && <p className="text-sm text-muted">Accept to agree the deal, or reject it.</p>}
              {r.status === 'PENDING' && !isSeller && <p className="text-sm text-muted">Waiting for the {names.seller.toLowerCase()} to respond.</p>}
              {r.status === 'ACCEPTED' && (
                <p className="flex gap-1.5 text-sm text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  {iConfirmed ? 'You confirmed the handover. Waiting for the other person to confirm.' : 'Meet to hand over the item, then confirm here. The transaction completes when both of you confirm.'}
                </p>
              )}
              {r.status === 'ACCEPTED' && iConfirmed && <p className="text-xs text-muted">A confirmed handover can no longer be called off.</p>}
              <div className="flex flex-col gap-2 empty:hidden">
                {can('ACCEPT') && <Button variant="success" leftIcon={Check} onClick={() => act('ACCEPT', r)}>Accept</Button>}
                {can('REJECT') && <Button variant="danger-outline" leftIcon={X} onClick={() => act('REJECT', r)}>Reject</Button>}
                {can('CONFIRM_HANDOVER') && <Button leftIcon={PackageCheck} onClick={() => act('CONFIRM_HANDOVER', r)}>Confirm handover</Button>}
                {can('CANCEL') && <Button variant="outline" leftIcon={Ban} onClick={() => act('CANCEL', r)}>{r.status === 'ACCEPTED' ? 'Call off deal' : 'Cancel request'}</Button>}
              </div>
            </section>
          )}
          {r.status === 'COMPLETED' && (
            <TransactionReviewPanel transactionId={r.id} otherName={(isSeller ? r.requester : r.seller).fullName} productTitle={r.productTitle} />
          )}
          <section className="card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-ink">People</h2>
            <Party person={r.requester} role={names.requester} isYou={!isSeller} contactHidden={r.status === 'PENDING'} />
            <Party person={r.seller} role={names.seller} isYou={isSeller} contactHidden={r.status === 'PENDING'} />
            <ContactSellerButton
              requestId={r.id}
              size="md"
              className="w-full"
              label={`Message ${(isSeller ? r.requester : r.seller).fullName.split(' ')[0]}`}
            />
            <p className="text-xs text-muted">Chat about the item and the handover. Request status only changes with the buttons on this page.</p>
          </section>
        </aside>
      </div>
      {dialog}
    </div>
  );
}
