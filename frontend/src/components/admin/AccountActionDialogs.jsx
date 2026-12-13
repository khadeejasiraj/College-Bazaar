import { useEffect, useId, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ReasonDialog } from './AdminUI';
import { adminService } from '../../services/adminService';
import { useToast } from '../../context/ToastContext';

function Consequences({ items, tone = 'amber' }) {
  const cls = tone === 'red' ? 'border-red-200 bg-red-50 text-red-900' : 'border-amber-200 bg-amber-50 text-amber-900';
  return (
    <ul className={`space-y-1.5 rounded-xl border p-3.5 text-sm ${cls}`}>
      {items.map((t) => (
        <li key={t} className="flex gap-2"><span aria-hidden>•</span><span>{t}</span></li>
      ))}
    </ul>
  );
}

/** Suspend → Reactivate → (only while suspended) Deactivate permanently. `kind` picks the dialog. */
export default function AccountActionDialogs({ kind, student, onClose, onDone }) {
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const confirmId = useId();
  useEffect(() => { if (kind) setTyped(''); }, [kind]);
  if (!student) return null;
  const name = student.fullName;

  const run = (fn) => async (reason) => {
    const r = await fn(reason);
    toast.success(r.message);
    onDone?.(r.data.student);
  };

  return (
    <>
      <ReasonDialog
        open={kind === 'suspend'}
        title={`Suspend ${name}?`}
        confirmLabel="Suspend account"
        label="Suspension reason"
        placeholder="e.g. Repeated reports of misleading listings"
        hint="The student will see this reason."
        onClose={onClose}
        onSubmit={run((reason) => adminService.suspend(student.id, reason))}
      >
        <p className="text-sm text-muted">Suspension is reversible. While suspended:</p>
        <Consequences items={[
          'The student is signed out of chat immediately and cannot sign back in to use the marketplace.',
          'They cannot create listings, send or answer requests, or chat.',
          'Their listings are hidden from the marketplace.',
          'Their open requests are cancelled and the other students are notified.',
          'The student sees the reason you enter below.',
        ]} />
      </ReasonDialog>

      <ReasonDialog
        open={kind === 'reactivate'}
        title={`Reactivate ${name}?`}
        confirmLabel="Reactivate account"
        tone="success"
        required={false}
        label="Note"
        placeholder="e.g. Issue resolved after discussion with the student"
        hint="Optional, kept in the audit log."
        onClose={onClose}
        onSubmit={run((reason) => adminService.reactivate(student.id, reason || undefined))}
      >
        <p className="text-sm text-muted">
          {name} will be able to sign in, list items, send requests and chat again. Their listings become visible again; requests cancelled during the suspension are not restored.
        </p>
      </ReasonDialog>

      <ReasonDialog
        open={kind === 'deactivate'}
        title="Deactivate account permanently?"
        confirmLabel="Deactivate permanently"
        label="Reason for deactivation"
        placeholder="Why is this account being closed for good?"
        hint="Recorded in the audit log."
        extraValid={typed === 'DEACTIVATE'}
        onClose={onClose}
        onSubmit={run((reason) => adminService.deactivate(student.id, reason, typed))}
        extraField={
          <div>
            <label htmlFor={confirmId} className="mb-1.5 block text-sm font-medium text-ink">
              Type <span className="font-mono font-bold text-red-700">DEACTIVATE</span> to confirm
            </label>
            <input id={confirmId} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false}
              className={`field-input font-mono ${typed && typed !== 'DEACTIVATE' ? 'field-input-error' : ''}`} aria-describedby={`${confirmId}-hint`} />
            <p id={`${confirmId}-hint`} className="mt-1.5 text-xs text-muted">Must match exactly (capital letters).</p>
          </div>
        }
      >
        <div className="flex gap-3 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
          <p><b>This cannot be undone.</b> {name}&apos;s account will be closed for good and cannot be reactivated.</p>
        </div>
        <Consequences tone="red" items={[
          'Sign-in is refused permanently and all sessions are revoked.',
          'All of their active listings are archived.',
          'Every open deal or request involving them is cancelled.',
          'Their data is kept: past transactions, reviews and reports stay on record.',
        ]} />
      </ReasonDialog>
    </>
  );
}
