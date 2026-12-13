import { assetUrl } from '../../services/api';
import { initials } from '../../utils/format';

const SIZES = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-12 w-12 text-sm', lg: 'h-20 w-20 text-xl', xl: 'h-28 w-28 text-3xl' };

export default function Avatar({ src, name, size = 'sm', className = '' }) {
  const s = SIZES[size];
  if (src) return <img src={assetUrl(src)} alt={name ? `${name}'s profile picture` : ''} className={`${s} shrink-0 rounded-full object-cover ring-2 ring-white ${className}`} />;
  return (
    <div className={`${s} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-secondary font-semibold text-white ring-2 ring-white ${className}`} aria-hidden>
      {initials(name)}
    </div>
  );
}
