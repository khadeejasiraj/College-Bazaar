import { Link } from 'react-router-dom';
import { Flag } from 'lucide-react';
import Avatar from '../common/Avatar';
import { StarRating } from './Stars';
import { REQUEST_TYPE_LABELS, formatDate } from '../../utils/format';

/** A single review. `as` = 'received' shows the reviewer, 'written' shows who it was about. */
export default function ReviewCard({ review, as = 'received', onReport, currentUserId }) {
  const person = as === 'written' ? review.reviewee : review.reviewer;
  const canReport = onReport && currentUserId && review.reviewer?.id !== currentUserId;
  return (
    <li className="card p-4 sm:p-5" data-testid="review">
      <div className="flex items-start gap-3">
        <Avatar src={person?.profileImage} name={person?.fullName} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {as === 'written' && <span className="text-xs text-muted">You reviewed</span>}
            <Link to={`/users/${person?.id}`} className="truncate text-sm font-semibold text-ink hover:text-brand-700">{person?.fullName}</Link>
            <StarRating value={review.rating} size="h-3.5 w-3.5" />
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {REQUEST_TYPE_LABELS[review.transaction?.requestType]} · “{review.transaction?.productTitle}” · {formatDate(review.createdAt)}
          </p>
          {review.comment ? <p className="mt-2 whitespace-pre-line break-words text-sm text-ink">{review.comment}</p> : <p className="mt-2 text-sm italic text-muted">No written comment.</p>}
        </div>
        {canReport && (
          <button type="button" onClick={() => onReport(review)} className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-600" aria-label="Report this review" title="Report this review">
            <Flag className="h-4 w-4" />
          </button>
        )}
      </div>
    </li>
  );
}
