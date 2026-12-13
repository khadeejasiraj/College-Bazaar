import { Compass } from 'lucide-react';
import Button from '../components/common/Button';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NotFoundPage() {
  useDocumentTitle('Page not found');
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><Compass className="h-8 w-8" /></div>
      <h1 className="mt-5 text-2xl font-bold text-ink">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">The page you're looking for doesn't exist or may have been moved.</p>
      <Button to="/" className="mt-6">Go to home</Button>
    </div>
  );
}
