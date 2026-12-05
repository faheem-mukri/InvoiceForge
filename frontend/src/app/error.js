'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import Button from '@/components/ui/Button';

export default function ErrorPage({ error, reset }) {
  useEffect(() => {
    if (error) {
      console.error('Route error boundary caught:', error.message || 'Unknown error');
    }
  }, [error]);

  return (
    <main className="min-h-[70vh] bg-background text-foreground flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-md w-full rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="w-11 h-11 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-4">
          <AlertTriangle size={20} />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          We hit an unexpected issue loading this view. Your saved data is safe.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Button type="button" size="sm" onClick={() => reset()}>
            <RotateCcw size={14} /> Try Again
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/">Go Home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
