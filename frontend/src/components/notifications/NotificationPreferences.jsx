import { useEffect, useState } from 'react';
import { BellRing, Lock, Save } from 'lucide-react';
import Button from '../common/Button';
import Alert from '../common/Alert';
import Skeleton from '../common/Skeleton';
import { notificationService } from '../../services/engagementService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const OPTIONS = [
  { key: 'transactionNotifications', label: 'Deal progress', desc: 'When the other person confirms the handover, and when a deal is completed.' },
  { key: 'chatNotifications', label: 'Chat messages', desc: 'A notification for unread messages (muted conversations never notify).' },
  { key: 'reviewNotifications', label: 'Reviews', desc: 'When someone reviews you after a completed deal.' },
  { key: 'recommendationNotifications', label: 'New listings for you', desc: 'When something is listed in a category you have been browsing (at most once every 12 hours).' },
];

/** Module 8.4: stored on the server and enforced there; essential notices cannot be switched off. */
export default function NotificationPreferences() {
  const toast = useToast();
  const [prefs, setPrefs] = useState(null);
  const [saved, setSaved] = useState(null);
  const [alwaysOn, setAlwaysOn] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    notificationService.preferences()
      .then((r) => { setPrefs(r.data.preferences); setSaved(r.data.preferences); setAlwaysOn(r.data.alwaysOn); })
      .catch((e) => setError(getErrorMessage(e)));
  }, []);

  const dirty = prefs && saved && OPTIONS.some((o) => prefs[o.key] !== saved[o.key]);
  const save = async () => {
    setBusy(true);
    try {
      const changed = Object.fromEntries(OPTIONS.filter((o) => prefs[o.key] !== saved[o.key]).map((o) => [o.key, prefs[o.key]]));
      const r = await notificationService.updatePreferences(changed);
      setPrefs(r.data.preferences);
      setSaved(r.data.preferences);
      toast.success(r.message);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card p-6" id="notifications">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink"><BellRing className="h-4 w-4 text-brand-600" />Notifications</h2>
      <p className="mt-0.5 text-sm text-muted">Choose which optional notifications you receive.</p>
      {error ? (
        <Alert tone="error" className="mt-4">{error}</Alert>
      ) : !prefs ? (
        <div className="mt-4 space-y-3">{OPTIONS.map((o) => <Skeleton key={o.key} className="h-12" />)}</div>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-line">
            {OPTIONS.map((o) => (
              <li key={o.key} className="flex items-start justify-between gap-4 py-3">
                <label htmlFor={`pref-${o.key}`} className="min-w-0 cursor-pointer">
                  <span className="block text-sm font-medium text-ink">{o.label}</span>
                  <span className="block text-xs text-muted">{o.desc}</span>
                </label>
                <input
                  id={`pref-${o.key}`}
                  type="checkbox"
                  role="switch"
                  checked={prefs[o.key]}
                  onChange={(e) => setPrefs((p) => ({ ...p, [o.key]: e.target.checked }))}
                  className="peer relative mt-0.5 h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-gray-300 transition-colors before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-brand-600 checked:before:translate-x-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
                />
              </li>
            ))}
          </ul>
          <div className="mt-4 rounded-xl bg-gray-50 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Lock className="h-3.5 w-3.5" />Always on</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">{alwaysOn.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
          <div className="mt-4 flex justify-end">
            <Button leftIcon={Save} onClick={save} loading={busy} disabled={!dirty}>Save preferences</Button>
          </div>
        </>
      )}
    </section>
  );
}
