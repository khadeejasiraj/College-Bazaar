import { useCallback, useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import Button from '../common/Button';
import Skeleton from '../common/Skeleton';
import { StarRating } from './Stars';
import ReviewDialog from './ReviewDialog';
import { reviewService } from '../../services/engagementService';

/** Module 8: on a COMPLETED request page — write your review and see the other student's review of you. */
export default function TransactionReviewPanel({ transactionId, otherName, productTitle }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => {
    reviewService.forTransaction(transactionId).then((r) => setData(r.data)).catch(() => setFailed(true));
  }, [transactionId]);
  useEffect(() => { load(); }, [load]);
  const first = otherName?.split(' ')[0] || 'them';

  return (
    <section className="card space-y-3 p-5" data-testid="transaction-reviews">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-ink"><Star className="h-4 w-4 text-amber-500" />Reviews</h2>
      {failed ? (
        <p className="text-sm text-muted">Reviews could not be loaded.</p>
      ) : !data ? (
        <Skeleton className="h-16" />
      ) : (
        <>
          {data.myReview ? (
            <div className="rounded-xl bg-gray-50 p-3 text-sm">
              <p className="text-xs text-muted">Your review of {first}</p>
              <StarRating value={data.myReview.rating} className="mt-1" />
              {data.myReview.comment && <p className="mt-1 break-words text-ink">{data.myReview.comment}</p>}
            </div>
          ) : data.canReview ? (
            <div>
              <p className="text-sm text-muted">How was the deal with {first}? Your rating helps other students.</p>
              <Button className="mt-3 w-full" leftIcon={Star} onClick={() => setOpen(true)}>Leave a review</Button>
            </div>
          ) : null}
          {data.reviewOfMe ? (
            <div className="rounded-xl bg-amber-50/60 p-3 text-sm">
              <p className="text-xs text-muted">{first}'s review of you</p>
              <StarRating value={data.reviewOfMe.rating} className="mt-1" />
              {data.reviewOfMe.comment && <p className="mt-1 break-words text-ink">{data.reviewOfMe.comment}</p>}
            </div>
          ) : (
            <p className="text-xs text-muted">{first} hasn't reviewed you yet.</p>
          )}
        </>
      )}
      <ReviewDialog open={open} transactionId={transactionId} otherName={otherName} productTitle={productTitle} onClose={() => setOpen(false)} onDone={load} />
    </section>
  );
}
