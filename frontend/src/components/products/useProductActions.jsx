import { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import { productService } from '../../services/productService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const COPY = {
  SOLD: { title: 'Mark as sold?', message: 'The listing will be marked SOLD and kept as a record. Buyers will see it is no longer available.', label: 'Mark as Sold', tone: 'primary' },
  ARCHIVED: { title: 'Archive this listing?', message: 'Archived listings are hidden from other students. You can reactivate it any time.', label: 'Archive', tone: 'primary' },
  ACTIVE: { title: 'Make this listing active?', message: 'The listing will be visible to other students again.', label: 'Make Active', tone: 'primary' },
  DELETE: { title: 'Delete this listing?', message: 'This permanently deletes the listing and its images. This cannot be undone.', label: 'Delete', tone: 'danger' },
};

/** Owner actions (status changes + delete) with confirmation dialogs and toasts. */
export function useProductActions({ onUpdated, onDeleted }) {
  const toast = useToast();
  const [pending, setPending] = useState(null); // { product, action }
  const [busy, setBusy] = useState(false);

  const run = async () => {
    const { product, action } = pending;
    setBusy(true);
    try {
      if (action === 'DELETE') {
        await productService.remove(product.id);
        toast.success('Listing deleted.');
        onDeleted?.(product);
      } else {
        const res = await productService.setStatus(product.id, action);
        toast.success(res.message);
        onUpdated?.(res.data.product);
      }
      setPending(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const c = pending ? COPY[pending.action] : null;
  const dialog = (
    <ConfirmDialog
      open={Boolean(pending)}
      title={c?.title}
      message={c?.message}
      confirmLabel={c?.label}
      tone={c?.tone}
      loading={busy}
      onConfirm={run}
      onCancel={() => !busy && setPending(null)}
    />
  );
  return { request: (product, action) => setPending({ product, action }), dialog };
}
