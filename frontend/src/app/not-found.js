import Link from 'next/link';
import { FileText, ArrowLeft } from 'lucide-react';
import Button from '@/components/ui/Button';

export const metadata = {
  title: 'Page Not Found — InvoiceForge',
  description: 'The requested page could not be found.',
  robots: { index: false, follow: false },
};

export default function NotFoundPage() {
  return (
    <main className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-md w-full rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="w-11 h-11 rounded-lg bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
          <FileText size={20} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">404</p>
        <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          The page or invoice link you followed does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Button asChild size="sm">
            <Link href="/">
              <ArrowLeft size={14} /> Back to Home
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">Open Dashboard</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
