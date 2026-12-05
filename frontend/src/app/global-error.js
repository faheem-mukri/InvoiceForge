'use client';

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center px-4 font-sans antialiased">
        <main className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Application error
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            {error?.digest
              ? `An unexpected error occurred (ref: ${error.digest}). Please try reloading.`
              : 'An unexpected error occurred. Please reload and try again.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="px-4 py-2 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
            >
              Reload
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
