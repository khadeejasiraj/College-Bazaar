import { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, Flag, GraduationCap, Handshake, Package, Star, UserX } from 'lucide-react';
import Avatar from '../../components/common/Avatar';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import Skeleton from '../../components/common/Skeleton';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import ReviewCard from '../../components/reviews/ReviewCard';
import ReportDialog from '../../components/reports/ReportDialog';
import { RatingSummary } from '../../components/reviews/Stars';
import { reviewService, userService } from '../../services/engagementService';
import { getErrorCode, getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { ACADEMIC_YEAR_LABELS, formatDate } from '../../utils/format';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** Module 8: a student's public profile — rating and reviews to check BEFORE dealing with them. No contact details. */
export default function PublicProfilePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page')) || 1;
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [reporting, setReporting] = useState(null);
  useDocumentTitle(profile ? profile.fullName : 'Student profile');

  const load = useCallback(() => {
    setError(null);
    setNotFound(false);
    userService.publicProfile(id).then((r) => setProfile(r.data.profile)).catch((e) => {
      if (getErrorCode(e) === 'USER_NOT_FOUND') setNotFound(true); else setError(getErrorMessage(e));
    });
  }, [id]);
  useEffect(() => { setProfile(null); load(); }, [load]);
  useEffect(() => {
    setReviews(null);
    reviewService.forUser(id, { page, limit: 10 }).then(setReviews).catch(() => setReviews({ data: { reviews: [] } }));
  }, [id, page]);

  if (notFound) return <EmptyState icon={UserX} title="Student not found" description="This profile does not exist or is no longer available." action={<Button to="/marketplace" variant="outline">Back to marketplace</Button>} />;
  if (error) return <Alert tone="error" action={<Button size="sm" variant="outline" onClick={load}>Retry</Button>}>{error}</Alert>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="card p-5 sm:p-6">
        {!profile ? (
          <div className="flex items-center gap-4"><Skeleton className="h-16 w-16 rounded-full" /><div className="space-y-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-56" /></div></div>
        ) : (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar src={profile.profileImage} name={profile.fullName} size="lg" />
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold text-ink">{profile.fullName}</h1>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                  <span className="inline-flex items-center gap-1"><GraduationCap className="h-4 w-4" />{profile.department || '—'} · {ACADEMIC_YEAR_LABELS[profile.academicYear] || ''}</span>
                  <span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" />Member since {formatDate(profile.memberSince, { month: 'short', year: 'numeric' })}</span>
                </p>
                <div className="mt-2"><RatingSummary summary={profile.rating} compact /></div>
              </div>
            </div>
            {!profile.isSelf && (
              <Button variant="danger-outline" size="sm" leftIcon={Flag} onClick={() => setReporting({ type: 'USER', id: profile.id, name: profile.fullName })}>Report student</Button>
            )}
          </div>
        )}
        {profile && (
          <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
            {[
              { label: 'Active listings', value: profile.activeListings, icon: Package },
              { label: 'Completed deals', value: profile.completedDeals, icon: Handshake },
              { label: 'Reviews', value: profile.rating.count, icon: Star },
            ].map((s) => (
              <div key={s.label} className="rounded-xl bg-gray-50 p-3">
                <s.icon className="mx-auto h-4 w-4 text-brand-600" aria-hidden />
                <dd className="mt-1 text-lg font-bold text-ink">{s.value}</dd>
                <dt className="text-xs text-muted">{s.label}</dt>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-ink">Reviews</h2>
            <p className="text-sm text-muted">Written by students after a completed purchase, exchange or donation.</p>
          </div>
        </div>
        {profile?.rating.count > 0 && <div className="card mb-4 p-5"><RatingSummary summary={profile.rating} showDistribution /></div>}
        {!reviews ? (
          <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
        ) : reviews.data.reviews.length === 0 ? (
          <EmptyState icon={Star} title="No reviews yet" description="This student has not been reviewed yet." />
        ) : (
          <>
            <ul className="space-y-3">
              {reviews.data.reviews.map((r) => <ReviewCard key={r.id} review={r} currentUserId={user.id} onReport={(rv) => setReporting({ type: 'REVIEW', id: rv.id, name: `${rv.reviewer?.fullName}'s review` })} />)}
            </ul>
            <Pagination meta={reviews.meta} onPage={(p) => setParams({ page: String(p) })} />
          </>
        )}
      </section>
      <ReportDialog open={Boolean(reporting)} target={reporting} onClose={() => setReporting(null)} />
    </div>
  );
}
