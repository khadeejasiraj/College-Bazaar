import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Users, Check, Eye, ShieldAlert } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Avatar from '../../components/common/Avatar';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import StudentDetailModal from '../../components/admin/StudentDetailModal';
import { VerificationBadge } from '../../components/admin/VerificationBadge';
import { AccountStatusBadge } from '../../components/admin/AdminUI';
import { ACCOUNT_STATUS_LABELS } from '../../components/admin/adminLabels';
import { adminService } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ACADEMIC_YEAR_LABELS, formatDate } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];
const LABEL = { PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', ALL: 'All' };
const ACCOUNT_STATUSES = ['ALL', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'];

/** Used for both "Verification" (defaults to PENDING) and "Students" (defaults to ALL). */
export default function StudentManagementPage({ verification = false }) {
  useDocumentTitle(verification ? 'Verification' : 'Students');
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const status = STATUSES.includes(params.get('status')) ? params.get('status') : verification ? 'PENDING' : 'ALL';
  const page = Number(params.get('page')) || 1;
  const search = params.get('q') || '';
  const account = ACCOUNT_STATUSES.includes(params.get('account')) ? params.get('account') : 'ALL';
  const [query, setQuery] = useState(search);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [approving, setApproving] = useState(null);

  const reqId = useRef(0);
  const load = useCallback(() => {
    const id = ++reqId.current;
    setError(null);
    adminService.students({ status, accountStatus: account, page, search: search || undefined, limit: 15 })
      .then((d) => id === reqId.current && setData(d))
      .catch((e) => id === reqId.current && setError(getErrorMessage(e)));
  }, [status, account, page, search]);
  useEffect(() => { setData(null); load(); }, [load]);
  useEffect(() => setQuery(search), [search]);

  const update = (next) => {
    const merged = { status, q: search, account, ...next };
    const out = {};
    if (merged.status !== (verification ? 'PENDING' : 'ALL')) out.status = merged.status;
    if (merged.q) out.q = merged.q;
    if (merged.account && merged.account !== 'ALL') out.account = merged.account;
    if (merged.page && merged.page > 1) out.page = String(merged.page);
    setParams(out);
  };

  const quickApprove = async (st) => {
    setApproving(st.id);
    try {
      const r = await adminService.approve(st.id);
      toast.success(r.message);
      load();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setApproving(null);
    }
  };

  // Verification queue keeps the quick-review modal; the Students list opens the full profile page.
  const nameEl = (st) => (verification
    ? <p className="truncate font-semibold text-ink">{st.fullName}</p>
    : <Link to={`/admin/students/${st.id}`} className="block truncate font-semibold text-ink hover:text-brand-700 hover:underline">{st.fullName}</Link>);
  const detailsBtn = (st, className = '') => (verification
    ? <Button size="sm" variant="outline" className={className} leftIcon={Eye} onClick={() => setSelected(st.id)}>Details</Button>
    : <Button size="sm" variant="outline" className={className} leftIcon={Eye} to={`/admin/students/${st.id}`}>View</Button>);

  return (
    <div>
      <PageHeader title={verification ? 'Verification management' : 'Student management'}
        description={verification ? 'Review new registrations and approve genuine students.' : 'All registered students, their verification and account status.'} />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
          <Tabs value={status} label="Verification status" onChange={(s) => update({ status: s, page: 1 })} tabs={STATUSES.map((s) => ({ value: s, label: LABEL[s] }))} />
          {!verification && (
            <select value={account} onChange={(e) => update({ account: e.target.value, page: 1 })} aria-label="Account status"
              className="field-input w-full py-2 sm:w-48">
              {ACCOUNT_STATUSES.map((a) => <option key={a} value={a}>{a === 'ALL' ? 'Any account status' : ACCOUNT_STATUS_LABELS[a]}</option>)}
            </select>
          )}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); update({ q: query.trim(), page: 1 }); }} className="relative w-full lg:w-80" role="search">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email or department…" aria-label="Search students" className="field-input pl-10 pr-20" />
          <Button type="submit" size="sm" variant="secondary" className="absolute right-1.5 top-1/2 -translate-y-1/2">Search</Button>
        </form>
      </div>

      {error ? <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert> : !data ? (
        <div className="card space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
      ) : data.data.students.length === 0 ? (
        <EmptyState icon={Users} title={search || account !== 'ALL' ? 'No matching students' : status === 'PENDING' ? 'No pending registrations' : 'No students here yet'}
          description={search || account !== 'ALL' ? 'Try a different name, email, department or filter.' : status === 'PENDING' ? 'New registrations will appear here for review.' : undefined}
          action={search || account !== 'ALL' ? <Button variant="outline" onClick={() => update({ q: '', account: 'ALL', page: 1 })}>Clear filters</Button> : null} />
      ) : (
        <>
          <div className="card overflow-hidden">
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="border-b border-line bg-gray-50/70 text-xs uppercase tracking-wider text-muted">
                <tr><th className="px-5 py-3 font-semibold">Student</th><th className="px-5 py-3 font-semibold">Department</th><th className="px-5 py-3 font-semibold">Registered</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.data.students.map((st) => (
                  <tr key={st.id} className="hover:bg-gray-50/60">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3"><Avatar src={st.profileImage} name={st.fullName} />
                        <div className="min-w-0">{nameEl(st)}<p className="truncate text-xs text-muted">{st.email}</p></div></div>
                    </td>
                    <td className="px-5 py-3"><p className="text-ink">{st.department?.name || '—'}</p><p className="text-xs text-muted">{ACADEMIC_YEAR_LABELS[st.academicYear]}</p></td>
                    <td className="px-5 py-3 text-muted">{formatDate(st.createdAt)}</td>
                    <td className="px-5 py-3"><div className="flex flex-wrap gap-1.5"><VerificationBadge status={st.verificationStatus} />{st.accountStatus && st.accountStatus !== 'ACTIVE' && <AccountStatusBadge status={st.accountStatus} />}{st.reportCount > 0 && <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600" title="Reports naming this student"><ShieldAlert className="h-3.5 w-3.5" aria-hidden />{st.reportCount}<span className="sr-only"> reports</span></span>}</div></td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        {st.verificationStatus === 'PENDING' && <Button size="sm" variant="success" leftIcon={Check} loading={approving === st.id} onClick={() => quickApprove(st)}>Approve</Button>}
                        {detailsBtn(st)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-line md:hidden">
              {data.data.students.map((st) => (
                <li key={st.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar src={st.profileImage} name={st.fullName} />
                    <div className="min-w-0 flex-1">
                      {nameEl(st)}
                      <p className="truncate text-xs text-muted">{st.email}</p>
                      <p className="mt-1 truncate text-xs text-muted">{st.department?.name} · {ACADEMIC_YEAR_LABELS[st.academicYear]}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1"><VerificationBadge status={st.verificationStatus} />{st.accountStatus && st.accountStatus !== 'ACTIVE' && <AccountStatusBadge status={st.accountStatus} />}</div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    {st.verificationStatus === 'PENDING' && <Button size="sm" variant="success" className="flex-1" leftIcon={Check} loading={approving === st.id} onClick={() => quickApprove(st)}>Approve</Button>}
                    {detailsBtn(st, 'flex-1')}
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-3 text-xs text-muted">{data.meta.total} student{data.meta.total === 1 ? '' : 's'}</p>
          <Pagination meta={data.meta} onPage={(pg) => update({ page: pg })} />
        </>
      )}
      <StudentDetailModal studentId={selected} onClose={() => setSelected(null)} onChanged={load} />
    </div>
  );
}
