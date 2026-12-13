import { ImageOff } from 'lucide-react';
import { assetUrl } from '../../services/api';

export default function ProductThumb({ src, size = 'h-16 w-16', className = '' }) {
  return src ? (
    <img src={assetUrl(src)} alt="" loading="lazy" className={`${size} shrink-0 rounded-xl bg-gray-100 object-cover ${className}`} />
  ) : (
    <div className={`${size} flex shrink-0 items-center justify-center rounded-xl bg-gray-100 text-muted ${className}`}><ImageOff className="h-5 w-5" /></div>
  );
}
