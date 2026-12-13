import { useCallback, useEffect, useState } from 'react';
import { Globe, Plus } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import Alert from '../../components/common/Alert';
import Skeleton from '../../components/common/Skeleton';
import { Input } from '../../components/common/FormField';
import SettingsPage from '../SettingsPage';
import { adminService } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { metaService } from '../../services/metaService';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function AdminSettingsPage() {
  useDocumentTitle('Settings');
  const toast = useToast();
  const [domains, setDomains] = useState(null);
  const [error, setError] = useState(null);
  const [value, setValue] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [toggling, setToggling] = useState(null);

  const load = useCallback(() => {
    adminService.domains().then((r) => setDomains(r.data.domains)).catch((e) => setError(getErrorMessage(e)));
  }, []);
  useEffect(load, [load]);

  const add = async (e) => {
    e.preventDefault();
    const d = value.trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return setFieldError('Enter a valid domain such as college.ac.in');
    setFieldError(null);
    setAdding(true);
    try {
      await adminService.addDomain(d);
      toast.success(`@${d} can now be used to register.`);
      setValue('');
      metaService.options({ force: true }).catch(() => {});
      load();
    } catch (err) {
      setFieldError(getErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const toggle = async (d) => {
    setToggling(d.id);
    try {
      const r = await adminService.toggleDomain(d.id, !d.isActive);
      toast.success(r.message);
      metaService.options({ force: true }).catch(() => {});
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setToggling(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" description="Platform configuration and your admin account." />
      <section className="card p-6">
        <h2 className="flex items-center gap-2 text-base font-semibold text-ink"><Globe className="h-5 w-5 text-brand-600" /> College email domains</h2>
        <p className="mt-0.5 text-sm text-muted">Only emails on an active domain can register. Domain checks are separate from admin approval — every student still needs to be approved.</p>
        {error && <Alert tone="error" className="mt-4">{error}</Alert>}
        <ul className="mt-5 divide-y divide-line rounded-xl border border-line">
          {!domains ? <li className="p-4"><Skeleton className="h-6 w-full" /></li> : domains.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="min-w-0 truncate font-mono text-sm text-ink">@{d.domain}</span>
              <div className="flex items-center gap-3">
                <Badge tone={d.isActive ? 'green' : 'gray'}>{d.isActive ? 'Active' : 'Disabled'}</Badge>
                <Button size="sm" variant="outline" loading={toggling === d.id} onClick={() => toggle(d)}>{d.isActive ? 'Disable' : 'Enable'}</Button>
              </div>
            </li>
          ))}
        </ul>
        <form onSubmit={add} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
          <Input aria-label="New domain" placeholder="e.g. students.college.ac.in" value={value} onChange={(e) => setValue(e.target.value)} error={fieldError} className="flex-1" />
          <Button type="submit" leftIcon={Plus} loading={adding} className="sm:mt-0.5">Add domain</Button>
        </form>
      </section>
      <SettingsPage admin />
    </div>
  );
}
