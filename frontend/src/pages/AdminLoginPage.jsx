import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, ShieldCheck } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout';
import { Input, PasswordInput } from '../components/common/FormField';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import { homePathFor, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { EMAIL_RE } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function AdminLoginPage() {
  useDocumentTitle('Admin login');
  const { adminLogin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!EMAIL_RE.test(form.email.trim())) errs.email = 'Please enter a valid email address.';
    if (!form.password) errs.password = 'Password is required.';
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    setLoading(true);
    try {
      const user = await adminLogin({ email: form.email.trim(), password: form.password });
      if (user.mustChangePassword) toast.warning('Please set a new password to continue.');
      navigate(homePathFor(user), { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout admin title="Administrator sign in" subtitle="Restricted area for College Bazaar administrators.">
      <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-7">
        <div className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800"><ShieldCheck className="h-4 w-4" /> Admin accounts are never created through public registration.</div>
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="Admin email" type="email" icon={Mail} autoComplete="username" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} error={errors.email} required />
        <PasswordInput label="Password" icon={Lock} autoComplete="current-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} error={errors.password} required />
        <Button type="submit" size="lg" className="w-full" loading={loading}>Sign in</Button>
        <p className="text-center text-sm text-muted">Student? <Link to="/login" className="font-semibold text-brand-700">Use the student login</Link></p>
      </form>
    </AuthLayout>
  );
}
