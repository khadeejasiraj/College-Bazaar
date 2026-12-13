import { useId } from 'react';
import { Link } from 'react-router-dom';

export function LogoMark({ className = 'h-9 w-9' }) {
  // Unique gradient id per instance: a shared id breaks when the first copy is hidden (display:none).
  const gid = `cb-g-${useId().replace(/:/g, '')}`;
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5B3CC4" /><stop offset="1" stopColor="#4338CA" /></linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gid})`} />
      <path d="M18 26h28l-2.5 20a4 4 0 0 1-4 3.5h-15a4 4 0 0 1-4-3.5z" fill="#fff" />
      <path d="M25 26v-3a7 7 0 0 1 14 0v3" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ to = '/', light = false, compact = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5 rounded-lg" aria-label="College Bazaar home">
      <LogoMark />
      {!compact && (
        <span className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
          College<span className={light ? 'text-brand-200' : 'text-brand-600'}>Bazaar</span>
        </span>
      )}
    </Link>
  );
}
