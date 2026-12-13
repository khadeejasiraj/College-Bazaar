import { BrainCircuit, Check, PencilLine, Sparkles } from 'lucide-react';
import Button from '../common/Button';
import { formatINR } from '../../utils/format';

/** Shows a real model prediction. No confidence % is shown: Linear Regression gives none we could honestly report. */
export default function AIPricePredictionCard({ prediction, applied, useLabel = 'Use Suggested Price', onUse, onOwn, canUse = true }) {
  return (
    <div className="animate-pop-in overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-secondary p-[1px] shadow-card" data-testid="ai-price-card">
      <div className="rounded-[15px] bg-white p-5">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-brand-700"><Sparkles className="h-4 w-4" /> AI Suggested Price</p>
        <p className="mt-1 text-4xl font-extrabold tracking-tight text-ink" data-testid="ai-suggested-price">{formatINR(prediction.predictedPrice)}</p>
        <p className="mt-1 text-sm text-muted">Based on the product details and trained machine learning model.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {canUse && (
            <Button leftIcon={applied ? Check : Sparkles} onClick={onUse} disabled={applied} variant={applied ? 'success' : 'primary'}>
              {applied ? 'Suggested price applied' : useLabel}
            </Button>
          )}
          <Button variant="outline" leftIcon={PencilLine} onClick={onOwn}>Enter My Own Price</Button>
        </div>
        <p className="mt-4 flex items-start gap-1.5 text-xs text-muted">
          <BrainCircuit className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>
            AI predictions are estimates and actual resale value may vary. You always decide the final price.
            Model {prediction.modelVersion} (Linear Regression) trained on a synthetic prototype dataset, not real market prices.
          </span>
        </p>
      </div>
    </div>
  );
}
