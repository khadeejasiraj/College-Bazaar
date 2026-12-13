import { useState } from 'react';
import { ChevronDown, IndianRupee, Loader2, Sparkles } from 'lucide-react';
import Button from '../common/Button';
import Alert from '../common/Alert';
import { Input, Select } from '../common/FormField';
import AIPricePredictionCard from './AIPricePredictionCard';
import { aiService } from '../../services/aiService';
import { getErrorCode, getErrorMessage, getFieldErrors } from '../../services/api';

/**
 * "AI Smart Price Assistant" (Module 6). Its fields start from what the seller already
 * typed in the listing form, but the suggestion is only applied when the seller clicks
 * "Use Suggested Price" — the listing price is never overwritten automatically.
 */
export default function PricePredictionForm({ listing, options, listingType, onUse, onOwnPrice, appliedId }) {
  const [open, setOpen] = useState(true);
  const [f, setF] = useState(null); // null → mirror the listing form until the user edits here
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const values = f || listing;
  const set = (k) => (e) => {
    setF({ ...values, [k]: e.target.value });
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  const generate = async () => {
    const errs = {};
    const price = Number(values.originalPrice);
    const age = Number(values.ageMonths);
    if (!String(values.originalPrice).trim() || !Number.isFinite(price) || price <= 0) errs.originalPrice = 'Enter what it cost new (more than ₹0).';
    else if (price > 1000000) errs.originalPrice = 'Original price cannot exceed ₹10,00,000.';
    if (String(values.ageMonths).trim() === '' || !Number.isInteger(age) || age < 0 || age > 600) errs.ageMonths = 'Enter the age in whole months (0–600).';
    if (!values.condition) errs.condition = 'Select a condition.';
    if (!values.categoryId) errs.categoryId = 'Select a category.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    setError(null);
    try {
      const r = await aiService.predictPrice({ originalPrice: price, productAgeMonths: age, condition: values.condition, categoryId: Number(values.categoryId) });
      setPrediction(r.data.prediction);
    } catch (err) {
      setPrediction(null);
      const fe = getFieldErrors(err);
      setErrors({ originalPrice: fe.originalPrice, ageMonths: fe.productAgeMonths, condition: fe.condition, categoryId: fe.categoryId });
      setError(getErrorCode(err) === 'AI_SERVICE_UNAVAILABLE'
        ? 'The AI price assistant is offline right now. You can still enter your own price.'
        : getErrorMessage(err, 'Could not generate a suggestion.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white" data-testid="ai-price-assistant">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-start gap-3 p-4 text-left sm:p-5" aria-expanded={open}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-secondary text-white shadow-md"><Sparkles className="h-5 w-5" /></span>
        <span className="flex-1">
          <span className="block font-semibold text-ink">AI Smart Price Assistant</span>
          <span className="mt-0.5 block text-sm text-muted">Not sure how much your product is worth? Let our AI model suggest a reasonable resale price based on its age, condition and category.</span>
        </span>
        <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-brand-100 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="ai-original-price" label="Original price when new (₹)" required icon={IndianRupee} inputMode="decimal" value={values.originalPrice} onChange={set('originalPrice')} error={errors.originalPrice} placeholder="What it cost new" />
            <Input id="ai-age" label="Product age (months)" required inputMode="numeric" value={values.ageMonths} onChange={set('ageMonths')} error={errors.ageMonths} placeholder="e.g. 12" />
            <Select id="ai-condition" label="Product condition" required value={values.condition} onChange={set('condition')} error={errors.condition} placeholder="Select condition">
              {options.conditions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
            <Select id="ai-category" label="Product category" required value={values.categoryId} onChange={set('categoryId')} error={errors.categoryId} placeholder="Select category">
              {options.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <Button onClick={generate} loading={loading} leftIcon={loading ? undefined : Sparkles} className="w-full sm:w-auto">
            {loading ? 'Predicting…' : 'Generate AI Suggested Price'}
          </Button>
          {loading && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Asking the trained model…</p>}
          {error && <Alert tone="warning">{error}</Alert>}
          {prediction && (
            <AIPricePredictionCard
              prediction={prediction}
              applied={appliedId === prediction.predictionId}
              canUse={listingType !== 'FREE_DONATION'}
              useLabel={listingType === 'FOR_EXCHANGE' ? 'Use as Expected Value' : 'Use Suggested Price'}
              onUse={() => onUse(prediction)}
              onOwn={onOwnPrice}
            />
          )}
        </div>
      )}
    </div>
  );
}
