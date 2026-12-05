'use client';

import * as React from 'react';
import { Eye, EyeOff, ArrowBigUpDash } from 'lucide-react';
import { cn } from '@/lib/utils';
import Label from './Label';

const PasswordInput = React.forwardRef(function PasswordInput(
  {
    label,
    labelRight,
    hint,
    error,
    showCapsLock = true,
    className,
    id,
    onKeyDown,
    onKeyUp,
    onBlur,
    ...props
  },
  ref
) {
  const [show, setShow] = React.useState(false);
  const [capsLockOn, setCapsLockOn] = React.useState(false);
  const generatedId = React.useId();
  const inputId = id || (label ? generatedId : undefined);

  function updateCapsState(e) {
    if (showCapsLock && typeof e.getModifierState === 'function') {
      setCapsLockOn(Boolean(e.getModifierState('CapsLock')));
    }
  }

  return (
    <div className="space-y-1.5">
      {(label || labelRight) && (
        <div className="flex items-center justify-between gap-2">
          {label ? <Label htmlFor={inputId}>{label}</Label> : <span />}
          {labelRight}
        </div>
      )}

      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={show ? 'text' : 'password'}
          aria-invalid={error ? 'true' : undefined}
          onKeyDown={(e) => {
            updateCapsState(e);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            updateCapsState(e);
            onKeyUp?.(e);
          }}
          onBlur={(e) => {
            setCapsLockOn(false);
            onBlur?.(e);
          }}
          className={cn(
            'flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 pr-10 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60',
            error && 'border-destructive focus-visible:ring-destructive',
            className
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>

      {capsLockOn && (
        <p className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400" role="status">
          <ArrowBigUpDash size={13} /> Caps Lock is on
        </p>
      )}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
});

export default PasswordInput;
