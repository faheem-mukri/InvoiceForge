import { cn } from '@/lib/utils';

const ICON_STYLES = {
  default: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
  success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
  warning: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  danger: 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400',
};

export default function StatCard({
  title,
  value,
  icon,
  trend,
  variant = 'default',
  className,
}) {
  return (
    <div className={cn('rounded-lg border border-border bg-card p-4 sm:p-5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
        {icon && (
          <span
            className={cn(
              'w-8 h-8 flex items-center justify-center rounded-md shrink-0',
              ICON_STYLES[variant] || ICON_STYLES.default
            )}
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-2.5">
        <p className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
        {trend && (
          <p className="mt-1 text-xs text-muted-foreground">{trend}</p>
        )}
      </div>
    </div>
  );
}
