import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';

/** Catches rendering errors so a single broken component never blanks the whole app. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('UI error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600"><AlertTriangle className="h-7 w-7" /></div>
        <h1 className="mt-4 text-xl font-bold text-ink">Something went wrong</h1>
        <p className="mt-2 max-w-sm text-sm text-muted">An unexpected error occurred while showing this page. Please reload and try again.</p>
        <div className="mt-6 flex gap-2">
          <button onClick={() => window.location.reload()} className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">Reload page</button>
          <a href="/" className="inline-flex h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-gray-50">Go home</a>
        </div>
      </div>
    );
  }
}
