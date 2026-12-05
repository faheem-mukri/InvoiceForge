'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Minus, Plus, QrCode } from 'lucide-react';

import InvoicePreview from '@/components/invoice/InvoicePreview';
import Badge from '@/components/ui/Badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { computeTotals } from '@/lib/pricing';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

const EDITOR_CLIENTS = [
  {
    id: 'kestrel',
    name: 'Kestrel Architecture',
    email: 'accounts@kestrelarch.com',
    address: '410 Mercer St, Suite 4B, Seattle, WA',
    taxId: 'EIN 91-4820192',
  },
  {
    id: 'bramble',
    name: 'Bramble & Co.',
    email: 'billing@bramble.co.uk',
    address: '18 Clerkenwell Rd, London EC1M 5PS',
    taxId: 'GB 829 4410 22',
  },
];

const INITIAL_LINE_ITEMS = [
  { description: 'Product Design Sprint', unit: 'wk', quantity: 2, unitPriceCents: 185000 },
  { description: 'Design System Components', unit: 'hrs', quantity: 14, unitPriceCents: 14000 },
  { description: 'Accessibility & QA Review', unit: 'fixed', quantity: 1, unitPriceCents: 65000 },
];

const DUE_TERMS = [
  { label: 'Net 7', days: 7, dueDate: '2026-04-07' },
  { label: 'Net 15', days: 15, dueDate: '2026-04-15' },
  { label: 'Net 30', days: 30, dueDate: '2026-04-30' },
];

const TAX_PRESETS = [
  { label: 'No tax', type: 'NONE', rate: 0 },
  { label: 'GST 18%', type: 'GST', rate: 18 },
  { label: 'VAT 20%', type: 'VAT', rate: 20 },
];

const PDF_TEMPLATES = ['CLASSIC', 'MODERN', 'MINIMAL'];

const ACCENT_COLORS = [
  { label: 'Slate', hex: '#0F172A' },
  { label: 'Blue', hex: '#2563EB' },
  { label: 'Emerald', hex: '#059669' },
];

const CLIENT_ROWS = [
  {
    name: 'Kestrel Architecture',
    email: 'accounts@kestrelarch.com',
    currency: 'USD',
    invoices: 12,
    billed: 3420000,
    lastIssued: 'Mar 28, 2026',
  },
  {
    name: 'Linear Labs Studio',
    email: 'finance@linearlabs.dev',
    currency: 'USD',
    invoices: 8,
    billed: 2640000,
    lastIssued: 'Mar 24, 2026',
  },
  {
    name: 'Bramble & Co.',
    email: 'billing@bramble.co.uk',
    currency: 'EUR',
    invoices: 6,
    billed: 1485000,
    lastIssued: 'Mar 19, 2026',
  },
  {
    name: 'Marigold Press',
    email: 'ap@marigoldpress.in',
    currency: 'INR',
    invoices: 9,
    billed: 49200000,
    lastIssued: 'Mar 11, 2026',
  },
];

const PRODUCT_ROWS = [
  {
    name: 'Product Design Sprint',
    unit: 'week',
    sku: 'SVC-DSN-01',
    taxable: 'Standard tax',
    rate: 185000,
    currency: 'USD',
  },
  {
    name: 'Frontend Architecture Retainer',
    unit: 'month',
    sku: 'RET-FE-02',
    taxable: 'Standard tax',
    rate: 420000,
    currency: 'USD',
  },
  {
    name: 'Design System Audit & Tokens',
    unit: 'hour',
    sku: 'SVC-AUD-03',
    taxable: 'Zero-rated',
    rate: 14000,
    currency: 'USD',
  },
  {
    name: 'PDF & Billing Workflow Setup',
    unit: 'project',
    sku: 'SVC-OPS-04',
    taxable: 'Standard tax',
    rate: 95000,
    currency: 'USD',
  },
];

const PAYMENT_OPTIONS = [
  {
    id: 'upi',
    name: 'UPI QR Code',
    availability: 'Built-in QR generation',
    summary: 'Embeds a scannable QR code on the invoice PDF with your UPI ID, invoice reference, and exact amount.',
    detailTitle: 'UPI Payment Instruction',
    fields: [
      { label: 'UPI ID', value: 'northwind.studio@okaxis' },
      { label: 'Invoice Ref', value: 'INV-2026-019' },
      { label: 'Amount Encoded', value: '$6,310.00 (or client currency)' },
    ],
  },
  {
    id: 'bank',
    name: 'Bank Transfer',
    availability: 'Built-in account snapshot',
    summary: 'Snapshots your configured account name, bank number, IFSC / routing code, and SWIFT details onto the invoice.',
    detailTitle: 'Direct Bank Transfer',
    fields: [
      { label: 'Beneficiary', value: 'Northwind Studio LLC' },
      { label: 'Account / IBAN', value: '•••• 4821 · CHASEUS33' },
      { label: 'Reference', value: 'Include INV-2026-019' },
    ],
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    availability: 'Owner key configuration',
    summary: 'Generates Razorpay checkout links using your configured API credentials and verifies payment status automatically.',
    detailTitle: 'Razorpay Checkout',
    fields: [
      { label: 'Credential Source', value: 'Your Razorpay Key ID & Secret' },
      { label: 'Settlement', value: 'Direct to your Razorpay account' },
      { label: 'Status Sync', value: 'Webhook & signature verified' },
    ],
  },
  {
    id: 'paypal',
    name: 'PayPal',
    availability: 'Owner handle or API',
    summary: 'Includes your PayPal Business email or PayPal.me link so international clients can settle immediately.',
    detailTitle: 'PayPal Business',
    fields: [
      { label: 'PayPal Email', value: 'billing@northwindstudio.co' },
      { label: 'Currency Support', value: 'Multi-currency enabled' },
      { label: 'Settlement', value: 'Direct to your PayPal account' },
    ],
  },
  {
    id: 'wise',
    name: 'Wise',
    availability: 'Owner Wise tag / details',
    summary: 'Displays your Wise payment link or multi-currency receiving details for low-fee cross-border transfers.',
    detailTitle: 'Wise Transfer Details',
    fields: [
      { label: 'Wise Tag', value: '@northwindstudio' },
      { label: 'Supported Rails', value: 'ACH · SEPA · Faster Payments' },
      { label: 'Settlement', value: 'Direct to your Wise balance' },
    ],
  },
  {
    id: 'stripe',
    name: 'Stripe',
    availability: 'Available when configured',
    summary: 'Creates a hosted Stripe Checkout session per invoice when Stripe keys are enabled in Settings.',
    detailTitle: 'Stripe Online Checkout',
    fields: [
      { label: 'Activation', value: 'Shown when Stripe keys are configured' },
      { label: 'Checkout Flow', value: 'Cards & wallets via Stripe Checkout' },
      { label: 'Status Sync', value: 'Marks invoice Paid on webhook confirmation' },
    ],
  },
];

const INITIAL_RECURRING = [
  {
    id: 'rec-1',
    client: 'Linear Labs Studio',
    frequency: 'Monthly',
    nextDate: 'Apr 01, 2026',
    amount: 420000,
    currency: 'USD',
    autoSend: true,
    active: true,
  },
  {
    id: 'rec-2',
    client: 'Kestrel Architecture',
    frequency: 'Quarterly',
    nextDate: 'Jun 01, 2026',
    amount: 850000,
    currency: 'USD',
    autoSend: false,
    active: true,
  },
  {
    id: 'rec-3',
    client: 'Bramble & Co.',
    frequency: 'Weekly',
    nextDate: 'Apr 07, 2026',
    amount: 95000,
    currency: 'EUR',
    autoSend: true,
    active: true,
  },
];

export default function FeatureShowcases() {
  // Feature 1 state: Invoice Editor
  const [clientId, setClientId] = useState(EDITOR_CLIENTS[0].id);
  const [currency, setCurrency] = useState('USD');
  const [dueIdx, setDueIdx] = useState(1);
  const [taxIdx, setTaxIdx] = useState(1);
  const [quantities, setQuantities] = useState(INITIAL_LINE_ITEMS.map((i) => i.quantity));

  // Feature 2 state: PDF Preview
  const [template, setTemplate] = useState('CLASSIC');
  const [accentColor, setAccentColor] = useState('#2563EB');

  // Feature 3 state: Payment Instructions
  const [paymentId, setPaymentId] = useState('upi');

  // Feature 4 state: Client & Product Catalog
  const [catalogTab, setCatalogTab] = useState('clients');

  // Feature 5 state: Recurring Schedules
  const [schedules, setSchedules] = useState(INITIAL_RECURRING);

  const activeClient = EDITOR_CLIENTS.find((c) => c.id === clientId) || EDITOR_CLIENTS[0];
  const activeDue = DUE_TERMS[dueIdx];
  const activeTax = TAX_PRESETS[taxIdx];

  const editorItems = INITIAL_LINE_ITEMS.map((item, idx) => {
    const qty = quantities[idx];
    return {
      ...item,
      quantity: qty,
      lineTotalCents: qty * item.unitPriceCents,
    };
  });

  const editorTotals = computeTotals({
    items: editorItems,
    taxType: activeTax.type,
    taxRate: activeTax.rate,
  });

  const activePayment = PAYMENT_OPTIONS.find((p) => p.id === paymentId) || PAYMENT_OPTIONS[0];

  const updateQty = (index, delta) => {
    setQuantities((prev) =>
      prev.map((q, idx) => (idx === index ? Math.max(1, Math.min(99, q + delta)) : q))
    );
  };

  const toggleAutoSend = (id) => {
    setSchedules((prev) =>
      prev.map((row) => (row.id === id ? { ...row, autoSend: !row.autoSend } : row))
    );
  };

  return (
    <div id="features" className="divide-y divide-border">
      {/* ── Feature 1: Invoice Creation (Editorial Split + Live Interactive Editor) ── */}
      <section aria-labelledby="feature-editor-heading" className="py-16 sm:py-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Invoice Editor
            </p>
            <h2
              id="feature-editor-heading"
              className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
            >
              Every detail. One professional invoice.
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Add customers, line items, taxes, and payment details to create invoices that are
              ready to send.
            </p>
            <div className="pt-2 border-t border-border space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Due terms</span>
                <span className="font-mono text-foreground">{activeDue.label}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Calculated total</span>
                <span className="font-mono font-semibold text-foreground">
                  {formatMoney(editorTotals.total, currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="rounded-xl border border-border bg-card text-foreground shadow-sm overflow-hidden">
              {/* Editor Top Bar */}
              <div className="px-4 sm:px-6 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-muted/40">
                <div className="flex items-center gap-3">
                  <Badge status="DRAFT" />
                  <span className="font-mono text-xs font-medium text-foreground">INV-2026-019</span>
                </div>
                <div className="flex items-center gap-1" role="group" aria-label="Currency selector">
                  {['USD', 'INR', 'EUR'].map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={cn(
                        'px-2.5 py-1 rounded text-xs font-mono transition-colors',
                        currency === cur
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-6">
                {/* Bill To + Dates Row */}
                <div className="grid sm:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Bill To
                    </span>
                    <div className="flex gap-2">
                      {EDITOR_CLIENTS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setClientId(c.id)}
                          className={cn(
                            'px-2.5 py-1 rounded-md border text-xs font-medium transition-colors',
                            clientId === c.id
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                    <div className="pt-1 text-xs text-muted-foreground space-y-0.5">
                      <p className="text-foreground font-medium">{activeClient.email}</p>
                      <p>{activeClient.address}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Due Date & Tax
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {DUE_TERMS.map((term, i) => (
                        <button
                          key={term.label}
                          type="button"
                          onClick={() => setDueIdx(i)}
                          className={cn(
                            'px-2.5 py-1 rounded border text-xs transition-colors',
                            dueIdx === i
                              ? 'border-primary bg-primary text-primary-foreground font-medium'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {term.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {TAX_PRESETS.map((tax, i) => (
                        <button
                          key={tax.label}
                          type="button"
                          onClick={() => setTaxIdx(i)}
                          className={cn(
                            'px-2.5 py-1 rounded border text-xs transition-colors',
                            taxIdx === i
                              ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                              : 'border-border text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {tax.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Line Items Table */}
                <div className="border-t border-border pt-4">
                  <div className="grid grid-cols-12 gap-2 pb-2 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <div className="col-span-5 sm:col-span-6">Item</div>
                    <div className="col-span-4 sm:col-span-3 text-center">Quantity</div>
                    <div className="col-span-3 text-right">Amount</div>
                  </div>

                  <div className="divide-y divide-border/70">
                    {editorItems.map((item, idx) => (
                      <div key={item.description} className="grid grid-cols-12 gap-2 py-3 items-center text-xs sm:text-sm">
                        <div className="col-span-5 sm:col-span-6 min-w-0">
                          <p className="font-medium text-foreground truncate">{item.description}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {formatMoney(item.unitPriceCents, currency)} / {item.unit}
                          </p>
                        </div>
                        <div className="col-span-4 sm:col-span-3 flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQty(idx, -1)}
                            aria-label={`Decrease quantity for ${item.description}`}
                            className="w-6 h-6 rounded border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-ring/60"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(idx, 1)}
                            aria-label={`Increase quantity for ${item.description}`}
                            className="w-6 h-6 rounded border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-ring/60"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="col-span-3 text-right font-mono font-medium tabular-nums text-foreground">
                          {formatMoney(item.lineTotalCents, currency)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Live Totals Footer */}
                <div className="border-t border-border pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>Issue Date: Mar 31, 2026 · Due Date: {activeDue.dueDate}</p>
                    <p>Snapshot saved per invoice so edits never alter past records.</p>
                  </div>
                  <div className="w-full sm:w-60 space-y-1.5 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">
                        {formatMoney(editorTotals.subtotal, currency)}
                      </span>
                    </div>
                    {editorTotals.taxAmount > 0 && (
                      <div className="flex justify-between text-muted-foreground">
                        <span>{activeTax.label}</span>
                        <span className="font-mono tabular-nums">
                          {formatMoney(editorTotals.taxAmount, currency)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-border text-sm font-semibold text-foreground">
                      <span>Total</span>
                      <span className="font-mono tabular-nums">
                        {formatMoney(editorTotals.total, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature 2: Professional PDF Invoices (Document Centerpiece + Asymmetric Controls) ── */}
      <section aria-labelledby="feature-pdf-heading" className="py-16 sm:py-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-8 order-2 lg:order-1">
            <div className="p-4 sm:p-8 lg:p-10 rounded-xl bg-muted/60 border border-border">
              <InvoicePreview
                business={{
                  business_name: 'Northwind Studio LLC',
                  business_email: 'billing@northwindstudio.co',
                  business_address: '742 Evergreen Terrace, Portland, OR 97205',
                  gst_number: 'TAX ID 84-2019481',
                  brand_color: accentColor,
                  invoice_template: template,
                }}
                meta={{
                  invoiceNumber: 'INV-2026-019',
                  issueDate: '2026-03-31',
                  dueDate: activeDue.dueDate,
                  status: 'SENT',
                  paymentTerms: activeDue.label,
                  template,
                }}
                client={{
                  name: activeClient.name,
                  email: activeClient.email,
                  address: activeClient.address,
                  taxId: activeClient.taxId,
                }}
                items={editorItems}
                totals={editorTotals}
                currency={currency}
                taxType={activeTax.type}
                taxRate={activeTax.rate}
                notes="Thank you for your business. Please include the invoice number on your transfer."
                terms={`Payment is due within ${activeDue.days} days of invoice issue.`}
              />
            </div>
          </div>

          <div className="lg:col-span-4 order-1 lg:order-2 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                Document Output
              </p>
              <h2
                id="feature-pdf-heading"
                className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
              >
                From your workspace to a polished PDF.
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Generate a professional invoice that is ready to download, print, or share.
              </p>
            </div>

            <div className="space-y-4 pt-4 border-t border-border">
              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Layout template
                </span>
                <div className="flex flex-wrap gap-2">
                  {PDF_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => setTemplate(tpl)}
                      className={cn(
                        'px-3 py-1.5 rounded-md text-xs font-medium border transition-colors',
                        template === tpl
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'border-border text-muted-foreground hover:text-foreground hover:border-ring/50'
                      )}
                    >
                      {tpl.charAt(0) + tpl.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Brand accent
                </span>
                <div className="flex items-center gap-2.5">
                  {ACCENT_COLORS.map((color) => (
                    <button
                      key={color.hex}
                      type="button"
                      onClick={() => setAccentColor(color.hex)}
                      className={cn(
                        'flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition-colors',
                        accentColor === color.hex
                          ? 'border-primary font-medium text-foreground bg-primary/5'
                          : 'border-border text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: color.hex }}
                        aria-hidden="true"
                      />
                      {color.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-2">
              <Link
                href="/guest"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
              >
                Try the free invoice builder <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature 3: Payment Management (Understated Interactive Instruction Ledger) ── */}
      <section aria-labelledby="feature-payments-heading" className="py-16 sm:py-24">
        <div className="max-w-2xl space-y-3 mb-10">
          <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Payment Settings
          </p>
          <h2
            id="feature-payments-heading"
            className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
          >
            Make paying simpler.
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
            Give customers clear payment instructions with the payment methods your business supports.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 border border-border rounded-xl overflow-hidden bg-card">
          {/* Method Selector Rows */}
          <div className="lg:col-span-6 divide-y divide-border lg:border-r border-border">
            {PAYMENT_OPTIONS.map((option) => {
              const selected = option.id === activePayment.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPaymentId(option.id)}
                  className={cn(
                    'w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors',
                    selected ? 'bg-primary/5 border-l-2 border-l-primary' : 'hover:bg-muted/40'
                  )}
                >
                  <span className={cn('text-sm font-medium', selected ? 'text-primary' : 'text-foreground')}>
                    {option.name}
                  </span>
                  <span className="text-xs font-mono text-muted-foreground">{option.availability}</span>
                </button>
              );
            })}
          </div>

          {/* Client-Facing Instruction Snapshot */}
          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-background">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Invoice Payment Snapshot
                  </p>
                  <h3 className="text-base font-semibold text-foreground mt-1">
                    {activePayment.detailTitle}
                  </h3>
                </div>
                {activePayment.id === 'upi' && (
                  <div className="p-2 rounded border border-border bg-white text-slate-900 shrink-0">
                    <QrCode className="h-9 w-9 stroke-[1.5]" aria-hidden="true" />
                  </div>
                )}
              </div>

              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                {activePayment.summary}
              </p>

              <dl className="divide-y divide-border border-y border-border text-xs">
                {activePayment.fields.map((f) => (
                  <div key={f.label} className="py-2.5 flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">{f.label}</dt>
                    <dd className="font-mono text-foreground text-right">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <p className="text-[11px] text-muted-foreground">
              InvoiceForge snapshots only the channels enabled in Settings for each invoice.
            </p>
          </div>
        </div>
      </section>

      {/* ── Feature 4: Client and Product Management (Full-Width Editorial Table) ── */}
      <section aria-labelledby="feature-catalog-heading" className="py-16 sm:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div className="max-w-xl space-y-3">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Clients & Catalog
            </p>
            <h2
              id="feature-catalog-heading"
              className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
            >
              Less repetitive work. More organised billing.
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Keep customer and product information organised so you can create invoices without
              repeatedly entering the same details.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex rounded-md border border-border p-0.5 bg-muted/60"
              role="tablist"
              aria-label="Client and product records"
            >
              <button
                type="button"
                role="tab"
                aria-selected={catalogTab === 'clients'}
                onClick={() => setCatalogTab('clients')}
                className={cn(
                  'px-3 py-1.5 rounded text-xs font-medium transition-colors',
                  catalogTab === 'clients'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Saved Clients
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={catalogTab === 'products'}
                onClick={() => setCatalogTab('products')}
                className={cn(
                  'px-3 py-1.5 rounded text-xs font-medium transition-colors',
                  catalogTab === 'products'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Products & Services
              </button>
            </div>
            <span className="text-xs font-mono text-muted-foreground">
              CSV bulk import supported
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          {catalogTab === 'clients' ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Client</TableHead>
                  <TableHead className="hidden sm:table-cell">Billing Email</TableHead>
                  <TableHead>Currency</TableHead>
                  <TableHead className="text-right hidden md:table-cell">Invoices</TableHead>
                  <TableHead className="text-right">Total Billed</TableHead>
                  <TableHead className="text-right hidden sm:table-cell">Last Issued</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {CLIENT_ROWS.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell className="font-medium text-foreground">{row.name}</TableCell>
                    <TableCell className="hidden sm:table-cell font-mono text-xs text-muted-foreground">
                      {row.email}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {row.currency}
                    </TableCell>
                    <TableCell className="text-right hidden md:table-cell font-mono text-xs tabular-nums">
                      {row.invoices}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-foreground">
                      {formatMoney(row.billed, row.currency)}
                    </TableCell>
                    <TableCell className="text-right hidden sm:table-cell text-xs text-muted-foreground tabular-nums">
                      {row.lastIssued}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Product / Service</TableHead>
                  <TableHead className="hidden sm:table-cell">SKU</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead className="hidden md:table-cell">Tax Rule</TableHead>
                  <TableHead className="text-right">Default Price</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {PRODUCT_ROWS.map((row) => (
                  <TableRow key={row.sku}>
                    <TableCell className="font-medium text-foreground">{row.name}</TableCell>
                    <TableCell className="hidden sm:table-cell font-mono text-xs text-muted-foreground">
                      {row.sku}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{row.unit}</TableCell>
                    <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                      {row.taxable}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-foreground">
                      {formatMoney(row.rate, row.currency)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </section>

      {/* ── Feature 5: Recurring Invoices (Schedule Ledger Presentation) ── */}
      <section aria-labelledby="feature-recurring-heading" className="py-16 sm:py-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-4 space-y-3">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Recurring Schedules
            </p>
            <h2
              id="feature-recurring-heading"
              className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
            >
              Keep recurring billing under control.
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              Manage repeat billing without rebuilding the same invoice every time.
            </p>
          </div>

          <div className="lg:col-span-8">
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-5 py-3 border-b border-border flex items-center justify-between text-xs text-muted-foreground bg-muted/30">
                <span className="font-medium text-foreground">Active Billing Cadences</span>
                <span className="font-mono">Weekly · Monthly · Quarterly</span>
              </div>

              <div className="divide-y divide-border">
                {schedules.map((row) => (
                  <div
                    key={row.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="font-medium text-sm text-foreground">{row.client}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {row.frequency}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Next issue: <span className="tabular-nums text-foreground">{row.nextDate}</span>
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5">
                      <button
                        type="button"
                        onClick={() => toggleAutoSend(row.id)}
                        className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
                        aria-pressed={row.autoSend}
                      >
                        Auto-email:{' '}
                        <span className={row.autoSend ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-foreground'}>
                          {row.autoSend ? 'ON' : 'OFF'}
                        </span>
                      </button>
                      <span className="font-semibold text-sm tabular-nums text-foreground">
                        {formatMoney(row.amount, row.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
