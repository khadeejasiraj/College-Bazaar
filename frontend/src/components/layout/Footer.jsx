import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import Logo from '../common/Logo';

const CONTACT = import.meta.env.VITE_CONTACT_EMAIL;

export default function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Logo />
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
            College Bazaar is a student-run marketplace project that helps verified students buy, sell, exchange and donate
            products within their own campus community. It is an independent project and is not an official service of any college.
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">Explore</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li><Link to="/#about" className="hover:text-brand-700">About College Bazaar</Link></li>
            <li><Link to="/#how-it-works" className="hover:text-brand-700">How It Works</Link></li>
            <li><Link to="/register" className="hover:text-brand-700">Create an account</Link></li>
            <li><Link to="/admin/login" className="hover:text-brand-700">Admin login</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">Help &amp; legal</h3>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            {CONTACT && (
              <li>
                <a href={`mailto:${CONTACT}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                  <Mail className="h-4 w-4" /> {CONTACT}
                </a>
              </li>
            )}
            <li><Link to="/privacy" className="hover:text-brand-700">Privacy Policy</Link></li>
            <li><Link to="/terms" className="hover:text-brand-700">Terms and Conditions</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-muted sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} College Bazaar. Your Campus. Your Marketplace.</p>
          <p>Made by students, for students.</p>
        </div>
      </div>
    </footer>
  );
}
