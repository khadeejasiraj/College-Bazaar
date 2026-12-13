import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout';
import { PasswordInput } from '../components/common/FormField';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import PasswordStrength from '../components/common/PasswordStrength';
import { authService } from '../services/authService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { passwordError } from '../utils/validation';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ResetPasswordPage() {
  useDocumentTitle('Reset password');
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const validToken = /^[a-f0-9]{64}$/.test(token);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    const p = passwordError(form.password); if (p) errs.password = p;
    if (form.confirmPassword !== form.password) errs.confirmPassword = 'Passwords do not match.';
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      await authService.resetPassword({ token, ...form });
      toast.success('Password reset. Please log in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setErrors(getFieldErrors(err));
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Set a new password" subtitle="Choose a strong password you haven't used before.">
      {!validToken ? (
        <Alert tone="error" title="Invalid reset link">
          This link is missing or malformed. <Link to="/forgot-password" className="font-semibold underline">Request a new one</Link>.
        </Alert>
      ) : (
        <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-7">
          {error && <Alert tone="error">{error} {error.includes('expired') && <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>}</Alert>}
          <div>
            <PasswordInput label="New password" icon={Lock} autoComplete="new-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} error={errors.password} required />
            <PasswordStrength password={form.password} />
          </div>
          <PasswordInput label="Confirm new password" icon={Lock} autoComplete="new-password" value={form.confirmPassword} onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))} error={errors.confirmPassword} required />
          <Button type="submit" size="lg" className="w-full" loading={loading}>Reset password</Button>
        </form>
      )}
    </AuthLayout>
  );
}
