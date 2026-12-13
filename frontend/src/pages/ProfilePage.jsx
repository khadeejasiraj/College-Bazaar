import { useEffect, useMemo, useState } from 'react';
import { Camera, Trash2, User, Phone, Mail, BadgeCheck, CalendarDays, Lock, Building2, GraduationCap } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import Alert from '../components/common/Alert';
import { Input, Select } from '../components/common/FormField';
import { PageLoader } from '../components/common/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useOptions } from '../hooks/useOptions';
import { studentService } from '../services/studentService';
import { getErrorMessage, getFieldErrors } from '../services/api';
import { ACADEMIC_YEAR_LABELS, VERIFICATION_LABELS, formatDate } from '../utils/format';
import { imageFileError, nameError, phoneError } from '../utils/validation';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const fromUser = (u) => ({ fullName: u.fullName, departmentId: String(u.department?.id || ''), academicYear: u.academicYear || '', phoneNumber: u.phoneNumber || '' });

export default function ProfilePage() {
  useDocumentTitle('My Profile');
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { options, loading, error: optError, retry } = useOptions();
  const [form, setForm] = useState(() => fromUser(user));
  const [photo, setPhoto] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => photoUrl && URL.revokeObjectURL(photoUrl), [photoUrl]);

  const initial = fromUser(user);
  const dirty = photo || removePhoto || Object.keys(form).some((k) => form[k] !== initial[k]);
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const pick = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const err = imageFileError(f, options?.uploads.maxImageSizeMb || 5);
    if (err) return toast.error(err);
    setPhoto(f);
    setRemovePhoto(false);
  };

  const reset = () => { setForm(fromUser(user)); setPhoto(null); setRemovePhoto(false); setErrors({}); setError(null); };

  const save = async (e) => {
    e.preventDefault();
    const errs = {};
    const n = nameError(form.fullName); if (n) errs.fullName = n;
    const p = phoneError(form.phoneNumber); if (p) errs.phoneNumber = p;
    if (!form.departmentId) errs.departmentId = 'Please select your department.';
    if (!form.academicYear) errs.academicYear = 'Please select your academic year.';
    setErrors(errs);
    setError(null);
    if (Object.keys(errs).length) return;
    const fd = new FormData();
    fd.append('fullName', form.fullName.trim());
    fd.append('departmentId', form.departmentId);
    fd.append('academicYear', form.academicYear);
    fd.append('phoneNumber', form.phoneNumber.trim());
    if (photo) fd.append('profileImage', photo);
    else if (removePhoto) fd.append('removeProfileImage', 'true');
    setSaving(true);
    try {
      const res = await studentService.updateProfile(fd);
      setUser(res.data.user);
      setForm(fromUser(res.data.user));
      setPhoto(null);
      setRemovePhoto(false);
      toast.success('Profile updated.');
    } catch (err) {
      setErrors(getFieldErrors(err));
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageLoader />;
  if (optError) return <Alert tone="error" action={<Button size="sm" variant="outline" onClick={retry}>Retry</Button>}>{optError}</Alert>;

  const shownImage = photoUrl ? null : removePhoto ? null : user.profileImage;

  return (
    <div>
      <PageHeader title="My Profile" description="Your details as other students see them on your listings." />
      <div className="grid gap-6 lg:grid-cols-3">
        <aside className="card h-fit p-6 text-center">
          <div className="relative mx-auto w-fit">
            {photoUrl ? <img src={photoUrl} alt="New profile preview" className="h-28 w-28 rounded-full object-cover ring-2 ring-white" /> : <Avatar src={shownImage} name={user.fullName} size="xl" />}
          </div>
          <h2 className="mt-4 text-lg font-semibold text-ink">{user.fullName}</h2>
          <p className="text-sm text-muted">{user.email}</p>
          <Badge tone={user.verificationStatus === 'APPROVED' ? 'green' : 'amber'} icon={BadgeCheck} className="mt-3">{VERIFICATION_LABELS[user.verificationStatus]} student</Badge>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink hover:bg-gray-50 focus-within:ring-4 focus-within:ring-brand-100">
              <Camera className="h-4 w-4" /> Change photo
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} />
            </label>
            {(user.profileImage || photo) && !removePhoto && (
              <Button size="sm" variant="danger-outline" leftIcon={Trash2} onClick={() => { setPhoto(null); setRemovePhoto(Boolean(user.profileImage)); }}>Remove</Button>
            )}
          </div>
          {(photo || removePhoto) && <p className="mt-2 text-xs text-amber-700">Unsaved photo change — click “Save changes”.</p>}
          <dl className="mt-6 space-y-3 border-t border-line pt-5 text-left text-sm">
            <div className="flex items-center gap-2.5"><Building2 className="h-4 w-4 text-muted" /><dd className="text-ink">{user.department?.name}</dd></div>
            <div className="flex items-center gap-2.5"><GraduationCap className="h-4 w-4 text-muted" /><dd className="text-ink">{ACADEMIC_YEAR_LABELS[user.academicYear]}</dd></div>
            <div className="flex items-center gap-2.5"><Phone className="h-4 w-4 text-muted" /><dd className="text-ink">{user.phoneNumber || 'No phone number'}</dd></div>
            <div className="flex items-center gap-2.5"><CalendarDays className="h-4 w-4 text-muted" /><dd className="text-ink">Joined {formatDate(user.createdAt)}</dd></div>
          </dl>
        </aside>

        <form onSubmit={save} noValidate className="card space-y-5 p-6 lg:col-span-2">
          <h2 className="text-base font-semibold text-ink">Edit details</h2>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Full name" required icon={User} value={form.fullName} onChange={set('fullName')} error={errors.fullName} className="sm:col-span-2" />
            <Input label="College email" icon={Mail} value={user.email} disabled hint="Your college email can't be changed." right={<Lock className="mr-2 h-4 w-4 text-muted" />} className="sm:col-span-2" />
            <Select label="Department" required value={form.departmentId} onChange={set('departmentId')} error={errors.departmentId} placeholder="Select department">
              {options.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
            <Select label="Academic year" required value={form.academicYear} onChange={set('academicYear')} error={errors.academicYear} placeholder="Select year">
              {options.academicYears.map((y) => <option key={y.value} value={y.value}>{y.label}</option>)}
            </Select>
            <Input label="Phone number" optional type="tel" icon={Phone} value={form.phoneNumber} onChange={set('phoneNumber')} error={errors.phoneNumber} placeholder="+91 98765 43210" hint="Not shown on your listings." className="sm:col-span-2" />
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-line pt-5 sm:flex-row sm:justify-between">
            <Button to="/settings" variant="ghost" leftIcon={Lock}>Change password</Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" onClick={reset} disabled={!dirty || saving}>Discard</Button>
              <Button type="submit" loading={saving} disabled={!dirty}>Save changes</Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
