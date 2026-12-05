'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { computeTotals } from '@/lib/pricing';
import InvoicePreview from '@/components/invoice/InvoicePreview';

const CURRENCY_PRESETS = {
  USD: {
    currency: 'USD',
    taxType: 'SALES',
    taxRate: 8,
    rateCents: 45000,
    retainerCents: 15000,
    paymentMethod: 'ONLINE',
    paymentDetails: { note: 'Stripe Checkout or Bank Transfer' },
    address: '410 Townsend St, San Francisco, CA',
    taxId: 'EIN 94-0000000',
  },
  INR: {
    currency: 'INR',
    taxType: 'GST',
    taxRate: 18,
    rateCents: 3500000,
    retainerCents: 1200000,
    paymentMethod: 'UPI',
    paymentDetails: { upi_id: 'studio@okaxis', upi_merchant_name: 'Northbridge Design' },
    address: 'Indiranagar 100ft Rd, Bengaluru',
    taxId: '29ABCDE1234F1Z5',
  },
  GBP: {
    currency: 'GBP',
    taxType: 'VAT',
    taxRate: 20,
    rateCents: 38000,
    retainerCents: 14000,
    paymentMethod: 'BANK_TRANSFER',
    paymentDetails: { bank_name: 'Barclays UK', account_holder_name: 'Northbridge Design' },
    address: '14 Clerkenwell Green, London',
    taxId: 'GB000000000',
  },
};

const ACCENT_OPTIONS = [
  { hex: '#0f172a', label: 'Slate' },
  { hex: '#2563eb', label: 'Cobalt' },
  { hex: '#059669', label: 'Emerald' },
];

export default function HeroDemo() {
  const [currencyKey, setCurrencyKey] = useState('USD');
  const [accentColor, setAccentColor] = useState('#0f172a');
  const [days, setDays] = useState(2);
  const [includeTax, setIncludeTax] = useState(true);

  const preset = CURRENCY_PRESETS[currencyKey];
  const activeTaxType = includeTax ? preset.taxType : 'NONE';
  const activeTaxRate = includeTax ? preset.taxRate : 0;

  const items = useMemo(
    () => [
      {
        description: 'Application UI & design deliverables',
        quantity: days,
        unit: 'day',
        unitPriceCents: preset.rateCents,
        lineTotalCents: days * preset.rateCents,
      },
      {
        description: 'Monthly maintenance & deployment',
        quantity: 1,
        unit: 'mo',
        unitPriceCents: preset.retainerCents,
        lineTotalCents: preset.retainerCents,
      },
    ],
    [days, preset]
  );

  const totals = useMemo(
    () =>
      computeTotals({
        items,
        taxType: activeTaxType,
        taxRate: activeTaxRate,
      }),
    [items, activeTaxType, activeTaxRate]
  );

  return (
    <div className="space-y-3">
      {/* Compact live preview controls matching the actual InvoiceEditor fields */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border border-border bg-card px-3.5 py-2.5 rounded-md text-xs">
        <div className="flex items-center gap-1" role="group" aria-label="Preview currency">
          {Object.keys(CURRENCY_PRESETS).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setCurrencyKey(code)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                currencyKey === code
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              {code}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">Days</span>
            <div className="inline-flex items-center border border-border rounded">
              <button
                type="button"
                onClick={() => setDays((d) => Math.max(1, d - 1))}
                aria-label="Decrease days"
                className="px-2 py-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                -
              </button>
              <span className="px-2 tabular-nums font-medium text-foreground">{days}</span>
              <button
                type="button"
                onClick={() => setDays((d) => Math.min(10, d + 1))}
                aria-label="Increase days"
                className="px-2 py-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                +
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIncludeTax((t) => !t)}
            aria-pressed={includeTax}
            className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              includeTax
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {includeTax ? `${preset.taxType} ${preset.taxRate}%` : 'Tax off'}
          </button>

          <div className="flex items-center gap-1.5" role="group" aria-label="PDF accent color">
            {ACCENT_OPTIONS.map((opt) => (
              <button
                key={opt.hex}
                type="button"
                onClick={() => setAccentColor(opt.hex)}
                aria-label={`${opt.label} accent`}
                className={`w-5 h-5 rounded-sm border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  accentColor === opt.hex
                    ? 'border-foreground ring-1 ring-foreground ring-offset-1 ring-offset-background'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: opt.hex }}
              />
            ))}
          </div>
        </div>
      </div>

      <InvoicePreview
        business={{
          business_name: 'Northbridge Design',
          business_email: 'billing@example.com',
          business_address: preset.address,
          gst_number: preset.taxId,
          brand_color: accentColor,
        }}
        meta={{
          invoiceNumber: 'INV-2026-004',
          type: 'SERVICE',
          status: 'SENT',
          issueDate: '2026-12-01',
          dueDate: '2026-12-15',
          paymentMethod: preset.paymentMethod,
          paymentTerms: 'Net 14',
        }}
        client={{
          name: 'Example Client Co.',
          email: 'accounts@example.com',
        }}
        items={items}
        totals={totals}
        currency={preset.currency}
        taxType={activeTaxType}
        taxRate={activeTaxRate}
        notes="Sample template — open the Guest PDF builder to export your own PDF with no sign-up."
        paymentDetails={preset.paymentDetails}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground px-0.5">
        <span>Live InvoicePreview renderer with instant tax &amp; minor-unit calculation.</span>
        <Link href="/guest" className="font-medium text-primary hover:underline shrink-0">
          Generate your own PDF →
        </Link>
      </div>
    </div>
  );
}
