import { useState } from 'react';
import { Tag, Repeat, Gift, IndianRupee, Info } from 'lucide-react';
import { Input, Select, Textarea, Field } from '../common/FormField';
import PricePredictionForm from '../ai/PricePredictionForm';
import Button from '../common/Button';
import Alert from '../common/Alert';
import ImagePicker from './ImagePicker';
import { validateProduct } from '../../utils/validation';
import { getErrorMessage, getFieldErrors } from '../../services/api';

const TYPE_ICONS = { FOR_SALE: Tag, FOR_EXCHANGE: Repeat, FREE_DONATION: Gift };

const toInitial = (p) => {
  if (!p) {
    return {
      title: '', description: '', categoryId: '', condition: '', listingType: 'FOR_SALE',
      originalPrice: '', sellingPrice: '', expectedValue: '', ageValue: '', ageUnit: 'months', pickupDetails: '',
    };
  }
  const months = p.productAgeMonths ?? 0;
  const useYears = months >= 12 && months % 12 === 0;
  const s = (v) => (v === null || v === undefined ? '' : String(v));
  return {
    title: p.title, description: p.description, categoryId: String(p.category?.id ?? ''), condition: p.condition,
    listingType: p.listingType, originalPrice: s(p.originalPrice),
    sellingPrice: p.listingType === 'FOR_SALE' ? s(p.sellingPrice) : '',
    expectedValue: s(p.expectedValue),
    ageValue: String(useYears ? months / 12 : months), ageUnit: useYears ? 'years' : 'months',
    pickupDetails: p.pickupDetails || '',
  };
};

function Section({ title, description, children }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function ChoiceCard({ selected, onSelect, title, description, icon: Icon, name, value }) {
  return (
    <label className={`relative flex cursor-pointer gap-3 rounded-xl border p-3.5 transition ${selected ? 'border-brand-500 bg-brand-50/70 ring-2 ring-brand-200' : 'border-line bg-white hover:border-gray-300'}`}>
      <input type="radio" name={name} value={value} checked={selected} onChange={() => onSelect(value)} className="sr-only" />
      {Icon && (
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-brand-600 text-white' : 'bg-gray-100 text-muted'}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>
      </span>
      <span className={`absolute right-3 top-3 h-4 w-4 rounded-full border-2 ${selected ? 'border-brand-600 bg-brand-600 shadow-[inset_0_0_0_2px_white]' : 'border-gray-300'}`} aria-hidden />
    </label>
  );
}

/** Shared Add / Edit product form. `onSubmit(formData)` must return a promise. */
export default function ProductForm({ options, product, onSubmit, submitLabel, onCancel, priceAssistant = false }) {
  const isEdit = Boolean(product);
  const [v, setV] = useState(() => toInitial(product));
  const [files, setFiles] = useState([]);
  const [removedIds, setRemovedIds] = useState(() => new Set());
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  /** Module 6: id of the AI suggestion the seller applied (stored separately from the listing price). */
  const [predictionId, setPredictionId] = useState(null);

  const { maxProductImages: maxImages, maxImageSizeMb: maxMb } = options.uploads;
  const existing = product?.images || [];
  const imageCount = existing.filter((i) => !removedIds.has(i.id)).length + files.length;

  const set = (key) => (e) => {
    const value = e?.target ? e.target.value : e;
    setV((s) => ({ ...s, [key]: value }));
    if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }));
  };

  const setType = (t) => {
    setV((s) => ({ ...s, listingType: t, sellingPrice: t === 'FOR_SALE' ? s.sellingPrice : '', expectedValue: t === 'FOR_EXCHANGE' ? s.expectedValue : '' }));
    setErrors((x) => ({ ...x, listingType: undefined, sellingPrice: undefined, expectedValue: undefined }));
  };

  const toggleRemove = (id) =>
    setRemovedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async (e) => {
    e.preventDefault();
    setFormError(null);
    const errs = validateProduct(v, { requireImages: true, imageCount });
    if (imageCount > maxImages) errs.images = `A listing can have at most ${maxImages} images.`;
    setErrors(errs);
    if (Object.keys(errs).length) {
      setFormError('Please fix the highlighted fields.');
      const first = document.querySelector('[aria-invalid="true"]');
      first?.focus();
      return;
    }

    const fd = new FormData();
    fd.append('title', v.title.trim());
    fd.append('description', v.description.trim());
    fd.append('categoryId', v.categoryId);
    fd.append('condition', v.condition);
    fd.append('listingType', v.listingType);
    fd.append('productAgeMonths', String(Number(v.ageValue) * (v.ageUnit === 'years' ? 12 : 1)));
    // Optional fields: send blanks in edit mode so the user can clear them.
    if (v.originalPrice.trim() || isEdit) fd.append('originalPrice', v.originalPrice.trim());
    if (v.pickupDetails.trim() || isEdit) fd.append('pickupDetails', v.pickupDetails.trim());
    if (v.listingType === 'FOR_SALE') fd.append('sellingPrice', v.sellingPrice.trim());
    if (v.listingType === 'FOR_EXCHANGE' && (v.expectedValue.trim() || isEdit)) fd.append('expectedValue', v.expectedValue.trim());
    if (isEdit && removedIds.size) fd.append('removeImageIds', JSON.stringify([...removedIds]));
    if (!isEdit && predictionId) fd.append('pricePredictionId', predictionId);
    files.forEach((f) => fd.append('images', f));

    setSubmitting(true);
    try {
      await onSubmit(fd);
    } catch (err) {
      const fe = getFieldErrors(err);
      setErrors((x) => ({ ...x, ...fe }));
      setFormError(getErrorMessage(err, 'Could not save the listing.'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {formError && <Alert tone="error">{formError}</Alert>}

      <Section title="Photos" description="Clear photos help your listing get noticed.">
        <ImagePicker
          existing={existing}
          removedIds={removedIds}
          onToggleRemove={toggleRemove}
          files={files}
          onFilesChange={(f) => { setFiles(f); setErrors((x) => ({ ...x, images: undefined })); }}
          max={maxImages}
          maxMb={maxMb}
          error={errors.images}
          onError={(m) => setErrors((x) => ({ ...x, images: m || undefined }))}
        />
      </Section>

      <Section title="Product information">
        <Input label="Product title" required value={v.title} onChange={set('title')} error={errors.title} maxLength={120}
          placeholder="e.g. Engineering Graphics drafter set" />
        <Textarea label="Description" required value={v.description} onChange={set('description')} error={errors.description} maxLength={2000}
          placeholder="Edition, brand, what's included, any defects, reason for selling…" />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select label="Category" required value={v.categoryId} onChange={set('categoryId')} error={errors.categoryId} placeholder="Select a category">
            {options.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Field label="Product age" required htmlFor="age" error={errors.ageValue} hint="How long you've had it.">
            <div className="flex gap-2">
              <input id="age" type="number" inputMode="numeric" min="0" step="1" value={v.ageValue} onChange={set('ageValue')}
                aria-invalid={Boolean(errors.ageValue)} placeholder="e.g. 6" className={`field-input ${errors.ageValue ? 'field-input-error' : ''}`} />
              <select aria-label="Age unit" value={v.ageUnit} onChange={set('ageUnit')} className="field-input w-32 shrink-0">
                <option value="months">months</option>
                <option value="years">years</option>
              </select>
            </div>
          </Field>
        </div>
      </Section>

      <Section title="Condition" description="Be honest — it builds trust with fellow students.">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Condition">
          {options.conditions.map((c) => (
            <ChoiceCard key={c.value} name="condition" value={c.value} title={c.label} description={c.description}
              selected={v.condition === c.value} onSelect={set('condition')} />
          ))}
        </div>
        {errors.condition && <p className="text-xs font-medium text-red-600" role="alert">{errors.condition}</p>}
      </Section>

      <Section title="Listing type & price" description="All prices are in Indian Rupees (INR).">
        <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Listing type">
          {options.listingTypes.map((t) => (
            <ChoiceCard key={t.value} name="listingType" value={t.value} title={t.label} description={t.description}
              icon={TYPE_ICONS[t.value]} selected={v.listingType === t.value} onSelect={setType} />
          ))}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {v.listingType === 'FOR_SALE' && (
            <Input id="sellingPrice" label="Selling price (₹)" required icon={IndianRupee} inputMode="decimal" value={v.sellingPrice} onChange={set('sellingPrice')}
              error={errors.sellingPrice} placeholder="e.g. 450" hint="Must be greater than zero." />
          )}
          {v.listingType === 'FOR_EXCHANGE' && (
            <Input id="expectedValue" label="Expected value (₹)" optional icon={IndianRupee} inputMode="decimal" value={v.expectedValue} onChange={set('expectedValue')}
              error={errors.expectedValue} placeholder="e.g. 500" hint="Rough value of what you'd like in exchange." />
          )}
          {v.listingType === 'FREE_DONATION' && (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 sm:col-span-1">
              <Gift className="h-5 w-5 shrink-0" /> This item will be listed as <b>FREE</b> (price ₹0).
            </div>
          )}
          <Input label="Original price (₹)" optional icon={IndianRupee} inputMode="decimal" value={v.originalPrice} onChange={set('originalPrice')}
            error={errors.originalPrice} placeholder="What it cost new" />
        </div>
        {v.listingType === 'FOR_EXCHANGE' && (
          <p className="flex items-start gap-2 text-xs text-muted"><Info className="mt-px h-4 w-4 shrink-0" /> Your listing will show that the product is available for exchange.</p>
        )}
        {priceAssistant && v.listingType !== 'FREE_DONATION' && (
          <PricePredictionForm
            options={options}
            listingType={v.listingType}
            appliedId={predictionId}
            listing={{
              originalPrice: v.originalPrice,
              ageMonths: v.ageValue === '' ? '' : String(Number(v.ageValue) * (v.ageUnit === 'years' ? 12 : 1)),
              condition: v.condition,
              categoryId: v.categoryId,
            }}
            onUse={(p) => {
              // Only on an explicit click; the seller can still edit the price afterwards.
              const key = v.listingType === 'FOR_EXCHANGE' ? 'expectedValue' : 'sellingPrice';
              setV((s) => ({ ...s, [key]: String(p.predictedPrice) }));
              setErrors((x) => ({ ...x, [key]: undefined }));
              setPredictionId(p.predictionId);
            }}
            onOwnPrice={() => {
              setPredictionId(null);
              document.getElementById(v.listingType === 'FOR_EXCHANGE' ? 'expectedValue' : 'sellingPrice')?.focus();
            }}
          />
        )}
      </Section>

      <Section title="Pickup details" description="Where on campus can students collect it?">
        <Textarea label="Pickup / location details" optional value={v.pickupDetails} onChange={set('pickupDetails')} error={errors.pickupDetails}
          maxLength={300} rows={3} placeholder="e.g. Near the main library, weekdays after 4 pm" />
      </Section>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-col-reverse gap-2 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
        {onCancel && <Button variant="outline" onClick={onCancel} disabled={submitting}>Cancel</Button>}
        <Button type="submit" size="lg" loading={submitting}>{submitting ? (isEdit ? 'Saving…' : 'Publishing…') : submitLabel}</Button>
      </div>
    </form>
  );
}
