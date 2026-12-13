import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, User, Phone, Camera, X } from 'lucide-react';
import AuthLayout from '../components/layout/AuthLayout';
import { Input, PasswordInput, Select } from '../components/common/FormField';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import PasswordStrength from '../components/common/PasswordStrength';
import { PageLoader } from '../components/common/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useOptions } from '../hooks/useOptions';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { emailDomainError, imageFileError, nameError, passwordError, phoneError } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { options, loading, error: optError, retry } = useOptions();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirmPassword: '', departmentId: '', academicYear: '', phoneNumber: '' });
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => photoUrl && URL.revokeObjectURL(photoUrl), [photoUrl]);

  const domains = options?.collegeDomains || [];
  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const pickPhoto = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const err = imageFileError(f, options?.uploads.maxImageSizeMb || 5);
    if (err) return setErrors((x) => ({ ...x, profileImage: err }));
    setErrors((x) => ({ ...x, profileImage: undefined }));
    setPhoto(f);
  };

  const validate = () => {
    const e = {};
    const n = nameError(form.fullName); if (n) e.fullName = n;
    const m = emailDomainError(form.email, domains); if (m) e.email = m;
    const p = passwordError(form.password); if (p) e.password = p;
    if (!form.confirmPassword) e.confirmPassword = 'Please confirm your password.';
    else if (form.confirmPassword !== form.password) e.confirmPassword = 'Passwords do not match.';
    if (!form.departmentId) e.departmentId = 'Please select your department.';
    if (!form.academicYear) e.academicYear = 'Please select your academic year.';
    const ph = phoneError(form.phoneNumber); if (ph) e.phoneNumber = ph;
    return e;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => { if (k !== 'phoneNumber' || v.trim()) fd.append(k, k === 'email' ? v.trim().toLowerCase() : v); });
    if (photo) fd.append('profileImage', photo);
    setSubmitting(true);
    try {
      await register(fd);
      toast.success('Registration submitted! An admin will verify your account.');
      navigate('/verification-status', { replace: true });
    } catch (err) {
      setErrors((x) => ({ ...x, ...getFieldErrors(err) }));
      setError(getErrorMessage(err, 'Registration failed.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout wide title="Create your student account" subtitle="Register with your official college email. An administrator will verify your account before you can use the marketplace.">
      {loading ? <PageLoader label="Loading form…" /> : optError ? (
        <Alert tone="error" title="Couldn't load the registration form" action={<Button size="sm" variant="outline" onClick={retry}>Retry</Button>}>{optError}</Alert>
      ) : (
        <form onSubmit={submit} noValidate className="card space-y-5 p-6 sm:p-7">
          {error && <Alert tone="error">{error}</Alert>}

          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-brand-50 text-brand-600 ring-1 ring-line">
                {photoUrl ? <img src={photoUrl} alt="Selected profile" className="h-full w-full object-cover" /> : <Camera className="h-7 w-7" />}
              </div>
              {photo && (
                <button type="button" onClick={() => setPhoto(null)} className="absolute -right-1 -top-1 rounded-full bg-white p-1 text-red-600 shadow ring-1 ring-line hover:bg-red-50" aria-label="Remove photo">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-semibold text-ink hover:bg-gray-50 focus-within:ring-4 focus-within:ring-brand-100">
                <Camera className="h-4 w-4" /> {photo ? 'Change photo' : 'Upload photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pickPhoto} />
              </label>
              <p className="mt-1.5 text-xs text-muted">Profile picture (optional) · JPEG, PNG or WebP</p>
              {errors.profileImage && <p className="mt-1 text-xs font-medium text-red-600">{errors.profileImage}</p>}
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Full name" required icon={User} autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} placeholder="As per college records" className="sm:col-span-2" />
            <Input label="College email" required type="email" icon={Mail} autoComplete="email" value={form.email} onChange={set('email')} error={errors.email}
              placeholder={domains[0] ? `yourname@${domains[0]}` : 'you@college.edu'}
              hint={domains.length ? `Must end with ${domains.map((d) => '@' + d).join(' or ')}` : undefined} className="sm:col-span-2" />
            <Select label="Department" required value={form.departmentId} onChange={set('departmentId')} error={errors.departmentId} placeholder="Select department">
              {options.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            <Select label="Academic year" required value={form.academicYear} onChange={set('academicYear')} error={errors.academicYear} placeholder="Select year">
              {options.academicYears.map((y) => <option key={y.value} value={y.value}>{y.label}</option>)}
            </Select>
            <Input label="Phone number" optional type="tel" icon={Phone} autoComplete="tel" value={form.phoneNumber} onChange={set('phoneNumber')} error={errors.phoneNumber} placeholder="+91 98765 43210" className="sm:col-span-2" />
            <div className="sm:col-span-2">
              <PasswordInput label="Password" required icon={Lock} autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} placeholder="Create a strong password" />
              <PasswordStrength password={form.password} />
            </div>
            <PasswordInput label="Confirm password" required icon={Lock} autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} placeholder="Re-enter password" className="sm:col-span-2" />
          </div>

          <p className="text-xs text-muted">
            By creating an account you agree to the <Link to="/terms" className="font-medium text-brand-700 hover:underline">Terms</Link> and <Link to="/privacy" className="font-medium text-brand-700 hover:underline">Privacy Policy</Link>.
          </p>
          <Button type="submit" size="lg" className="w-full" loading={submitting}>{submitting ? 'Creating account…' : 'Create account'}</Button>
          <p className="text-center text-sm text-muted">Already registered? <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">Log in</Link></p>
        </form>
      )}
    </AuthLayout>
  );
}
