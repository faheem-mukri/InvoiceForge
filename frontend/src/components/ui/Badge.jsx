import { cn } from '@/lib/utils';

// Status badge. Accepts backend invoice statuses (DRAFT, SENT, PAID, OVERDUE, CANCELLED)
// plus generic semantic tones via `variant` when `status` is not used.
const STATUS_STYLES = {
  DRAFT: 'bg-muted text-muted-foreground ring-border',
  SENT: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 ring-blue-200 dark:ring-blue-900',
  PAID: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-900',
  OVERDUE: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300 ring-red-200 dark:ring-red-900',
  CANCELLED: 'bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-400 ring-slate-200 dark:ring-slate-700',
};

const LABELS = {
  DRAFT: 'Draft',
  SENT: 'Sent',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
};

const VARIANT_STYLES = {
  default: 'bg-primary/10 text-primary ring-primary/20',
  secondary: 'bg-secondary text-secondary-foreground ring-border',
  success: STATUS_STYLES.PAID,
  warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 ring-amber-200 dark:ring-amber-900',
  destructive: STATUS_STYLES.OVERDUE,
  outline: 'bg-transparent text-foreground ring-border',
};

export default function Badge({ status, variant, children, className }) {
  if (children !== undefined) {
    const style = VARIANT_STYLES[variant || 'secondary'] || VARIANT_STYLES.secondary;
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
          style,
          className
        )}
      >
        {children}
      </span>
    );
  }

  const key = String(status || '').toUpperCase();
  const style = STATUS_STYLES[key] || STATUS_STYLES.DRAFT;
  const label = LABELS[key] || key || 'Unknown';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        style,
        className
      )}
    >
      {label}
    </span>
  );
}
