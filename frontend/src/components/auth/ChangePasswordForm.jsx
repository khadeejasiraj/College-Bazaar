import { useState } from 'react';
import { Lock } from 'lucide-react';
import { PasswordInput } from '../common/FormField';
import Button from '../common/Button';
import Alert from '../common/Alert';
import PasswordStrength from '../common/PasswordStrength';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage, getFieldErrors } from '../../services/api';
import { passwordError } from '../../utils/validation';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

export default function ChangePasswordForm({ onDone, submitLabel = 'Update password' }) {
  const { changePassword } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.currentPassword) errs.currentPassword = 'Current password is required.';
    const p = passwordError(form.newPassword); if (p) errs.newPassword = p;
    else if (form.newPassword === form.currentPassword) errs.newPassword = 'New password must be different from the current one.';
    if (form.confirmPassword !== form.newPassword) errs.confirmPassword = 'Passwords do not match.';
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      const user = await changePassword(form);
      toast.success('Password changed. Other devices have been signed out.');
      setForm(EMPTY);
      onDone?.(user);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {error && <Alert tone="error">{error}</Alert>}
      <PasswordInput label="Current password" icon={Lock} autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} required />
      <div>
        <PasswordInput label="New password" icon={Lock} autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} required />
        <PasswordStrength password={form.newPassword} />
      </div>
      <PasswordInput label="Confirm new password" icon={Lock} autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} required />
      <Button type="submit" loading={loading}>{submitLabel}</Button>
    </form>
  );
}
