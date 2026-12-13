import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MapPin, CalendarDays, Hourglass, Layers, Sparkles, PackageX, IndianRupee, ShoppingBag, ArrowLeftRight, HeartHandshake, Inbox, Eye, CircleDot, Lock, Shapes } from 'lucide-react';
import ImageGallery from '../components/products/ImageGallery';
import { ListingTypeBadge, StatusBadge } from '../components/products/ListingBadges';
import OwnerActions from '../components/products/OwnerActions';
import { useProductActions } from '../components/products/useProductActions';
import Avatar from '../components/common/Avatar';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import EmptyState from '../components/common/EmptyState';
import Skeleton from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { productService } from '../services/productService';
import { marketplaceService } from '../services/marketplaceService';
import ProductCard, { ProductGrid } from '../components/products/ProductCard';
import { RequestStatusBadge } from '../components/requests/RequestBadges';
import { DonationRequestDialog, ExchangeRequestDialog, PurchaseRequestDialog } from '../components/requests/RequestDialogs';
import { getErrorCode, getErrorMessage } from '../services/api';
import { ACADEMIC_YEAR_LABELS, CONDITION_LABELS, REQUEST_TYPE_LABELS, STATUS_LABELS, formatDate, formatINR, priceLabel, productAgeLabel } from '../utils/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import ContactSellerButton from '../components/chat/ContactSellerButton';
import ReportDialog from '../components/reports/ReportDialog';
import { RatingSummary } from '../components/reviews/Stars';
import { reviewService } from '../services/engagementService';
import { Flag } from 'lucide-react';

function Detail({ icon: Icon, label, value }) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
      <div className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="text-sm font-medium text-ink">{value}</dd>
      </div>
    </div>
  );
}

const ACTION = {
  FOR_SALE: { label: 'Request to Purchase', icon: ShoppingBag, dialog: PurchaseRequestDialog },
  FOR_EXCHANGE: { label: 'Request Exchange', icon: ArrowLeftRight, dialog: ExchangeRequestDialog },
  FREE_DONATION: { label: 'Request Donation', icon: HeartHandshake, dialog: DonationRequestDialog },
};

export default function ProductDetailsPage({ admin = false }) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const fromSearch = searchParams.get('ref') === 'search';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true });
  const [similar, setSimilar] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [sellerRating, setSellerRating] = useState(null);
  useDocumentTitle(state.product?.title || 'Listing');

  useEffect(() => {
    setState({ loading: true });
    setSimilar(null);
    setDialogOpen(false);
    // Students use the marketplace endpoint (adds request eligibility); admins keep the Stage 1 endpoint.
    const load = admin ? productService.get(id) : marketplaceService.product(id, fromSearch ? { ref: 'search' } : undefined);
    load
      .then((r) => setState({ loading: false, ...r.data }))
      .catch((e) => setState({ loading: false, error: getErrorMessage(e), notFound: ['PRODUCT_NOT_FOUND', 'VALIDATION_ERROR'].includes(getErrorCode(e)) }));
    if (!admin) marketplaceService.similar(id, 4).then((r) => setSimilar(r.data.products)).catch(() => setSimilar([]));
  }, [id, admin]); // eslint-disable-line react-hooks/exhaustive-deps -- fromSearch only matters on first load

  const sellerId = state.product?.seller?.id;
  useEffect(() => {
    setSellerRating(null);
    if (!sellerId || admin) return;
    reviewService.forUser(sellerId, { limit: 1 }).then((r) => setSellerRating(r.data.summary)).catch(() => {});
  }, [sellerId, admin]);

  const { request, dialog } = useProductActions({
    onUpdated: (p) => setState((s) => ({ ...s, product: p })),
    onDeleted: () => navigate('/my-listings', { replace: true }),
  });

  const back = admin ? '/admin/products' : state.isOwner ? '/my-listings' : '/marketplace/browse';

  if (state.loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-2">
        <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
        <div className="space-y-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-9 w-3/4" /><Skeleton className="h-8 w-40" /><Skeleton className="h-28 w-full" /></div>
      </div>
    );
  }
  if (state.error) {
    return state.notFound
      ? <EmptyState icon={PackageX} title="Listing not found" description="It may have been deleted or archived by the seller." action={<Button to={back}>Go back</Button>} />
      : <Alert tone="error">{state.error}</Alert>;
  }

  const p = state.product;
  const isOwner = state.isOwner && user?.role === 'STUDENT';

  return (
    <div>
      <Link to={back} className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      {p.removedByAdmin ? (
        <Alert tone="error" className="mb-5" title="Removed by an administrator">
          This listing was removed from the marketplace{p.moderationReason ? `. Reason: ${p.moderationReason}` : '.'} Only an administrator can restore it.
        </Alert>
      ) : p.status !== 'ACTIVE' && (
        <Alert tone={p.status === 'ARCHIVED' ? 'info' : 'warning'} className="mb-5">
          {p.status === 'ARCHIVED' ? 'This listing is archived and hidden from other students.'
            : `This item was ${p.status === 'SOLD' ? 'marked as sold' : STATUS_LABELS[p.status].toLowerCase()}${p.soldAt ? ` on ${formatDate(p.soldAt)}` : ''} and is no longer available.`}
        </Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <ImageGallery images={p.images} title={p.title} />

        <div className="min-w-0 space-y-6">
          <div>
            <div className="flex flex-wrap gap-2">
              <ListingTypeBadge type={p.listingType} />
              <StatusBadge status={p.status} />
            </div>
            <h1 className="mt-3 break-words text-2xl font-bold tracking-tight text-ink sm:text-3xl">{p.title}</h1>
            <p className="mt-1 text-sm text-muted">{p.category?.name} · Posted {formatDate(p.createdAt)}</p>
          </div>

          <div className="card p-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className={`text-3xl font-extrabold ${p.listingType === 'FREE_DONATION' ? 'text-emerald-600' : p.listingType === 'FOR_EXCHANGE' ? 'text-sky-700' : 'text-ink'}`}>{priceLabel(p)}</p>
              {p.originalPrice !== null && p.listingType !== 'FREE_DONATION' && p.originalPrice > (p.sellingPrice || 0) && (
                <p className="text-sm text-muted">Original price <span className="line-through">{formatINR(p.originalPrice)}</span></p>
              )}
            </div>
            {p.listingType === 'FOR_EXCHANGE' && (
              <p className="mt-2 text-sm text-muted">Available for exchange{p.expectedValue !== null ? <> · expected value around <b className="text-ink">{formatINR(p.expectedValue)}</b></> : ''}.</p>
            )}
            {p.listingType === 'FREE_DONATION' && <p className="mt-2 text-sm text-muted">This item is being donated for free.</p>}

            <div className="mt-5">
              {admin ? null : isOwner ? (
                <div className="space-y-3">
                  <OwnerActions product={p} request={request} />
                  {state.incomingOpenRequests > 0 && (
                    <Button variant="secondary" className="w-full" leftIcon={Inbox} to={`/requests/incoming?productId=${p.id}`}>
                      {state.incomingOpenRequests} open request{state.incomingOpenRequests === 1 ? '' : 's'} for this listing
                    </Button>
                  )}
                </div>
              ) : state.myRequest ? (
                <div className="rounded-xl bg-brand-50 p-4">
                  <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                    You sent a {REQUEST_TYPE_LABELS[state.myRequest.requestType].toLowerCase()} request <RequestStatusBadge status={state.myRequest.status} />
                  </p>
                  <Button className="mt-3 w-full" variant="outline" leftIcon={Eye} to={`/requests/${state.myRequest.id}`}>View your request</Button>
                </div>
              ) : p.status === 'ACTIVE' ? (
                <div>
                  <Button size="lg" className="w-full" leftIcon={ACTION[p.listingType].icon} onClick={() => setDialogOpen(true)}>{ACTION[p.listingType].label}</Button>
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-muted"><Lock className="h-3.5 w-3.5" />Contact details are shared once the seller accepts. No online payment.</p>
                </div>
              ) : (
                <Button size="lg" className="w-full" disabled>No longer available</Button>
              )}
              {!admin && !isOwner && (p.status === 'ACTIVE' || state.myRequest) && (
                <ContactSellerButton
                  productId={p.id}
                  requestId={state.myRequest?.id}
                  label={p.listingType === 'FREE_DONATION' ? 'Message Donor' : 'Contact Seller'}
                  className="mt-3 w-full"
                />
              )}
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <Detail icon={Sparkles} label="Condition" value={CONDITION_LABELS[p.condition]} />
            <Detail icon={Layers} label="Category" value={p.category?.name} />
            <Detail icon={Hourglass} label="Product age" value={productAgeLabel(p.productAgeMonths)} />
            <Detail icon={CalendarDays} label="Date posted" value={formatDate(p.createdAt)} />
            {p.originalPrice !== null && <Detail icon={IndianRupee} label="Original price" value={formatINR(p.originalPrice)} />}
            {p.pickupDetails && <Detail icon={MapPin} label="Pickup" value={p.pickupDetails} />}
            <Detail icon={CircleDot} label="Availability" value={p.status === 'ACTIVE' ? 'Available' : STATUS_LABELS[p.status]} />
          </dl>

          <section>
            <h2 className="text-sm font-semibold text-ink">Description</h2>
            <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{p.description}</p>
          </section>

          {p.seller && (
            <section className="card flex flex-wrap items-center gap-4 p-4" data-testid="seller-card">
              <Avatar src={p.seller.profileImage} name={p.seller.fullName} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">{isOwner ? 'Listed by you' : 'Seller'}</p>
                {admin ? (
                  <p className="truncate font-semibold text-ink">{p.seller.fullName}</p>
                ) : (
                  <Link to={`/users/${p.seller.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">{p.seller.fullName}</Link>
                )}
                <p className="truncate text-xs text-muted">{p.seller.department || '—'} · {ACADEMIC_YEAR_LABELS[p.seller.academicYear] || '—'}</p>
                {/* Module 8: check the seller's rating before dealing with them. */}
                {!admin && sellerRating && <div className="mt-1.5"><RatingSummary summary={sellerRating} compact /></div>}
              </div>
              {!admin && !isOwner && <Button variant="outline" size="sm" to={`/users/${p.seller.id}`}>Profile &amp; reviews</Button>}
            </section>
          )}
          {!admin && !isOwner && (
            <button type="button" onClick={() => setReportOpen(true)} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-red-600">
              <Flag className="h-3.5 w-3.5" /> Report this listing
            </button>
          )}
          <ReportDialog open={reportOpen} target={{ type: 'PRODUCT', id: p.id, name: `“${p.title}”` }} onClose={() => setReportOpen(false)} />
        </div>
      </div>
      {!admin && !isOwner && similar?.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-ink"><Shapes className="h-5 w-5 text-brand-600" />Similar products</h2>
          <p className="mb-4 text-sm text-muted">More from {p.category?.name}, closest condition first.</p>
          <ProductGrid>{similar.map((s) => <ProductCard key={s.id} product={s} />)}</ProductGrid>
        </section>
      )}
      {!admin && isOwner && similar?.length > 0 && (
        <section className="mt-12">
          <h2 className="mb-4 text-lg font-semibold text-ink">Other listings in {p.category?.name}</h2>
          <ProductGrid>{similar.map((s) => <ProductCard key={s.id} product={s} />)}</ProductGrid>
        </section>
      )}
      {dialog}
      {!admin && !isOwner && p.status === 'ACTIVE' && (() => {
        const Dialog = ACTION[p.listingType].dialog;
        return <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} product={p}
          onCreated={(req) => { setDialogOpen(false); setState((st) => ({ ...st, myRequest: { id: req.id, status: req.status, requestType: req.requestType } })); }} />;
      })()}
    </div>
  );
}
