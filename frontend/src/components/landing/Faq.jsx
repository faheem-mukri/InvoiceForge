'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FAQ_ITEMS } from '@/components/landing/faqData';

export default function Faq() {
  const [open, setOpen] = useState(0);

  return (
    <div className="divide-y divide-border border-y border-border">
      {FAQ_ITEMS.map((item, i) => {
        const isOpen = open === i;
        const buttonId = `faq-trigger-${i}`;
        const panelId = `faq-panel-${i}`;

        return (
          <div
            key={item.q}
            className={cn(
              'transition-colors border-l-2 motion-reduce:transition-none',
              isOpen
                ? 'border-l-primary bg-primary/[0.03]'
                : 'border-l-transparent'
            )}
          >
            <button
              id={buttonId}
              type="button"
              onClick={() => setOpen(isOpen ? -1 : i)}
              className="w-full flex items-center justify-between gap-4 px-4 sm:px-5 py-4 sm:py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={isOpen}
              aria-controls={panelId}
            >
              <span className="text-sm sm:text-[15px] font-medium text-foreground">
                {item.q}
              </span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={cn(
                  'shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                  isOpen && 'rotate-180 text-primary'
                )}
              />
            </button>

            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              className={cn(
                'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
                isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              )}
            >
              <div className="overflow-hidden">
                <p className="px-4 sm:px-5 pb-5 text-sm text-muted-foreground leading-relaxed">
                  {item.a}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
