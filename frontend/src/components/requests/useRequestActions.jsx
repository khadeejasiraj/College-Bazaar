import { useState } from 'react';
import ConfirmDialog from '../common/ConfirmDialog';
import { requestService } from '../../services/requestService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const COPY = {
  ACCEPT: {
    title: 'Accept this request?',
    message: 'You agree to this deal. Both of you will see each other’s contact details to arrange the handover. The product stays listed until you both confirm the handover.',
    label: 'Accept request', field: 'Reply to the requester (optional)', placeholder: 'e.g. Sure! Meet me at the library at 4 pm tomorrow.',
  },
  REJECT: { title: 'Reject this request?', message: 'The requester will see that you declined.', label: 'Reject', tone: 'danger', field: 'Reason (optional)', placeholder: 'e.g. Sorry, it is already promised to someone.' },
  CANCEL: { title: 'Cancel this request?', message: 'This cannot be undone. You can send a new request later if the product is still available.', label: 'Cancel request', tone: 'danger', field: 'Reason (optional)', max: 300 },
  CALL_OFF: { title: 'Call off this deal?', message: 'The accepted request will be cancelled and the product becomes available to other students again.', label: 'Call off deal', tone: 'danger', field: 'Reason (optional)', placeholder: 'e.g. We could not find a time to meet.', max: 300 },
  CONFIRM_HANDOVER: {
    title: 'Confirm the handover?',
    message: 'Only confirm after the item has actually changed hands (and, for a purchase, payment was made in person). When both of you confirm, the transaction is completed and the listing closes. This cannot be undone.',
    label: 'Yes, confirm handover',
  },
};

/** Accept / reject / cancel / confirm-handover with confirmation dialogs and toasts. */
export function useRequestActions({ onDone }) {
  const toast = useToast();
  const [pending, setPending] = useState(null); // { action, request }
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const key = pending ? (pending.action === 'CANCEL' && pending.request.status === 'ACCEPTED' ? 'CALL_OFF' : pending.action) : null;
  const c = key ? COPY[key] : null;

  const run = async () => {
    const { action, request } = pending;
    setBusy(true);
    try {
      const text = note.trim() || undefined;
      const res =
        action === 'ACCEPT' ? await requestService.accept(request.id, text)
        : action === 'REJECT' ? await requestService.reject(request.id, text)
        : action === 'CANCEL' ? await requestService.cancel(request.id, text)
        : await requestService.confirmHandover(request.id);
      toast.success(res.message);
      setPending(null);
      onDone?.(res.data.request, action);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <ConfirmDialog open={Boolean(pending)} title={c?.title} message={c?.message} confirmLabel={c?.label} tone={c?.tone} loading={busy}
      onConfirm={run} onCancel={() => !busy && setPending(null)}>
      {c?.field && (
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium text-ink">{c.field}</span>
          <textarea rows={3} value={note} maxLength={c.max || 500} onChange={(e) => setNote(e.target.value)} placeholder={c.placeholder} className="field-input resize-none py-2.5" />
        </label>
      )}
    </ConfirmDialog>
  );
  return { act: (action, request) => { setNote(''); setPending({ action, request }); }, dialog };
}
