import * as React from 'react';
import { cn } from '@/lib/utils';
import Label from './Label';

const Input = React.forwardRef(function Input(
  { label, hint, error, className, id, onWheel, ...props },
  ref
) {
  const generatedId = React.useId();
  const inputId = id || (label ? generatedId : undefined);

  function handleWheel(e) {
    // Prevent scroll-wheel from silently mutating focused numeric/money fields
    if (props.type === 'number') {
      e.currentTarget.blur();
    }
    onWheel?.(e);
  }

  const inputEl = (
    <input
      ref={ref}
      id={inputId}
      aria-invalid={error ? 'true' : undefined}
      onWheel={handleWheel}
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
        error && 'border-destructive focus-visible:ring-destructive',
        className
      )}
      {...props}
    />
  );

  if (!label && !hint && !error) return inputEl;

  return (
    <div className="space-y-1.5">
      {label && <Label htmlFor={inputId}>{label}</Label>}
      {inputEl}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
});

export default Input;
