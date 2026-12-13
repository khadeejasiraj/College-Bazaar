import { Link } from 'react-router-dom';
import { ShieldCheck, Recycle, Users } from 'lucide-react';
import Logo from '../common/Logo';

/** Split-screen layout for login / register / password pages. */
export default function AuthLayout({ title, subtitle, children, wide = false, admin = false }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-secondary p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-indigo-400/20 blur-3xl" />
        <Logo light />
        <div className="relative">
          <h2 className="whitespace-pre-line text-4xl font-bold leading-tight">{admin ? 'Keep your campus marketplace safe.' : 'Your Campus.\nYour Marketplace.'}</h2>
          <p className="mt-4 max-w-md text-brand-100">
            {admin
              ? 'Review student registrations and keep listings trustworthy for everyone.'
              : 'A trusted space where verified students buy, sell, exchange and donate — right inside the college.'}
          </p>
          <ul className="mt-8 space-y-3 text-sm text-brand-50">
            <li className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-brand-200" /> Only verified college students</li>
            <li className="flex items-center gap-3"><Users className="h-5 w-5 text-brand-200" /> Trade with people on your campus</li>
            <li className="flex items-center gap-3"><Recycle className="h-5 w-5 text-brand-200" /> Reuse more, waste less</li>
          </ul>
        </div>
        <p className="relative text-xs text-brand-200">© {new Date().getFullYear()} College Bazaar</p>
      </aside>
      <main className="flex flex-col bg-canvas">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8 lg:hidden">
          <Logo />
        </div>
        <div className="flex flex-1 items-start justify-center px-4 pb-10 pt-4 sm:items-center sm:px-8 sm:py-10">
          <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
            <div className="mb-7">
              <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
            </div>
            {children}
            <p className="mt-8 text-center text-xs text-muted">
              <Link to="/" className="hover:text-brand-700">← Back to home</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
