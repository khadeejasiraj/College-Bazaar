import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout';
import { Input, PasswordInput, Checkbox } from '../components/common/FormField';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import { homePathFor, useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorCode, getErrorMessage } from '../services/api';
import { EMAIL_RE } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function LoginPage() {
  useDocumentTitle('Log in');
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', rememberMe: false });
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
      const user = await login({ ...form, email: form.email.trim() });
      if (user.verificationStatus === 'APPROVED') toast.success(`Welcome back, ${user.fullName.split(' ')[0]}!`);
      const from = location.state?.from;
      navigate(user.verificationStatus === 'APPROVED' && from ? from : homePathFor(user), { replace: true });
    } catch (err) {
      const code = getErrorCode(err);
      setError(code === 'WRONG_PORTAL'
        ? <>Administrators sign in on the <Link to="/admin/login" className="font-semibold underline">admin login page</Link>.</>
        : getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  return (
    <AuthLayout title="Welcome back" subtitle="Log in with your college email to continue.">
      <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-7">
        {error && <Alert tone="error">{error}</Alert>}
        <Input label="College email" type="email" autoComplete="email" icon={Mail} value={form.email} onChange={set('email')} error={errors.email} placeholder="you@college.edu" required />
        <PasswordInput label="Password" autoComplete="current-password" icon={Lock} value={form.password} onChange={set('password')} error={errors.password} placeholder="Your password" required />
        <div className="flex items-center justify-between gap-3">
          <Checkbox label="Remember me" checked={form.rememberMe} onChange={set('rememberMe')} />
          <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:text-brand-800">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>{loading ? 'Logging in…' : 'Log in'}</Button>
        <p className="text-center text-sm text-muted">
          New to College Bazaar? <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">Create an account</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
