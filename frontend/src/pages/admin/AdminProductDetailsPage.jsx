import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ImageOff, RotateCcw, ShieldAlert, Trash2, Star, Info } from 'lucide-react';
import Avatar from '../../components/common/Avatar';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Badge from '../../components/common/Badge';
import Skeleton from '../../components/common/Skeleton';
import { ListingTypeBadge, StatusBadge } from '../../components/products/ListingBadges';
import { AccountStatusBadge, AuditList, ErrorAlert, OpenReportsBadge, Panel, RemovedBadge, ReportStatusBadge, useAdminData } from '../../components/admin/AdminUI';
import ProductModerationDialogs from '../../components/admin/ProductModerationDialogs';
import { REPORT_CATEGORY_LABELS } from '../../components/admin/adminLabels';
import { adminService } from '../../services/adminService';
import { assetUrl } from '../../services/api';
import {
  ACADEMIC_YEAR_LABELS, CLOSED_STATUSES, CONDITION_LABELS, REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS,
  formatDate, formatDateTime, formatINR, priceLabel, productAgeLabel, timeAgo,
} from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const TX_TONE = { PENDING: 'amber', ACCEPTED: 'sky', COMPLETED: 'green', REJECTED: 'red', CANCELLED: 'gray' };

function Gallery({ images, title }) {
  const [i, setI] = useState(0);
  if (!images?.length) {
    return <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-gray-100 text-muted"><ImageOff className="h-10 w-10" aria-label="No images" /></div>;
  }
  const cur = images[Math.min(i, images.length - 1)];
  return (
    <div>
      <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-gray-100">
        <img src={assetUrl(cur.imageUrl)} alt={`${title} — image ${i + 1} of ${images.length}`} className="h-full w-full object-contain" />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((im, idx) => (
            <button key={im.id || im.imageUrl} type="button" onClick={() => setI(idx)} aria-label={`Show image ${idx + 1}`} aria-pressed={idx === i}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg ring-2 ${idx === i ? 'ring-brand-500' : 'ring-transparent'}`}>
              <img src={assetUrl(im.imageUrl)} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words text-sm font-medium text-ink">{value ?? '—'}</dd>
    </div>
  );
}

export default function AdminProductDetailsPage() {
  const { id } = useParams();
  const { data, error, reload } = useAdminData(() => adminService.product(id).then((r) => r.data), [id]);
  const [action, setAction] = useState(null);
  const p = data?.product;
  useDocumentTitle(p ? `${p.title} · Products` : 'Listing');

  const back = <Button to="/admin/products" variant="ghost" size="sm" leftIcon={ArrowLeft} className="-ml-2 mb-4">All listings</Button>;
  if (error) return <div>{back}<ErrorAlert error={error} onRetry={reload} /></div>;
  if (!data) {
    return (
      <div className="space-y-5">
        {back}
        <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="aspect-[4/3] w-full" /><Skeleton className="h-72 w-full" /></div>
      </div>
    );
  }

  const closed = CLOSED_STATUSES.includes(p.status);
  const { seller, sellerRating } = data;
  const openReports = data.reports.filter((r) => r.status === 'PENDING' || r.status === 'UNDER_REVIEW').length;

  return (
    <div className="space-y-6">
      <div>{back}</div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Gallery images={p.images} title={p.title} />
        <section className="card min-w-0 p-5">
          <div className="flex flex-wrap items-center gap-1.5">
            <ListingTypeBadge type={p.listingType} />
            <StatusBadge status={p.status} />
            {p.removedByAdmin && <RemovedBadge />}
            <OpenReportsBadge count={openReports} />
          </div>
          <h1 className="mt-3 break-words text-2xl font-bold tracking-tight text-ink">{p.title}</h1>
          <p className="mt-1 text-xl font-bold text-brand-700">{priceLabel(p)}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
            <Detail label="Category" value={p.category?.name} />
            <Detail label="Condition" value={CONDITION_LABELS[p.condition]} />
            {p.listingType === 'FOR_SALE' && <Detail label="Original price" value={formatINR(p.originalPrice)} />}
            {p.listingType === 'FOR_EXCHANGE' && <Detail label="Expected value" value={formatINR(p.expectedValue)} />}
            <Detail label="Age" value={productAgeLabel(p.productAgeMonths)} />
            <Detail label="Listed" value={formatDateTime(p.createdAt)} />
            {p.soldAt && <Detail label="Completed" value={formatDateTime(p.soldAt)} />}
            {p.pickupDetails && <div className="col-span-2"><Detail label="Pickup" value={p.pickupDetails} /></div>}
          </dl>
          <h2 className="mt-5 text-sm font-semibold text-ink">Description</h2>
          <p className="mt-1 whitespace-pre-line break-words text-sm text-muted">{p.description || '—'}</p>

          {p.removedByAdmin && (
            <Alert tone="error" className="mt-5" title={`Removed by ${p.moderatedBy || 'an administrator'}`}>
              <span className="whitespace-pre-line break-words">{p.moderationReason}</span>
            </Alert>
          )}
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {closed ? (
              <p className="flex items-start gap-2 text-sm text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />Completed listings are kept as transaction records and cannot be moderated.</p>
            ) : (
              <>
                {!p.removedByAdmin && <Button variant="danger-outline" leftIcon={Trash2} onClick={() => setAction('REMOVE')}>Remove listing</Button>}
                {p.removedByAdmin && p.status === 'ARCHIVED' && <Button variant="secondary" leftIcon={RotateCcw} onClick={() => setAction('RESTORE')}>Restore listing</Button>}
              </>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel title="Reports on this listing" bodyClassName="" description={data.reports.length ? `${openReports} open of ${data.reports.length}` : undefined}>
            {data.reports.length === 0 ? <p className="p-5 text-sm text-muted">No reports have been filed about this listing.</p> : (
              <ul className="divide-y divide-line">
                {data.reports.map((r) => (
                  <li key={r.id}>
                    <Link to={`/admin/reports/${r.id}`} className="block px-5 py-3 hover:bg-gray-50/70">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{REPORT_CATEGORY_LABELS[r.category] || r.category}</span>
                        <ReportStatusBadge status={r.status} />
                      </span>
                      <span className="mt-1 line-clamp-2 block break-words text-sm text-muted">{r.description}</span>
                      <span className="mt-1 block text-xs text-muted">by {r.reporter?.fullName} · {timeAgo(r.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Requests" bodyClassName="">
            {data.requests.length === 0 ? <p className="p-5 text-sm text-muted">No one has requested this listing.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="border-b border-line bg-gray-50/70 text-xs uppercase tracking-wider text-muted">
                    <tr><th className="px-5 py-3 font-semibold">Requester</th><th className="px-5 py-3 font-semibold">Type</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 font-semibold">Date</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.requests.map((t) => (
                      <tr key={t.id}>
                        <td className="px-5 py-3">{t.requester ? <Link to={`/admin/students/${t.requester.id}`} className="font-medium text-ink hover:text-brand-700 hover:underline">{t.requester.fullName}</Link> : '—'}</td>
                        <td className="px-5 py-3 text-muted">{REQUEST_TYPE_LABELS[t.requestType]}</td>
                        <td className="px-5 py-3"><Badge tone={TX_TONE[t.status]}>{REQUEST_STATUS_LABELS[t.status]}</Badge></td>
                        <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(t.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Seller's other listings" bodyClassName="">
            {data.sellerListings.length === 0 ? <p className="p-5 text-sm text-muted">The seller has no other listings.</p> : (
              <ul className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2">
                {data.sellerListings.map((o) => (
                  <li key={o.id} className="bg-white">
                    <Link to={`/admin/products/${o.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50/70">
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                        {o.primaryImage ? <img src={assetUrl(o.primaryImage)} alt="" className="h-full w-full object-cover" /> : <ImageOff className="m-3.5 h-5 w-5 text-muted" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">{o.title}</span>
                        <span className="mt-1 flex flex-wrap gap-1.5"><StatusBadge status={o.status} />{o.removedByAdmin && <RemovedBadge />}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Seller">
            {!seller ? <p className="text-sm text-muted">Seller account is unavailable.</p> : (
              <div>
                <div className="flex items-center gap-3">
                  <Avatar src={seller.profileImage} name={seller.fullName} size="md" />
                  <div className="min-w-0">
                    <Link to={`/admin/students/${seller.id}`} className="block truncate font-semibold text-ink hover:text-brand-700 hover:underline">{seller.fullName}</Link>
                    <p className="truncate text-xs text-muted">{seller.email}</p>
                    <p className="truncate text-xs text-muted">{seller.department?.name}{seller.academicYear ? ` · ${ACADEMIC_YEAR_LABELS[seller.academicYear]}` : ''}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <AccountStatusBadge status={seller.accountStatus} />
                  {sellerRating?.count ? (
                    <span className="inline-flex items-center gap-1 text-sm text-ink"><Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden />
                      <b>{sellerRating.average}</b><span className="text-muted">({sellerRating.count} review{sellerRating.count === 1 ? '' : 's'})</span></span>
                  ) : <span className="text-xs text-muted">No reviews yet</span>}
                </div>
                {seller.reportCount > 0 && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600"><ShieldAlert className="h-3.5 w-3.5" aria-hidden />{seller.reportCount} report{seller.reportCount === 1 ? '' : 's'} name this seller</p>
                )}
                <Button to={`/admin/students/${seller.id}`} variant="outline" size="sm" className="mt-4 w-full">View student profile</Button>
              </div>
            )}
          </Panel>
          <Panel title="Moderation history"><AuditList items={data.audit} /></Panel>
        </div>
      </div>

      <ProductModerationDialogs action={action} product={p} onClose={() => setAction(null)} onDone={() => { setAction(null); reload({ silent: true }); }} />
    </div>
  );
}
