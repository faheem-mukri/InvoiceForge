'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './Dialog';
import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
  '2xl': 'max-w-3xl',
  '3xl': 'max-w-4xl',
};

// Accessible modal built on Radix Dialog with focus trap, Escape & overlay dismiss.
export default function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}) {
  return (
    <Dialog open={!!open} onOpenChange={(next) => !next && onClose?.()}>
      <DialogContent
        className={cn(
          'max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden',
          SIZES[size] || SIZES.md
        )}
      >
        {title && (
          <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/60 shrink-0">
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
        )}

        <div className="px-6 py-4 text-sm text-muted-foreground flex-1 overflow-y-auto">
          {children}
        </div>

        {footer && (
          <DialogFooter className="px-6 py-3.5 bg-muted/20 shrink-0">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
