// Client-side checks mirror the backend rules (the backend remains the authority).

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^\+?[0-9]{10,15}$/;
export const NAME_RE = /^[\p{L}][\p{L} .'-]*$/u;

export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (p) => p.length >= 8 && p.length <= 72 },
  { id: 'lower', label: 'A lowercase letter', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'An uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { id: 'num', label: 'A number', test: (p) => /[0-9]/.test(p) },
  { id: 'sym', label: 'A special character', test: (p) => /[^A-Za-z0-9]/.test(p) },
];
export const passwordError = (p) => {
  if (!p) return 'Password is required.';
  const failed = PASSWORD_RULES.find((r) => !r.test(p));
  return failed ? `Password needs: ${failed.label.toLowerCase()}.` : null;
};

export const nameError = (v) => {
  const t = (v || '').trim();
  if (!t) return 'Full name is required.';
  if (t.length < 2) return 'Full name must be at least 2 characters.';
  if (t.length > 100) return 'Full name must be at most 100 characters.';
  if (!NAME_RE.test(t)) return 'Use letters, spaces, dots, hyphens and apostrophes only.';
  return null;
};

export const phoneError = (v) => {
  const t = (v || '').replace(/[\s-]/g, '');
  if (!t) return null;
  return PHONE_RE.test(t) ? null : 'Enter a valid phone number (10–15 digits).';
};

export const emailDomainError = (email, domains) => {
  const e = (email || '').trim().toLowerCase();
  if (!e) return 'College email is required.';
  if (!EMAIL_RE.test(e)) return 'Please enter a valid email address.';
  if (domains?.length && !domains.includes(e.split('@')[1])) {
    return `Use your college email (${domains.map((d) => '@' + d).join(', ')}).`;
  }
  return null;
};

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const imageFileError = (file, maxMb) => {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return `"${file.name}" is not a JPEG, PNG or WebP image.`;
  if (file.size > maxMb * 1024 * 1024) return `"${file.name}" is larger than ${maxMb} MB.`;
  return null;
};

const MONEY_RE = /^\d+(\.\d{1,2})?$/;
export const MAX_PRICE = 1000000;
export const moneyError = (v, label, { required = false, positive = false } = {}) => {
  const t = String(v ?? '').trim();
  if (!t) return required ? `${label} is required.` : null;
  if (!MONEY_RE.test(t)) return `${label} must be a valid amount (max 2 decimals).`;
  const n = Number(t);
  if (positive && n <= 0) return `${label} must be greater than zero.`;
  if (n > MAX_PRICE) return `${label} cannot exceed ₹10,00,000.`;
  return null;
};

export const validateProduct = (v, { requireImages = true, imageCount = 0 } = {}) => {
  const e = {};
  const title = v.title.trim();
  if (title.length < 3) e.title = 'Title must be at least 3 characters.';
  else if (title.length > 120) e.title = 'Title must be at most 120 characters.';
  const desc = v.description.trim();
  if (desc.length < 10) e.description = 'Description must be at least 10 characters.';
  else if (desc.length > 2000) e.description = 'Description must be at most 2000 characters.';
  if (!v.categoryId) e.categoryId = 'Please select a category.';
  if (!v.condition) e.condition = 'Please select the condition.';
  if (!v.listingType) e.listingType = 'Please select a listing type.';
  const orig = moneyError(v.originalPrice, 'Original price');
  if (orig) e.originalPrice = orig;
  if (v.listingType === 'FOR_SALE') {
    const sp = moneyError(v.sellingPrice, 'Selling price', { required: true, positive: true });
    if (sp) e.sellingPrice = sp;
  }
  if (v.listingType === 'FOR_EXCHANGE') {
    const ev = moneyError(v.expectedValue, 'Expected value');
    if (ev) e.expectedValue = ev;
  }
  const age = String(v.ageValue ?? '').trim();
  if (age === '') e.ageValue = 'Product age is required.';
  else if (!/^\d+$/.test(age)) e.ageValue = 'Enter a whole number.';
  else if (Number(age) * (v.ageUnit === 'years' ? 12 : 1) > 600) e.ageValue = 'Product age looks too large.';
  if ((v.pickupDetails || '').length > 300) e.pickupDetails = 'Pickup details must be at most 300 characters.';
  if (requireImages && imageCount < 1) e.images = 'Please add at least one product image.';
  return e;
};
