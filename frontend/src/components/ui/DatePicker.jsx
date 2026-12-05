'use client';

import * as React from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from './Popover';
import Calendar from './Calendar';
import Label from './Label';
import { cn } from '@/lib/utils';

// Controlled date picker using `YYYY-MM-DD` strings so it fits cleanly with form payloads.
export default function DatePicker({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  error,
  disabled = false,
  className,
}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();

  const selectedDate = React.useMemo(() => {
    if (!value) return undefined;
    const d = parseISO(String(value).slice(0, 10));
    return isValid(d) ? d : undefined;
  }, [value]);

  function handleSelect(day) {
    onChange?.(day ? format(day, 'yyyy-MM-dd') : '');
    setOpen(false);
  }

  return (
    <div className="space-y-1.5">
      {label && <Label htmlFor={id}>{label}</Label>}

      <Popover open={open} onOpenChange={setOpen}>
        <div className="relative">
          <PopoverTrigger asChild>
            <button
              id={id}
              type="button"
              disabled={disabled}
              className={cn(
                'flex h-9 w-full items-center justify-between rounded-md border border-input bg-card px-3 py-1.5 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60',
                !selectedDate && 'text-muted-foreground',
                error && 'border-destructive focus-visible:ring-destructive',
                className
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                {selectedDate ? format(selectedDate, 'MMM d, yyyy') : placeholder}
              </span>
            </button>
          </PopoverTrigger>
          {selectedDate && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange?.('');
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="Clear date"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <PopoverContent align="start" className="p-1">
          <Calendar mode="single" selected={selectedDate} onSelect={handleSelect} initialFocus />
        </PopoverContent>
      </Popover>

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
