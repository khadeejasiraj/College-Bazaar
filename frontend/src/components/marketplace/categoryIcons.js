import { BookOpen, Laptop, PencilRuler, FlaskConical, DraftingCompass, Armchair, Shirt, Dumbbell, Shapes } from 'lucide-react';

/** Icon + accent colour for each seeded category slug (unknown slugs fall back to "Other"). */
const MAP = {
  'textbooks-notes': { icon: BookOpen, tone: 'bg-violet-50 text-violet-700' },
  electronics: { icon: Laptop, tone: 'bg-sky-50 text-sky-700' },
  stationery: { icon: PencilRuler, tone: 'bg-amber-50 text-amber-700' },
  'lab-equipment': { icon: FlaskConical, tone: 'bg-emerald-50 text-emerald-700' },
  'engineering-tools': { icon: DraftingCompass, tone: 'bg-indigo-50 text-indigo-700' },
  furniture: { icon: Armchair, tone: 'bg-orange-50 text-orange-700' },
  clothing: { icon: Shirt, tone: 'bg-pink-50 text-pink-700' },
  'sports-equipment': { icon: Dumbbell, tone: 'bg-lime-50 text-lime-700' },
  other: { icon: Shapes, tone: 'bg-gray-100 text-gray-700' },
};

export const categoryVisual = (slug) => MAP[slug] || MAP.other;
