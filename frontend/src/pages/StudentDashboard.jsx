import { useEffect, useState } from 'react';
import { PlusCircle, Package, Store, UserRound, BadgeCheck, CircleDot, CheckCircle2, Archive, ArrowRight, Settings, Inbox, Send, History, Handshake, MessageCircle, Sparkles, Star, Bell, PenLine } from 'lucide-react';
import { Link } from 'react-router-dom';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import Skeleton from '../components/common/Skeleton';
import EmptyState from '../components/common/EmptyState';
import Alert from '../components/common/Alert';
import ProductCard, { ProductCardSkeleton, ProductGrid } from '../components/products/ProductCard';
import { useAuth } from '../context/AuthContext';
import { productService } from '../services/productService';
import { marketplaceService } from '../services/marketplaceService';
import { requestService } from '../services/requestService';
import { getErrorMessage } from '../services/api';
import { ACADEMIC_YEAR_LABELS, formatDate } from '../utils/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useChat } from '../context/ChatContext';
import RecommendationSection from '../components/ai/RecommendationSection';
import { userService } from '../services/engagementService';
import { useNotifications } from '../context/NotificationContext';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function StudentDashboard() {
  useDocumentTitle('Dashboard');
  const { user } = useAuth();
  const { unread } = useChat();
  const [mine, setMine] = useState(null);
  const [recent, setRecent] = useState(null);
  const [summary, setSummary] = useState(null);
  const [personal, setPersonal] = useState(null);
  const { unreadCount } = useNotifications();
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setError(null);
    Promise.all([productService.myListings({ limit: 4 }), marketplaceService.recent(4), requestService.summary(), userService.dashboard()])
      .then(([m, r, s, d]) => { setMine(m.data); setRecent(r.data.products); setSummary(s.data.summary); setPersonal(d.data); })
      .catch((err) => setError(getErrorMessage(err)));
  }, [reload]);

  const counts = mine?.statusCounts;
  const stats = [
    { label: 'Total listings', value: counts?.ALL, icon: Package, tone: 'bg-brand-50 text-brand-700', to: '/my-listings' },
    { label: 'Active', value: counts?.ACTIVE, icon: CircleDot, tone: 'bg-emerald-50 text-emerald-700', to: '/my-listings?status=ACTIVE' },
    { label: 'Sold', value: counts?.SOLD, icon: CheckCircle2, tone: 'bg-amber-50 text-amber-700', to: '/my-listings?status=SOLD' },
    { label: 'Archived', value: counts?.ARCHIVED, icon: Archive, tone: 'bg-gray-100 text-gray-700', to: '/my-listings?status=ARCHIVED' },
  ];
  const quick = [
    { to: '/marketplace', label: 'Marketplace', desc: 'Search and browse listings', icon: Store },
    { to: '/products/new', label: 'Add Product', desc: 'List an item in minutes', icon: PlusCircle },
    { to: '/requests/incoming', label: 'Incoming Requests', desc: summary ? `${summary.incomingPending} waiting for your reply` : 'Requests for your products', icon: Inbox },
    { to: '/requests/mine', label: 'My Requests', desc: summary ? `${summary.myPending + summary.myAccepted} open` : 'Requests you have sent', icon: Send },
    { to: '/messages', label: 'Messages', desc: unread.unreadConversations ? `${unread.unreadConversations} unread conversation${unread.unreadConversations === 1 ? '' : 's'}` : 'Chat with buyers and sellers', icon: MessageCircle },
    { to: '/marketplace/recommended', label: 'Recommended For You', desc: 'AI picks based on your activity', icon: Sparkles },
  ];
  const trading = [
    { label: 'Requests to answer', value: summary?.incomingPending, icon: Inbox, tone: 'bg-red-50 text-red-600', to: '/requests/incoming?status=PENDING' },
    { label: 'Deals in progress', value: summary && summary.incomingAccepted + summary.myAccepted, icon: Handshake, tone: 'bg-brand-50 text-brand-700', to: '/requests/mine?status=ACCEPTED' },
    { label: 'Requests sent (pending)', value: summary?.myPending, icon: Send, tone: 'bg-amber-50 text-amber-700', to: '/requests/mine?status=PENDING' },
    { label: 'Completed transactions', value: summary?.completed, icon: History, tone: 'bg-emerald-50 text-emerald-700', to: '/transactions' },
  ];
  // Module 8.6: personal trust & engagement figures (GET /students/me/dashboard).
  const engagement = [
    { label: 'My average rating', value: personal ? (personal.rating.average === null ? '—' : `${personal.rating.average.toFixed(1)} ★`) : undefined, sub: personal ? `${personal.rating.count} review${personal.rating.count === 1 ? '' : 's'}` : '', icon: Star, tone: 'bg-amber-50 text-amber-600', to: '/reviews?tab=received', key: 'rating' },
    { label: 'Reviews to write', value: personal?.reviewsToWrite, icon: PenLine, tone: 'bg-brand-50 text-brand-700', to: '/reviews', key: 'to-review' },
    { label: 'Unread notifications', value: personal ? unreadCount : undefined, icon: Bell, tone: 'bg-red-50 text-red-600', to: '/notifications', key: 'notifications' },
    { label: 'Unread conversations', value: personal ? unread.unreadConversations : undefined, icon: MessageCircle, tone: 'bg-sky-50 text-sky-700', to: '/messages', key: 'messages' },
  ];

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-secondary p-6 text-white sm:p-8">
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-brand-100">{greeting()},</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{user.fullName} 👋</h1>
            <p className="mt-2 max-w-lg text-sm text-brand-100">Got something you don't use anymore? A fellow student might need it.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button to="/products/new" variant="white" leftIcon={PlusCircle}>Add Product</Button>
            <Button to="/my-listings" className="border border-white/40 bg-white/10 text-white hover:bg-white/20" leftIcon={Package}>My Listings</Button>
          </div>
        </div>
      </section>

      {error && <Alert tone="error" action={<Button size="sm" variant="outline" onClick={() => setReload((x) => x + 1)}>Retry</Button>}>{error}</Alert>}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card p-6">
          <div className="flex items-center gap-4">
            <Avatar src={user.profileImage} name={user.fullName} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-ink">{user.fullName}</h2>
              <p className="truncate text-sm text-muted">{user.email}</p>
              <Badge tone="green" icon={BadgeCheck} className="mt-2">Verified Student</Badge>
            </div>
          </div>
          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted">Department</dt><dd className="text-right font-medium text-ink">{user.department?.name || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Academic year</dt><dd className="font-medium text-ink">{ACADEMIC_YEAR_LABELS[user.academicYear] || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Member since</dt><dd className="font-medium text-ink">{formatDate(user.createdAt)}</dd></div>
          </dl>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button to="/profile" variant="outline" size="sm" leftIcon={UserRound}>Edit profile</Button>
            <Button to="/settings" variant="outline" size="sm" leftIcon={Settings}>Settings</Button>
          </div>
        </section>

        <section className="space-y-6 lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {stats.map((s) => (
              <Link key={s.label} to={s.to} className="card p-4 transition-shadow hover:shadow-pop">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${s.tone}`}><s.icon className="h-[18px] w-[18px]" /></div>
                {counts ? <p className="mt-3 text-2xl font-bold text-ink">{s.value}</p> : <Skeleton className="mt-3 h-7 w-10" />}
                <p className="text-xs text-muted">{s.label}</p>
              </Link>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {trading.map((s) => (
              <Link key={s.label} to={s.to} className="card p-4 transition-shadow hover:shadow-pop">
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${s.tone}`}><s.icon className="h-[18px] w-[18px]" /></div>
                {summary ? <p className="mt-3 text-2xl font-bold text-ink">{s.value}</p> : <Skeleton className="mt-3 h-7 w-10" />}
                <p className="text-xs text-muted">{s.label}</p>
              </Link>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {engagement.map((s) => (
              <Link key={s.key} to={s.to} className="card p-4 transition-shadow hover:shadow-pop" data-testid={`dash-${s.key}`}>
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${s.tone}`}><s.icon className="h-[18px] w-[18px]" /></div>
                {s.value !== undefined ? <p className="mt-3 text-2xl font-bold text-ink">{s.value}</p> : <Skeleton className="mt-3 h-7 w-10" />}
                <p className="text-xs text-muted">{s.label}{s.sub ? <span className="block text-[11px]">{s.sub}</span> : null}</p>
              </Link>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {quick.map((q) => (
              <Link key={q.to} to={q.to} className="card group flex items-center gap-4 p-4 transition-shadow hover:shadow-pop">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-600 group-hover:text-white"><q.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{q.label}</span>
                  <span className="block truncate text-xs text-muted">{q.desc}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Your recent listings</h2>
            <p className="text-sm text-muted">The latest products you've posted.</p>
          </div>
          <Link to="/my-listings" className="text-sm font-semibold text-brand-700 hover:text-brand-800">View all</Link>
        </div>
        {!mine ? (
          <ProductGrid>{[0, 1, 2, 3].map((i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
        ) : mine.products.length === 0 ? (
          <EmptyState icon={Package} title="You haven't listed anything yet" description="Post your first product — textbooks, gadgets, lab gear and more." action={<Button to="/products/new" leftIcon={PlusCircle}>Add your first product</Button>} />
        ) : (
          <ProductGrid>{mine.products.map((p) => <ProductCard key={p.id} product={p} showStatus showSeller={false} />)}</ProductGrid>
        )}
      </section>

      <RecommendationSection limit={4} />

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">New on campus</h2>
            <p className="text-sm text-muted">Recently listed by students.</p>
          </div>
          <Link to="/marketplace/browse" className="text-sm font-semibold text-brand-700 hover:text-brand-800">Browse all</Link>
        </div>
        {!recent ? (
          <ProductGrid>{[0, 1, 2, 3].map((i) => <ProductCardSkeleton key={i} />)}</ProductGrid>
        ) : recent.length === 0 ? (
          <EmptyState icon={Store} title="No listings yet" description="Be the first to list something on College Bazaar!" />
        ) : (
          <ProductGrid>{recent.map((p) => <ProductCard key={p.id} product={p} />)}</ProductGrid>
        )}
      </section>
    </div>
  );
}
