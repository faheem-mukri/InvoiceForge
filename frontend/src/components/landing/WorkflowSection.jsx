'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';

import { cn } from '@/lib/utils';

const WORKFLOW_STEPS = [
  {
    id: 'create',
    number: '01',
    title: 'Create',
    detail: 'Add clients, line items, taxes, and discounts in seconds.',
    caption: 'Draft assembled from saved client & catalog records',
    badge: 'DRAFT',
    nextLabel: 'Next: Prepare PDF & instructions',
    preview: {
      heading: 'INV-2026-019 · Kestrel Architecture',
      rows: [
        { label: 'Product Design Sprint (2 × $1,850)', value: '$3,700.00' },
        { label: 'Accessibility & QA Review', value: '$650.00' },
        { label: 'GST (18%) · Net 15', value: '$783.00' },
      ],
      totalLabel: 'Calculated Total',
      totalValue: '$5,133.00',
    },
  },
  {
    id: 'prepare',
    number: '02',
    title: 'Prepare',
    detail: 'Customize branding, preview the PDF, and set payment instructions.',
    caption: 'Template, brand accent, and payment details locked to this invoice',
    badge: 'READY',
    nextLabel: 'Next: Send & track payment',
    preview: {
      heading: 'Document Output & Payment Snapshot',
      rows: [
        { label: 'PDF Template', value: 'Classic · #2563EB' },
        { label: 'Embedded Payment', value: 'UPI QR + Bank Transfer' },
        { label: 'Due Date & Terms', value: 'Apr 15, 2026 · Net 15' },
      ],
      totalLabel: 'PDF Status',
      totalValue: 'Print & email ready',
    },
  },
  {
    id: 'send',
    number: '03',
    title: 'Send',
    detail: 'Download or email the invoice and track payment status.',
    caption: 'Client receives PDF email; status progresses from Sent to Paid',
    badge: 'SENT -> PAID',
    nextLabel: 'Restart walkthrough',
    preview: {
      heading: 'Delivery & Collection Timeline',
      rows: [
        { label: 'PDF emailed to client', value: 'accounts@kestrelarch.com' },
        { label: 'Due-date reminder rule', value: 'Enabled in Settings' },
        { label: 'Payment verification', value: 'Marked Paid automatically' },
      ],
      totalLabel: 'Invoice Lifecycle',
      totalValue: 'Collected',
    },
  },
];

const PAYMENT_CHANNELS = [
  {
    name: 'UPI QR',
    role: 'Built-in QR code',
    note: 'Encodes your UPI ID, invoice number, and exact amount directly onto the PDF.',
  },
  {
    name: 'Bank Transfer',
    role: 'Direct account snapshot',
    note: 'Prints beneficiary, account/IBAN, IFSC or SWIFT routing details cleanly on the invoice.',
  },
  {
    name: 'Stripe',
    role: 'Available when configured',
    note: 'Shown on invoices when Stripe keys are active; marks invoices Paid via webhook.',
  },
  {
    name: 'Razorpay',
    role: 'Owner API credentials',
    note: 'Uses your own Razorpay keys to create checkout links and verify settlements.',
  },
  {
    name: 'PayPal',
    role: 'Business link / handle',
    note: 'Embeds your PayPal Business account so international clients can pay directly.',
  },
  {
    name: 'Wise',
    role: 'Multi-currency link',
    note: 'Displays your Wise tag and transfer instructions with zero platform middleman.',
  },
];

export default function WorkflowSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedChannel, setSelectedChannel] = useState(0);

  const activeStep = WORKFLOW_STEPS[activeIndex];
  const channel = PAYMENT_CHANNELS[selectedChannel];

  const handleAdvance = () => {
    setActiveIndex((prev) => (prev + 1) % WORKFLOW_STEPS.length);
  };

  return (
    <div className="divide-y divide-border">
      {/* ── Interactive 3-Step Workflow ── */}
      <section
        id="workflow"
        aria-labelledby="workflow-heading"
        className="py-16 sm:py-24"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 sm:mb-12">
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Workflow
            </p>
            <h2
              id="workflow-heading"
              className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
            >
              From creation to payment.
            </h2>
          </div>

          <p className="text-xs font-mono text-muted-foreground tabular-nums">
            Step {activeStep.number} of 03
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Interactive Step Rail */}
          <div
            className="lg:col-span-5 flex flex-col justify-between divide-y divide-border border-y border-border"
            role="tablist"
            aria-label="Invoicing workflow steps"
          >
            {WORKFLOW_STEPS.map((step, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`workflow-panel-${step.id}`}
                  onClick={() => setActiveIndex(idx)}
                  className={cn(
                    'w-full text-left py-6 px-4 sm:px-5 transition-colors border-l-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-l-primary bg-primary/[0.04]'
                      : 'border-l-transparent hover:bg-muted/50'
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        'font-mono text-xs',
                        isSelected ? 'text-primary font-semibold' : 'text-muted-foreground'
                      )}
                    >
                      {step.number}
                    </span>
                    {idx < activeIndex && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground">
                        <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        Done
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-lg font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                    {step.detail}
                  </p>
                </button>
              );
            })}
          </div>

          {/* High-Contrast Slate / Card Stage Frame */}
          <div
            id={`workflow-panel-${activeStep.id}`}
            role="tabpanel"
            className="lg:col-span-7 rounded-xl bg-slate-900 text-slate-50 dark:bg-card dark:text-foreground p-6 sm:p-8 flex flex-col justify-between gap-8 border border-slate-800 dark:border-border shadow-sm"
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800 dark:border-border">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 dark:text-muted-foreground">
                    Stage {activeStep.number} · {activeStep.title}
                  </p>
                  <h4 className="text-base sm:text-lg font-medium mt-1">
                    {activeStep.preview.heading}
                  </h4>
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 rounded border border-slate-700 dark:border-border bg-slate-800/80 dark:bg-muted text-slate-100 dark:text-foreground">
                  {activeStep.badge}
                </span>
              </div>

              <dl className="divide-y divide-slate-800 dark:divide-border text-xs sm:text-sm">
                {activeStep.preview.rows.map((row) => (
                  <div key={row.label} className="py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-400 dark:text-muted-foreground">{row.label}</dt>
                    <dd className="font-mono font-medium text-right">{row.value}</dd>
                  </div>
                ))}
              </dl>

              <div className="pt-4 border-t border-slate-800 dark:border-border flex items-baseline justify-between gap-4">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400 dark:text-muted-foreground">
                  {activeStep.preview.totalLabel}
                </span>
                <span className="text-xl sm:text-2xl font-semibold tabular-nums font-mono">
                  {activeStep.preview.totalValue}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 dark:border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-400 dark:text-muted-foreground">
                {activeStep.caption}
              </p>
              <div className="flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={handleAdvance}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 dark:text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                >
                  {activeStep.nextLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <Link
                  href="/guest"
                  className="inline-flex items-center gap-1 text-xs font-mono text-slate-300 dark:text-muted-foreground hover:text-white dark:hover:text-foreground"
                >
                  Open builder
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Interactive Payment Channels Strip ── */}
      <section aria-label="Supported payment methods" className="py-12 sm:py-14 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Payment Support
            </p>
            <p className="text-sm text-muted-foreground">
              Select a channel to inspect how it works on your invoices:
            </p>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Supported payment channels"
          >
            {PAYMENT_CHANNELS.map((item, idx) => {
              const active = idx === selectedChannel;
              return (
                <button
                  key={item.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedChannel(idx)}
                  className={cn(
                    'px-3 py-1.5 rounded-md font-mono text-xs transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground hover:border-ring/50'
                  )}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex flex-col sm:flex-row sm:items-baseline gap-1.5 sm:gap-4">
            <span className="font-mono text-xs font-medium text-foreground">
              {channel.role}
            </span>
            <span className="text-muted-foreground">{channel.note}</span>
          </div>
          <a
            href="#feature-payments-heading"
            className="shrink-0 font-mono text-xs text-primary hover:underline underline-offset-4"
          >
            See invoice preview ↑
          </a>
        </div>
      </section>
    </div>
  );
}
