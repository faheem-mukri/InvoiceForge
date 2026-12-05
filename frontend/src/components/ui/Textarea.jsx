import * as React from 'react';
import { cn } from '@/lib/utils';
import Label from './Label';

const Textarea = React.forwardRef(function Textarea(
  { label, hint, error, rows = 3, className, id, ...props },
  ref
) {
  const generatedId = React.useId();
  const areaId = id || (label ? generatedId : undefined);

  const areaEl = (
    <textarea
      ref={ref}
      id={areaId}
      rows={rows}
      aria-invalid={error ? 'true' : undefined}
      className={cn(
        'flex min-h-[76px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-sm transition-colors resize-y placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
        error && 'border-destructive focus-visible:ring-destructive',
        className
      )}
      {...props}
    />
  );

  if (!label && !hint && !error) return areaEl;

  return (
    <div className="space-y-1.5">
      {label && <Label htmlFor={areaId}>{label}</Label>}
      {areaEl}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
});

export default Textarea;
