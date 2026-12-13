import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, BellOff, CheckCheck, Settings2 } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import { Select } from '../../components/common/FormField';
import NotificationItem, { CATEGORY_LABELS } from '../../components/notifications/NotificationItem';
import { notificationService } from '../../services/engagementService';
import { getErrorMessage } from '../../services/api';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const STATUS = ['ALL', 'UNREAD'];

export default function NotificationsPage() {
  useDocumentTitle('Notifications');
  const toast = useToast();
  const { version, refresh } = useNotifications();
  const [params, setParams] = useSearchParams();
  const status = STATUS.includes(params.get('status')) ? params.get('status') : 'ALL';
  const category = CATEGORY_LABELS[params.get('category')] ? params.get('category') : '';
  const page = Number(params.get('page')) || 1;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const reqId = useRef(0);
  const load = useCallback(() => {
    const id = ++reqId.current;
    setError(null);
    notificationService
      .list({ status, page, limit: 15, ...(category ? { category } : {}) })
      .then((r) => id === reqId.current && setData(r))
      .catch((e) => id === reqId.current && setError(getErrorMessage(e)));
  }, [status, category, page]);
  useEffect(() => { load(); }, [load, version]);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v && v !== 'ALL') next.set(k, v); else next.delete(k);
    next.delete('page');
    setParams(next);
  };

  const markRead = async (n) => {
    try { await notificationService.markRead(n.id); refresh(); load(); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const open = (n) => { if (!n.isRead) notificationService.markRead(n.id).then(refresh).catch(() => {}); };
  const dismiss = async (n) => {
    try { await notificationService.dismiss(n.id); toast.success('Notification dismissed.'); refresh(); load(); } catch (e) { toast.error(getErrorMessage(e)); }
  };
  const markAll = async () => {
    setBusy(true);
    try { const r = await notificationService.markAllRead(); toast.success(r.message); refresh(); load(); } catch (e) { toast.error(getErrorMessage(e)); } finally { setBusy(false); }
  };

  const unread = data?.data.unreadCount ?? 0;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notifications"
        description="Updates about your deals, messages, listings, reviews and reports. They are saved, so nothing is lost while you are offline."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" leftIcon={Settings2} to="/settings#notifications">Preferences</Button>
            <Button size="sm" leftIcon={CheckCheck} onClick={markAll} loading={busy} disabled={!unread}>Mark all as read</Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          label="Notification status"
          value={status}
          onChange={(v) => setParam('status', v)}
          tabs={[{ value: 'ALL', label: 'All' }, { value: 'UNREAD', label: 'Unread', count: unread }]}
        />
        <Select aria-label="Filter by type" className="sm:w-48" value={category} onChange={(e) => setParam('category', e.target.value)}>
          <option value="">All types</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>

      {error && <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!data && !error ? (
        <div className="card space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : data && data.data.notifications.length === 0 ? (
        <EmptyState
          icon={status === 'UNREAD' ? Bell : BellOff}
          title={status === 'UNREAD' ? 'You are all caught up' : 'No notifications yet'}
          description={status === 'UNREAD' ? 'There are no unread notifications.' : 'When someone requests your item, replies to you or reviews you, it will show up here.'}
          action={status !== 'ALL' || category ? <Link className="text-sm font-semibold text-brand-700" to="/notifications">Show all notifications</Link> : null}
        />
      ) : data ? (
        <>
          <ul className="card divide-y divide-line/70 p-2" aria-label="Notifications">
            {data.data.notifications.map((n) => <NotificationItem key={n.id} n={n} onOpen={open} onMarkRead={markRead} onDismiss={dismiss} />)}
          </ul>
          <Pagination meta={data.meta} onPage={(p) => { const next = new URLSearchParams(params); next.set('page', String(p)); setParams(next); }} />
        </>
      ) : null}
    </div>
  );
}
