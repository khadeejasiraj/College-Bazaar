import { useEffect, useState } from 'react';
import { ShoppingBag, ArrowLeftRight, HeartHandshake, Info, PackagePlus, CheckCircle2 } from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import Alert from '../common/Alert';
import EmptyState from '../common/EmptyState';
import Skeleton from '../common/Skeleton';
import ProductThumb from './ProductThumb';
import { requestService } from '../../services/requestService';
import { productService } from '../../services/productService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { CONDITION_LABELS, priceLabel } from '../../utils/format';

const MAX = 500;

function MessageField({ value, onChange, placeholder }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">Message to the seller <span className="font-normal text-muted">(optional)</span></span>
      <textarea value={value} onChange={(e) => onChange(e.target.value.slice(0, MAX))} rows={3} placeholder={placeholder} className="field-input resize-none py-2.5" aria-label="Message to the seller" />
      <span className="mt-1 block text-right text-xs text-muted">{value.length}/{MAX}</span>
    </label>
  );
}

function ProductRow({ product, label }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line p-3">
      <ProductThumb src={product.primaryImage} size="h-14 w-14" />
      <div className="min-w-0">
        {label && <p className="text-xs text-muted">{label}</p>}
        <p className="truncate font-semibold text-ink">{product.title}</p>
        <p className="text-sm text-muted">{priceLabel(product)} · {CONDITION_LABELS[product.condition]}</p>
      </div>
    </div>
  );
}

/** Shared shell: product summary, optional extra content, message, honest no-payment notice. */
function RequestDialog({ open, onClose, title, icon, product, notice, submitLabel, onSubmit, canSubmit = true, children, placeholder }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (open) { setMessage(''); setError(null); } }, [open]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(message.trim());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} closeDisabled={busy} size="md"
      footer={<>
        <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button leftIcon={icon} onClick={submit} loading={busy} disabled={!canSubmit}>{submitLabel}</Button>
      </>}>
      <div className="space-y-4">
        <ProductRow product={product} label="You are requesting" />
        {children}
        <MessageField value={message} onChange={setMessage} placeholder={placeholder} />
        <Alert tone="info"><span className="inline-flex gap-1.5"><Info className="mt-0.5 h-4 w-4 shrink-0" />{notice}</span></Alert>
        {error && <Alert tone="error">{error}</Alert>}
      </div>
    </Modal>
  );
}

export function PurchaseRequestDialog({ open, onClose, product, onCreated }) {
  const toast = useToast();
  return (
    <RequestDialog open={open} onClose={onClose} product={product} title="Request to purchase" icon={ShoppingBag} submitLabel="Send purchase request"
      placeholder="e.g. Is the price negotiable? I can pick it up near the library after 4 pm."
      notice="No payment happens online. If the seller accepts, you'll both see each other's contact details. Meet, pay the seller directly and confirm the handover."
      onSubmit={async (message) => {
        const res = await requestService.purchase(product.id, message || undefined);
        toast.success(res.message);
        onCreated(res.data.request);
      }} />
  );
}

export function DonationRequestDialog({ open, onClose, product, onCreated }) {
  const toast = useToast();
  return (
    <RequestDialog open={open} onClose={onClose} product={product} title="Request donation" icon={HeartHandshake} submitLabel="Send donation request"
      placeholder="Tell the donor why this would help you, e.g. I need a lab coat for the chemistry practicals."
      notice="This item is free. If the donor accepts, arrange to collect it and both of you confirm the handover."
      onSubmit={async (message) => {
        const res = await requestService.donation(product.id, message || undefined);
        toast.success(res.message);
        onCreated(res.data.request);
      }} />
  );
}

/** Exchange: the requester picks one of their own ACTIVE listings to offer. */
export function ExchangeRequestDialog({ open, onClose, product, onCreated }) {
  const toast = useToast();
  const [mine, setMine] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    setMine(null);
    setLoadError(null);
    productService.myListings({ status: 'ACTIVE', limit: 50 })
      .then((r) => setMine(r.data.products))
      .catch((e) => setLoadError(getErrorMessage(e)));
  }, [open]);

  const offered = mine?.find((p) => p.id === selected);
  return (
    <RequestDialog open={open} onClose={onClose} product={product} title="Request exchange" icon={ArrowLeftRight} submitLabel="Send exchange request"
      canSubmit={Boolean(selected)} placeholder="e.g. My drafter is barely used. Happy to meet at the CSE block."
      notice="If the owner accepts, meet to swap the items. When both of you confirm the handover, both listings are marked as exchanged."
      onSubmit={async (message) => {
        const res = await requestService.exchange(product.id, selected, message || undefined);
        toast.success(res.message);
        onCreated(res.data.request);
      }}>
      <div>
        <p className="mb-2 text-sm font-medium text-ink">Choose one of your active products to offer <span className="text-red-600">*</span></p>
        {loadError ? <Alert tone="error">{loadError}</Alert>
          : !mine ? <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
          : mine.length === 0 ? (
            <EmptyState className="py-8" icon={PackagePlus} title="You have no active listings to offer" description="List a product first, then come back to offer it in exchange." action={<Button size="sm" to="/products/new">Add a product</Button>} />
          ) : (
            <div role="radiogroup" aria-label="Your products" className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {mine.map((p) => (
                <label key={p.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-2.5 transition-colors ${selected === p.id ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20' : 'border-line hover:border-gray-300'}`}>
                  <input type="radio" name="offered" value={p.id} checked={selected === p.id} onChange={() => setSelected(p.id)} className="sr-only" />
                  <ProductThumb src={p.primaryImage} size="h-12 w-12" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-ink">{p.title}</span>
                    <span className="block text-xs text-muted">{priceLabel(p)} · {CONDITION_LABELS[p.condition]} · {p.category?.name}</span>
                  </span>
                  {selected === p.id && <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" />}
                </label>
              ))}
            </div>
          )}
        {offered && (
          <div className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
            <p className="flex items-center gap-1.5 font-semibold"><ArrowLeftRight className="h-4 w-4" /> You offer: {offered.title}</p>
            <p className="mt-1 line-clamp-2 text-xs text-sky-800">{offered.description}</p>
          </div>
        )}
      </div>
    </RequestDialog>
  );
}
