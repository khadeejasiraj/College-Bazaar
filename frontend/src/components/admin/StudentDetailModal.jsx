import { useEffect, useState } from 'react';
import { Check, X, Mail, Phone, Building2, GraduationCap, CalendarDays, Package, ShieldCheck } from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import Avatar from '../common/Avatar';
import Alert from '../common/Alert';
import Skeleton from '../common/Skeleton';
import { Textarea } from '../common/FormField';
import { VerificationBadge } from './VerificationBadge';
import { adminService } from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ACADEMIC_YEAR_LABELS, formatDate, formatDateTime } from '../../utils/format';

export default function StudentDetailModal({ studentId, onClose, onChanged }) {
  const toast = useToast();
  const [student, setStudent] = useState(null);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('view'); // view | reject
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    if (!studentId) return;
    setStudent(null); setError(null); setMode('view'); setReason('');
    adminService.student(studentId).then((r) => setStudent(r.data.student)).catch((e) => setError(getErrorMessage(e)));
  }, [studentId]);

  const act = async (kind) => {
    setBusy(kind);
    try {
      const res = kind === 'approve' ? await adminService.approve(studentId) : await adminService.reject(studentId, reason.trim() || undefined);
      toast.success(res.message);
      setStudent((s) => ({ ...s, ...res.data.student }));
      setMode('view');
      onChanged?.(res.data.student);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const Row = ({ icon: Icon, label, value }) => (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
      <dt className="w-28 shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-ink">{value || '—'}</dd>
    </div>
  );

  const footer = student && (mode === 'reject' ? (
    <>
      <Button variant="outline" onClick={() => setMode('view')} disabled={Boolean(busy)}>Back</Button>
      <Button variant="danger" leftIcon={X} loading={busy === 'reject'} onClick={() => act('reject')}>Confirm rejection</Button>
    </>
  ) : (
    <>
      {student.verificationStatus !== 'REJECTED' && <Button variant="danger-outline" leftIcon={X} onClick={() => setMode('reject')} disabled={Boolean(busy)}>{student.verificationStatus === 'APPROVED' ? 'Revoke & reject' : 'Reject'}</Button>}
      {student.verificationStatus !== 'APPROVED' && <Button variant="success" leftIcon={Check} loading={busy === 'approve'} onClick={() => act('approve')}>Approve student</Button>}
    </>
  ));

  return (
    <Modal open={Boolean(studentId)} onClose={onClose} title="Student details" size="md" closeDisabled={Boolean(busy)} footer={footer}>
      {error ? <Alert tone="error">{error}</Alert> : !student ? (
        <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-40 w-full" /></div>
      ) : (
        <div>
          <div className="flex items-center gap-4">
            <Avatar src={student.profileImage} name={student.fullName} size="lg" />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-ink">{student.fullName}</p>
              <VerificationBadge status={student.verificationStatus} />
            </div>
          </div>
          <dl className="mt-4 divide-y divide-line">
            <Row icon={Mail} label="College email" value={student.email} />
            <Row icon={Phone} label="Phone" value={student.phoneNumber} />
            <Row icon={Building2} label="Department" value={student.department?.name} />
            <Row icon={GraduationCap} label="Academic year" value={ACADEMIC_YEAR_LABELS[student.academicYear]} />
            <Row icon={CalendarDays} label="Registered" value={formatDateTime(student.createdAt)} />
            <Row icon={Package} label="Listings" value={String(student.listingCount ?? 0)} />
            {student.verifiedAt && <Row icon={ShieldCheck} label="Reviewed" value={`${formatDate(student.verifiedAt)}${student.verifiedBy ? ` by ${student.verifiedBy}` : ''}`} />}
          </dl>
          {student.verificationStatus === 'REJECTED' && (
            <Alert tone="error" className="mt-3" title="Rejection reason">{student.rejectionReason || 'No reason provided.'}</Alert>
          )}
          {mode === 'reject' && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50/50 p-4">
              <Textarea label="Reason for rejection" optional value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3}
                placeholder="e.g. Email does not match college records" hint="The student will see this reason." />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
