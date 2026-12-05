'use client';

import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import Label from './Label';

// Radix Select forbids empty-string item values; map '' to an internal sentinel
// so filters and "None" options keep working seamlessly.
const EMPTY_SENTINEL = '__INVOICEFORGE_EMPTY__';

function toRadixValue(val) {
  return val === '' ? EMPTY_SENTINEL : val;
}

function fromRadixValue(val) {
  return val === EMPTY_SENTINEL ? '' : val;
}

/**
 * Normalizes both `options={[{ value, label }]}` props and `<option>` JSX
 * children into a flat item list so all existing callers render cleanly inside
 * Radix UI's custom themed dropdown popover.
 */
function normalizeOptions(options, children) {
  if (Array.isArray(options)) {
    return options.map((opt) => ({
      value: String(opt?.value ?? ''),
      label: opt?.label ?? String(opt?.value ?? ''),
      disabled: Boolean(opt?.disabled),
    }));
  }

  return React.Children.toArray(children)
    .filter((child) => React.isValidElement(child) && child.type === 'option')
    .map((child) => ({
      value: String(child.props.value ?? ''),
      label: child.props.children ?? String(child.props.value ?? ''),
      disabled: Boolean(child.props.disabled),
    }));
}

const Select = React.forwardRef(function Select(
  {
    label,
    hint,
    error,
    options,
    value,
    defaultValue,
    onChange,
    onValueChange,
    placeholder = 'Select an option…',
    disabled = false,
    className,
    id,
    name,
    children,
  },
  ref
) {
  const generatedId = React.useId();
  const selectId = id || (label ? generatedId : undefined);
  const normalized = React.useMemo(
    () => normalizeOptions(options, children),
    [options, children]
  );

  function handleChange(nextRaw) {
    const realValue = fromRadixValue(nextRaw);
    if (onValueChange) {
      onValueChange(realValue);
    }
    if (onChange) {
      onChange({ target: { value: realValue, name: name || '' } });
    }
  }

  const rootProps = {
    disabled,
    onValueChange: handleChange,
  };
  if (value !== undefined) {
    rootProps.value = value === null ? undefined : toRadixValue(String(value));
  }
  if (defaultValue !== undefined) {
    rootProps.defaultValue =
      defaultValue === null ? undefined : toRadixValue(String(defaultValue));
  }

  const control = (
    <div className="relative">
      <SelectPrimitive.Root {...rootProps}>
        <SelectPrimitive.Trigger
          ref={ref}
          id={selectId}
          aria-invalid={error ? 'true' : undefined}
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-sm transition-colors hover:border-foreground/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:opacity-60 [&>span]:truncate [&>span]:text-left data-[placeholder]:text-muted-foreground',
            error && 'border-destructive focus-visible:ring-destructive',
            className
          )}
        >
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon asChild>
            <ChevronDown size={15} className="shrink-0 text-muted-foreground opacity-80" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className={cn(
              'relative z-[200] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)] max-h-64 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg',
              'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95'
            )}
          >
            <SelectPrimitive.ScrollUpButton className="flex cursor-default items-center justify-center py-1 text-muted-foreground">
              <ChevronUp size={14} />
            </SelectPrimitive.ScrollUpButton>

            <SelectPrimitive.Viewport className="p-1">
              {normalized.map((item) => (
                <SelectPrimitive.Item
                  key={item.value === '' ? EMPTY_SENTINEL : item.value}
                  value={toRadixValue(item.value)}
                  disabled={item.disabled}
                  className="relative flex w-full cursor-pointer select-none items-center rounded-md py-1.5 pl-8 pr-3 text-sm text-popover-foreground outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[state=checked]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
                    <SelectPrimitive.ItemIndicator>
                      <Check size={14} className="text-primary" />
                    </SelectPrimitive.ItemIndicator>
                  </span>
                  <SelectPrimitive.ItemText>{item.label}</SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>

            <SelectPrimitive.ScrollDownButton className="flex cursor-default items-center justify-center py-1 text-muted-foreground">
              <ChevronDown size={14} />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );

  if (!label && !hint && !error) return control;

  return (
    <div className="space-y-1.5">
      {label && <Label htmlFor={selectId}>{label}</Label>}
      {control}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
});

export default Select;
