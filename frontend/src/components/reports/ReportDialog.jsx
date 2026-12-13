import { useEffect, useState } from 'react';
import { Flag } from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import Alert from '../common/Alert';
import { Select, Textarea } from '../common/FormField';
import { reportService, reviewService, REPORT_CATEGORY_LABELS } from '../../services/engagementService';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const CATEGORIES = {
  PRODUCT: ['PROHIBITED_ITEM', 'INAPPROPRIATE_CONTENT', 'FRAUD_OR_SCAM', 'SUSPICIOUS_ACTIVITY', 'SPAM', 'OTHER'],
  USER: ['HARASSMENT', 'FRAUD_OR_SCAM', 'SUSPICIOUS_ACTIVITY', 'FAKE_PROFILE', 'SPAM', 'INAPPROPRIATE_CONTENT', 'OTHER'],
  REVIEW: ['INAPPROPRIATE_CONTENT', 'HARASSMENT', 'SPAM', 'FRAUD_OR_SCAM', 'OTHER'],
};
const TITLES = { PRODUCT: 'Report this listing', USER: 'Report this student', REVIEW: 'Report this review' };

/**
 * Module 7 report form. `target` = { type: 'PRODUCT'|'USER'|'REVIEW', id, name }.
 * Reports go to the administrators; the reported student is not told who reported them.
 */
export default function ReportDialog({ open, target, onClose, onReported }) {
  const toast = useToast();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setCategory(''); setDescription(''); setErrors({}); setError(null); }
  }, [open]);
  if (!target) return null;

  const submit = async (e) => {
    e?.preventDefault();
    const v = {};
    if (!category) v.category = 'Choose what is wrong.';
    if (description.trim().length < 10) v.description = 'Please describe the problem in at least 10 characters.';
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setError(null);
    try {
      const body = { category, description: description.trim() };
      const r =
        target.type === 'REVIEW'
          ? await reviewService.report(target.id, body)
          : await reportService.create({ targetType: target.type, ...(target.type === 'PRODUCT' ? { productId: target.id } : { userId: target.id }), ...body });
      toast.success(r.message);
      onReported?.(r.data.report);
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
      title={TITLES[target.type]}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" leftIcon={Flag} loading={busy} onClick={submit}>Submit report</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">
          {target.name ? <>You are reporting <strong className="text-ink">{target.name}</strong>. </> : null}
          An administrator will review it. The other student is not told who reported them.
        </p>
        {error && <Alert tone="error">{error}</Alert>}
        <Select label="What is wrong?" required value={category} onChange={(e) => setCategory(e.target.value)} error={errors.category} placeholder="Choose a reason">
          {CATEGORIES[target.type].map((c) => <option key={c} value={c}>{REPORT_CATEGORY_LABELS[c]}</option>)}
        </Select>
        <Textarea
          label="Details"
          required
          maxLength={1000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          error={errors.description}
          placeholder="What happened? Include anything that helps the admin understand (no passwords or bank details)."
        />
      </form>
    </Modal>
  );
}
