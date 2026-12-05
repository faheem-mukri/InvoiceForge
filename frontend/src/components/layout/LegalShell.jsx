import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export function LegalSection({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-2.5 pt-6 border-t border-border/70 first:border-t-0 first:pt-0">
      <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export function LegalList({ items }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-muted-foreground">
      {items.map((item, idx) => (
        <li key={idx}>{item}</li>
      ))}
    </ul>
  );
}

export default function LegalShell({
  title,
  subtitle,
  updated,
  activePage,
  sections = [],
  children,
}) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to document
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="text-base font-bold tracking-tight text-foreground">
            InvoiceForge
          </Link>

          <nav aria-label="Legal documents" className="flex items-center gap-1 sm:gap-2 text-xs sm:text-sm">
            <Link
              href="/privacy"
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                activePage === 'privacy'
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              }`}
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                activePage === 'terms'
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              }`}
            >
              Terms of Service
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft size={13} /> Back to InvoiceForge
          </Link>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && (
            <p className="mt-2 text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>Effective date: {updated}</span>
            <span>•</span>
            <span>Last updated: {updated}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {sections.length > 0 && (
            <aside className="lg:col-span-4 lg:sticky lg:top-20 rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                Contents
              </p>
              <ol className="space-y-1.5 text-xs">
                {sections.map((s, idx) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="block py-1 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {idx + 1}. {s.label}
                    </a>
                  </li>
                ))}
              </ol>
            </aside>
          )}

          <article className="lg:col-span-8 rounded-xl border border-border bg-card p-6 sm:p-8 space-y-6">
            {children}
          </article>
        </div>
      </main>
    </div>
  );
}
