'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, Sparkles, X, ArrowRight } from 'lucide-react';
import Button from '@/components/ui/Button';
import { START_TOUR_EVENT } from './WelcomeTour';

const DISMISS_KEY = 'invoiceforge:checklist-dismissed:v1';

/**
 * Compact Dashboard onboarding progress strip shown when workspace setup is
 * incomplete. Uses backend `setup` flags (`getDashboard`) and lets the user
 * jump straight to missing steps or re-open the guided Setup Wizard.
 */
export default function SetupChecklist({ setup, userId }) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !userId) return;
    setDismissed(Boolean(localStorage.getItem(`${DISMISS_KEY}:${userId}`)));
  }, [userId]);

  if (!setup || dismissed) return null;

  const tasks = [
    {
      id: 'region',
      done: Boolean(setup.defaultCurrency),
      label: `Region & currency (${setup.defaultCurrency || 'USD'})`,
      actionLabel: 'Change',
      href: '/settings?tab=defaults',
    },
    {
      id: 'business',
      done: Boolean(setup.hasBusinessName),
      label: 'Add business name & details',
      actionLabel: 'Set up',
      href: '/settings?tab=business',
    },
    {
      id: 'payments',
      done: Boolean(setup.hasPaymentMethod),
      label: 'Enable a payment method',
      actionLabel: 'Configure',
      href: '/settings?tab=payments',
    },
    {
      id: 'invoice',
      done: Boolean(setup.hasInvoices),
      label: 'Create your first invoice',
      actionLabel: 'Create',
      href: '/invoices/new',
    },
  ];

  const completed = tasks.filter((t) => t.done).length;
  if (completed === tasks.length) return null;

  function handleDismiss() {
    if (typeof window !== 'undefined' && userId) {
      localStorage.setItem(`${DISMISS_KEY}:${userId}`, '1');
    }
    setDismissed(true);
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles size={17} />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Finish setting up your workspace ({completed} of {tasks.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Complete these steps so new invoices pre-fill with your local currency, branding, and payment links.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => window.dispatchEvent(new Event(START_TOUR_EVENT))}
          >
            Launch Setup Wizard
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss setup checklist"
            className="w-7 h-7 rounded-md flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {tasks.map((task) => (
          <Link
            key={task.id}
            href={task.href}
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
              task.done
                ? 'border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 text-foreground'
                : 'border-border bg-muted/20 hover:border-primary/40 hover:bg-muted/40 text-foreground'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {task.done ? (
                <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Circle size={14} className="text-muted-foreground shrink-0" />
              )}
              <span className="truncate font-medium">{task.label}</span>
            </span>
            {!task.done && <ArrowRight size={13} className="text-muted-foreground shrink-0" />}
          </Link>
        ))}
      </div>
    </div>
  );
}
