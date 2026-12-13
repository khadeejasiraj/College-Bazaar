import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MailCheck, Terminal } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout';
import { Input } from '../components/common/FormField';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import { authService } from '../services/authService';
import { getErrorMessage } from '../services/api';
import { EMAIL_RE } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!EMAIL_RE.test(email.trim())) return setFieldError('Please enter a valid email address.');
    setFieldError(null);
    setLoading(true);
    try {
      const res = await authService.forgotPassword(email.trim().toLowerCase());
      setResult(res);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter your college email and we'll send you a secure, single-use reset link.">
      {result ? (
        <div className="card space-y-4 p-6 sm:p-7">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><MailCheck className="h-6 w-6" /></div>
          <p className="text-sm text-ink">{result.message}</p>
          <p className="text-sm text-muted">The link expires in 30 minutes and can only be used once.</p>
          {result.data?.deliveryMode === 'console' && (
            <Alert tone="warning" title="Development mode: email is not configured">
              <span className="flex items-start gap-1.5"><Terminal className="mt-0.5 h-4 w-4 shrink-0" /> No email was sent. The reset link has been printed in the backend server terminal. Configure SMTP in <code>backend/.env</code> to send real emails.</span>
            </Alert>
          )}
          <Button to="/login" variant="outline" className="w-full">Back to login</Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-7">
          {error && <Alert tone="error">{error}</Alert>}
          <Input label="College email" type="email" icon={Mail} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldError} required />
          <Button type="submit" size="lg" className="w-full" loading={loading}>Send reset link</Button>
          <p className="text-center text-sm text-muted">Remembered it? <Link to="/login" className="font-semibold text-brand-700">Log in</Link></p>
        </form>
      )}
    </AuthLayout>
  );
}
