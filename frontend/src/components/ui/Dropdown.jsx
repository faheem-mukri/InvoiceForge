'use client';

import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from './DropdownMenu';
import { cn } from '@/lib/utils';

// Backward-compatible wrapper built on Radix DropdownMenu.
export default function Dropdown({ trigger, children, align = 'right' }) {
  const alignProp = align === 'right' ? 'end' : align === 'left' ? 'start' : align;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {trigger}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={alignProp}>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

function Item({ children, onClick, variant = 'default', className }) {
  return (
    <DropdownMenuItem
      onSelect={onClick}
      className={cn(
        variant === 'danger' &&
          'text-destructive focus:bg-destructive/10 focus:text-destructive',
        className
      )}
    >
      {children}
    </DropdownMenuItem>
  );
}

function Divider() {
  return <DropdownMenuSeparator />;
}

function Label({ children }) {
  return <DropdownMenuLabel>{children}</DropdownMenuLabel>;
}

Dropdown.Item = Item;
Dropdown.Divider = Divider;
Dropdown.Label = Label;
