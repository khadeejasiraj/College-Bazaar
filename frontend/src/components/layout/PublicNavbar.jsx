import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, LayoutDashboard } from 'lucide-react';
import Logo from '../common/Logo';
import Button from '../common/Button';
import { homePathFor, useAuth } from '../../context/AuthContext';

const LINKS = [
  { to: '/', label: 'Home' },
  { to: '/#about', label: 'About' },
  { to: '/#how-it-works', label: 'How It Works' },
];

export default function PublicNavbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user } = useAuth();
  const location = useLocation();

  useEffect(() => setOpen(false), [location]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const linkCls = 'rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-ink hover:bg-brand-50/60';

  return (
    <header className={`sticky top-0 z-40 border-b transition-colors ${scrolled || open ? 'border-line bg-white/90 backdrop-blur-md' : 'border-transparent bg-canvas/70 backdrop-blur'}`}>
      <nav className="container-page flex h-16 items-center justify-between gap-4" aria-label="Main">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <NavLink key={l.label} to={l.to} end className={linkCls}>{l.label}</NavLink>
          ))}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <Button to={homePathFor(user)} leftIcon={LayoutDashboard}>Go to Dashboard</Button>
          ) : (
            <>
              <Button to="/login" variant="ghost">Login</Button>
              <Button to="/register">Register</Button>
            </>
          )}
        </div>
        <button className="rounded-lg p-2 text-ink hover:bg-gray-100 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? 'Close menu' : 'Open menu'}>
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </nav>
      {open && (
        <div className="animate-fade-in border-t border-line bg-white md:hidden">
          <div className="container-page flex flex-col gap-1 py-3">
            {LINKS.map((l) => (
              <Link key={l.label} to={l.to} className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-gray-50">{l.label}</Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-3">
              {user ? (
                <Button to={homePathFor(user)} className="col-span-2">Go to Dashboard</Button>
              ) : (
                <>
                  <Button to="/login" variant="outline">Login</Button>
                  <Button to="/register">Register</Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
