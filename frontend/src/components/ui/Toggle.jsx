'use client';

import * as React from 'react';
import Switch from './Switch';
import { cn } from '@/lib/utils';

// Accessible on/off toggle built on Radix Switch.
export default function Toggle({ checked, onChange, label, description, disabled = false }) {
  const id = React.useId();

  return (
    <div className={cn('flex items-center justify-between gap-4', disabled && 'opacity-60')}>
      {(label || description) && (
        <label htmlFor={id} className={cn('flex-1', !disabled && 'cursor-pointer')}>
          {label && <span className="block text-sm font-medium text-foreground">{label}</span>}
          {description && <span className="block text-xs text-muted-foreground">{description}</span>}
        </label>
      )}
      <Switch
        id={id}
        checked={!!checked}
        onCheckedChange={(next) => !disabled && onChange?.(next)}
        disabled={disabled}
      />
    </div>
  );
}
