import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { sanitizeCell } = require('../../src/services/analytics.service.js');
const { buildUpiUri, generateInvoicePdfBuffer } = require('../../src/pdf/invoicePdf.js');
const { buildPaymentSnapshot } = require('../../src/services/paymentSettings.service.js');

describe('analytics sanitizeCell', () => {
  it('prefixes spreadsheet formula triggers with an apostrophe', () => {
    expect(sanitizeCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(sanitizeCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCell('@evil')).toBe("'@evil");
  });

  it('leaves safe text untouched and normalizes nullish values', () => {
    expect(sanitizeCell('Acme Corp')).toBe('Acme Corp');
    expect(sanitizeCell(null)).toBe('');
    expect(sanitizeCell(undefined)).toBe('');
  });
});

describe('UPI QR and extended payment PDFs', () => {
  it('builds a valid upi://pay URI for UPI invoices', () => {
    const uri = buildUpiUri(
      {
        invoice_number: 'INV-0042',
        total_amount: 125050,
        currency: 'INR',
        payment_method: 'UPI',
        payment_details: { upi_id: 'merchant@upi', upi_merchant_name: 'Priya Bakery' },
      },
      null
    );
    expect(uri).toContain('upi://pay?');
    expect(uri).toContain('pa=merchant%40upi');
    expect(uri).toContain('am=1250.50');
    expect(uri).toContain('cu=INR');
  });

  it('returns null URI for non-UPI invoices', () => {
    expect(buildUpiUri({ payment_method: 'CASH', payment_details: {} }, null)).toBeNull();
  });

  it('renders a valid PDF buffer with embedded UPI QR code', async () => {
    const buf = await generateInvoicePdfBuffer(
      {
        invoice_number: 'INV-UPI-1',
        status: 'SENT',
        type: 'SERVICE',
        client_name: 'Test Client',
        currency: 'INR',
        subtotal: 50000,
        discount_amount: 0,
        tax_amount: 0,
        shipping_amount: 0,
        handling_amount: 0,
        round_off: 0,
        total_amount: 50000,
        payment_method: 'UPI',
        payment_details: { upi_id: 'test@upi', upi_merchant_name: 'Test Biz' },
      },
      [{ description: 'Consulting', quantity: 1, unit_price: 50000, total_price: 50000, position: 1 }],
      { business_name: 'Test Biz' }
    );
    expect(buf.subarray(0, 4).toString('latin1')).toBe('%PDF');
    expect(buf.length).toBeGreaterThan(1000);
  });
});

describe('buildPaymentSnapshot extended methods', () => {
  const settings = {
    paypal_email: 'pay@acme.test',
    paypal_link: 'https://paypal.me/acme',
    wise_account_holder: 'Acme Ltd',
    wise_email: 'wise@acme.test',
    wise_iban: 'GB00WISE1234',
    wise_routing: 'WISEGB2L',
    razorpay_payment_link: 'https://rzp.io/l/acme',
    cheque_payable_to: 'Acme Ltd',
    custom_link_label: 'Square',
    custom_link_url: 'https://square.link/u/acme',
  };

  it('snapshots PAYPAL, WISE, RAZORPAY, CHEQUE, and PAYMENT_LINK', () => {
    expect(buildPaymentSnapshot(settings, 'PAYPAL')).toEqual({
      provider: 'PAYPAL',
      details: { paypal_email: 'pay@acme.test', paypal_link: 'https://paypal.me/acme' },
    });
    expect(buildPaymentSnapshot(settings, 'WISE')).toEqual({
      provider: 'WISE',
      details: {
        wise_account_holder: 'Acme Ltd',
        wise_email: 'wise@acme.test',
        wise_iban: 'GB00WISE1234',
        wise_routing: 'WISEGB2L',
      },
    });
    expect(buildPaymentSnapshot(settings, 'RAZORPAY')).toEqual({
      provider: 'RAZORPAY',
      details: { razorpay_payment_link: 'https://rzp.io/l/acme' },
    });
    expect(buildPaymentSnapshot(settings, 'CHEQUE')).toEqual({
      provider: 'MANUAL',
      details: { cheque_payable_to: 'Acme Ltd' },
    });
    expect(buildPaymentSnapshot(settings, 'PAYMENT_LINK')).toEqual({
      provider: 'PAYMENT_LINK',
      details: { custom_link_label: 'Square', custom_link_url: 'https://square.link/u/acme' },
    });
  });
});
