'use client';

import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const VARIANTS = {
  success: {
    icon: CheckCircle2,
    accent: 'text-emerald-600 dark:text-emerald-400',
    ring: 'border-emerald-200 dark:border-emerald-900/70',
  },
  error: {
    icon: AlertCircle,
    accent: 'text-red-600 dark:text-red-400',
    ring: 'border-red-200 dark:border-red-900/70',
  },
  info: {
    icon: Info,
    accent: 'text-primary',
    ring: 'border-border',
  },
};

// Presentational toast stack. State lives in ToastContext.
export default function ToastViewport({ toasts, onDismiss }) {
  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm">
      {toasts.map((t) => {
        const variant = VARIANTS[t.variant] || VARIANTS.info;
        const Icon = variant.icon;
        return (
          <div
            key={t.id}
            role="status"
            className={cn(
              'flex items-start gap-2.5 rounded-lg border bg-card px-3.5 py-3 shadow-md animate-[toastIn_0.2s_ease-out]',
              variant.ring
            )}
          >
            <Icon className={cn('h-4 w-4 shrink-0 mt-0.5', variant.accent)} />
            <p className="flex-1 text-sm text-foreground">{t.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Dismiss"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
