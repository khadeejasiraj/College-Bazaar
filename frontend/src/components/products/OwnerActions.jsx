import { Pencil, CheckCircle2, Archive, RotateCcw, Trash2 } from 'lucide-react';
import Button from '../common/Button';
import { CLOSED_STATUSES } from '../../utils/format';

/** Owner controls; `request(product, action)` opens the confirmation dialog from useProductActions. */
export default function OwnerActions({ product, request, compact = false }) {
  const size = compact ? 'sm' : 'md';
  const sold = CLOSED_STATUSES.includes(product.status);
  return (
    <div className="flex flex-wrap gap-2">
      {!sold && <Button size={size} variant="outline" leftIcon={Pencil} to={`/products/${product.id}/edit`}>Edit</Button>}
      {product.status === 'ACTIVE' && (
        <>
          <Button size={size} variant="success" leftIcon={CheckCircle2} onClick={() => request(product, 'SOLD')}>{compact ? 'Sold' : 'Mark as Sold'}</Button>
          <Button size={size} variant="outline" leftIcon={Archive} onClick={() => request(product, 'ARCHIVED')}>Archive</Button>
        </>
      )}
      {product.status === 'ARCHIVED' && <Button size={size} variant="secondary" leftIcon={RotateCcw} onClick={() => request(product, 'ACTIVE')}>Reactivate</Button>}
      {product.status === 'SOLD' && <Button size={size} variant="outline" leftIcon={RotateCcw} onClick={() => request(product, 'ACTIVE')}>Mark available</Button>}
      {!sold && <Button size={size} variant="danger-outline" leftIcon={Trash2} onClick={() => request(product, 'DELETE')} aria-label="Delete listing">{compact ? '' : 'Delete'}</Button>}
    </div>
  );
}
