import { ReasonDialog } from './AdminUI';
import { adminService } from '../../services/adminService';
import { useToast } from '../../context/ToastContext';

/** Remove (reason required, shown to the seller) / Restore (optional note) for one listing. */
export default function ProductModerationDialogs({ action, product, onClose, onDone }) {
  const toast = useToast();
  if (!product) return null;
  const run = (act) => async (reason) => {
    const r = await adminService.moderateProduct(product.id, act, reason || undefined);
    toast.success(r.message);
    onDone?.(r.data.product);
  };
  return (
    <>
      <ReasonDialog
        open={action === 'REMOVE'}
        title="Remove this listing?"
        confirmLabel="Remove listing"
        label="Reason for removal"
        placeholder="e.g. Selling prohibited items is not allowed on College Bazaar"
        hint="The seller will see this reason."
        onClose={onClose}
        onSubmit={run('REMOVE')}
      >
        <p className="text-sm text-muted">
          <b className="text-ink">“{product.title}”</b> will be taken off the marketplace. Open requests on it are cancelled and the seller is notified. The seller cannot restore it themselves.
        </p>
      </ReasonDialog>
      <ReasonDialog
        open={action === 'RESTORE'}
        title="Restore this listing?"
        confirmLabel="Restore listing"
        tone="primary"
        required={false}
        label="Note to the seller"
        placeholder="e.g. Reviewed again — the listing follows the rules"
        hint="Optional. Included in the seller's notification."
        onClose={onClose}
        onSubmit={run('RESTORE')}
      >
        <p className="text-sm text-muted"><b className="text-ink">“{product.title}”</b> will be visible in the marketplace again.</p>
      </ReasonDialog>
    </>
  );
}
