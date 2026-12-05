import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const recurringModule = require('../../src/services/recurring.service.js');
const pdfModule = require('../../src/pdf/invoicePdf.js');

const { computeNextRunDate, addDaysIso, normalizeRecurringPayload } = recurringModule;
const { generateInvoicePdfBuffer } = pdfModule;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../../db/migrations');

describe('recurring.service date & payload logic', () => {
  it('advances WEEKLY schedules by exactly 7 days', () => {
    expect(computeNextRunDate('2026-03-28', 'WEEKLY')).toBe('2026-04-04');
  });

  it('clamps MONTHLY schedules cleanly on shorter months', () => {
    expect(computeNextRunDate('2026-01-31', 'MONTHLY')).toBe('2026-02-28');
    expect(computeNextRunDate('2024-01-31', 'MONTHLY')).toBe('2024-02-29');
  });

  it('advances QUARTERLY schedules across year boundaries', () => {
    expect(computeNextRunDate('2026-11-30', 'QUARTERLY')).toBe('2027-02-28');
  });

  it('adds whole days cleanly in UTC', () => {
    expect(addDaysIso('2026-12-25', 14)).toBe('2027-01-08');
  });

  it('validates and normalizes recurring schedule payloads', () => {
    const normalized = normalizeRecurringPayload({
      title: '  Monthly Retainer  ',
      client_id: '11111111-1111-1111-1111-111111111111',
      frequency: 'monthly',
      next_run_at: '2026-05-01',
      auto_send: true,
      template_data: {
        type: 'service',
        currency: 'inr',
        due_days: 7,
        items: [{ description: 'Advisory', quantity: 2, unit_price: 50000 }],
      },
    });

    expect(normalized.title).toBe('Monthly Retainer');
    expect(normalized.frequency).toBe('MONTHLY');
    expect(normalized.template_data.type).toBe('SERVICE');
    expect(normalized.template_data.currency).toBe('INR');
    expect(normalized.template_data.due_days).toBe(7);

    expect(() =>
      normalizeRecurringPayload({
        title: '',
        frequency: 'MONTHLY',
        next_run_at: '2026-05-01',
      })
    ).toThrow('TITLE_REQUIRED');
  });
});

describe('brand_color invoice PDF generation', () => {
  it('generates a non-empty PDF buffer with valid and fallback brand colors', async () => {
    const invoice = {
      invoice_number: 'INV-001',
      status: 'DRAFT',
      currency: 'USD',
      issue_date: '2026-05-01',
      client_name: 'Acme Corp',
      subtotal: 10000,
      discount_amount: 0,
      tax_amount: 0,
      shipping_amount: 0,
      handling_amount: 0,
      total_amount: 10000,
    };
    const items = [{ description: 'Design sprint', quantity: 1, unit: 'wk', unit_price: 10000, total_price: 10000 }];

    const customPdf = await generateInvoicePdfBuffer(invoice, items, {
      business_name: 'Forge Studio',
      brand_color: '#2563eb',
    });
    expect(customPdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const fallbackPdf = await generateInvoicePdfBuffer(invoice, items, {
      business_name: 'Forge Studio',
      brand_color: 'not-a-hex',
    });
    expect(fallbackPdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const modernPdf = await generateInvoicePdfBuffer(invoice, items, {
      business_name: 'Forge Studio',
      brand_color: '#2563eb',
      invoice_template: 'MODERN',
    });
    expect(modernPdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const minimalPdf = await generateInvoicePdfBuffer(invoice, items, {
      business_name: 'Forge Studio',
      invoice_template: 'MINIMAL',
    });
    expect(minimalPdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });
});

describe('versioned database migrations', () => {
  it('orders numbered SQL migration files monotonically', () => {
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
    expect(files).toContain('001_baseline_schema.sql');
    expect(files).toContain('002_recurring_and_brand_color.sql');
    expect(files).toContain('003_invoice_template.sql');
    for (const file of files) {
      expect(file).toMatch(/^\d{3}_[a-z0-9_]+\.sql$/);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8').trim();
      expect(sql.length).toBeGreaterThan(20);
    }
  });
});
