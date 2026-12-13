import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button';

export default function Pagination({ meta, onPage }) {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <nav className="mt-8 flex items-center justify-between gap-3" aria-label="Pagination">
      <Button variant="outline" size="sm" leftIcon={ChevronLeft} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Previous</Button>
      <span className="text-sm text-muted">Page <b className="text-ink">{meta.page}</b> of {meta.totalPages}</span>
      <Button variant="outline" size="sm" rightIcon={ChevronRight} disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Next</Button>
    </nav>
  );
}
