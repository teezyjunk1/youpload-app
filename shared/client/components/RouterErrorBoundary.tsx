import { useRouteError } from 'react-router-dom';

export function RouterErrorBoundary() {
  const error = useRouteError() as Error;

  const isDynamicModuleError = 
    error?.message?.includes('Failed to fetch dynamically imported module') ||
    error?.message?.includes('error loading dynamically imported module') ||
    error?.message?.includes('Importing a module script failed');

  if (isDynamicModuleError) {
    // If a chunk is missing because of a new deploy, reload the page to get the new index.html
    // Guard against an infinite reload loop (e.g. when offline): at most once per 15s.
    const KEY = 'yp_chunk_reload_at';
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(KEY) || 0);
    } catch {
      /* ignore */
    }
    if (Date.now() - last > 15_000) {
      try {
        sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      window.location.reload();
      return null;
    }
  }

  return (
    <div className="min-h-screen bg-ink flex items-center justify-center p-8 font-sans">
      <div className="max-w-md w-full text-center space-y-4 bg-surface border border-line rounded-card p-8">
        <div className="w-16 h-16 mx-auto rounded-control bg-danger border border-line flex items-center justify-center">
          <svg
            className="w-8 h-8 text-white"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
          </svg>
        </div>
        <h2 className="text-xl font-medium text-white tracking-tight">
          Application Error
        </h2>
        <p className="text-sm text-muted break-words">
          {error?.message || 'An unknown routing error occurred.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-6 py-2.5 mt-4 bg-danger border border-line text-white rounded-control text-sm font-medium transition-all cursor-pointer hover:border-white"
        >
          Reload Page
        </button>
      </div>
    </div>
  );
}
