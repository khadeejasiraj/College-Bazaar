import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import Alert from '../common/Alert';
import { Textarea } from '../common/FormField';
import { StarInput } from './Stars';
import { reviewService } from '../../services/engagementService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { useToast } from '../../context/ToastContext';

/** Module 8: review the other student of a COMPLETED transaction (the server re-checks eligibility). */
export default function ReviewDialog({ open, transactionId, otherName, productTitle, onClose, onDone }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setRating(0); setComment(''); setErrors({}); setError(null); } }, [open]);

  const submit = async (e) => {
    e?.preventDefault();
    if (!rating) { setErrors({ rating: 'Choose a rating from 1 to 5 stars.' }); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await reviewService.create({ transactionId, rating, ...(comment.trim() ? { comment: comment.trim() } : {}) });
      toast.success(r.message);
      onDone?.(r.data.review);
      onClose();
    } catch (err) {
      setErrors(getFieldErrors(err));
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={busy}
      title={`Review ${otherName || 'the other student'}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button leftIcon={Send} loading={busy} onClick={submit}>Post review</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {productTitle && <p className="text-sm text-muted">For the completed deal: <strong className="text-ink">“{productTitle}”</strong></p>}
        {error && <Alert tone="error">{error}</Alert>}
        <StarInput value={rating} onChange={setRating} error={errors.rating} />
        <Textarea
          label="Your review"
          optional
          maxLength={1000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          error={errors.comment}
          placeholder="Was the handover smooth? Was the item as described?"
        />
        <p className="text-xs text-muted">Reviews are public on their profile and cannot be edited after posting. Keep it honest and respectful.</p>
      </form>
    </Modal>
  );
}
