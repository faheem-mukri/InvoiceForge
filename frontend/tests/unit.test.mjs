import test from 'node:test';
import assert from 'node:assert/strict';

import { parseCsvRows, parseClientsCsv, parseProductsCsv } from '../src/lib/csvImport.js';
import { toMinorUnits, computeTotals } from '../src/lib/pricing.js';

test('parseCsvRows handles quoted fields, escaped quotes, and commas cleanly', () => {
  const csv = [
    'name,company,notes',
    '"Doe, Jane","Acme ""Global"" LLC","VIP client, Net 15"',
    'Bob,Beta Inc,Simple note',
  ].join('\r\n');

  const rows = parseCsvRows(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], ['Doe, Jane', 'Acme "Global" LLC', 'VIP client, Net 15']);
  assert.deepEqual(rows[2], ['Bob', 'Beta Inc', 'Simple note']);
});

test('parseClientsCsv maps flexible header aliases and skips empty names', () => {
  const csv = [
    'Client Name,Company,Email,Phone,Address',
    'Alice Smith,Studio A,alice@example.com,+1 555 0100,"10 Main St, NY"',
    ',Missing Name Corp,anon@example.com,,',
  ].join('\n');

  const clients = parseClientsCsv(csv);
  assert.equal(clients.length, 1);
  assert.equal(clients[0].client_name, 'Alice Smith');
  assert.equal(clients[0].company_name, 'Studio A');
  assert.equal(clients[0].email, 'alice@example.com');
  assert.equal(clients[0].billing_address, '10 Main St, NY');
});

test('parseProductsCsv converts major currency prices to integer minor units', () => {
  const csv = [
    'name,type,unit,unit_price,currency,tax_rate',
    'Website Audit,SERVICE,hr,125.50,INR,18',
    'Hardware Kit,PRODUCT,pcs,49.99,,5',
  ].join('\n');

  const items = parseProductsCsv(csv, 'USD');
  assert.equal(items.length, 2);
  assert.equal(items[0].unitPrice, 12550);
  assert.equal(items[0].currency, 'INR');
  assert.equal(items[0].type, 'SERVICE');
  assert.equal(items[1].unitPrice, 4999);
  assert.equal(items[1].currency, 'USD');
  assert.equal(items[1].type, 'PRODUCT');
});

test('pricing helpers calculate minor units, discounts, and tax accurately', () => {
  assert.equal(toMinorUnits('19.99'), 1999);
  assert.equal(toMinorUnits('abc'), 0);

  const result = computeTotals({
    items: [
      { quantity: 2, unitPriceCents: 5000 },
      { quantity: 1, unitPriceCents: 2500 },
    ],
    discountType: 'PERCENTAGE',
    discountValue: 10,
    taxType: 'GST',
    taxRate: 18,
    shippingAmount: 500,
    handlingAmount: 0,
  });

  // subtotal = 12500; discount = 1250; taxable = 11250; tax = 2025; total = 13775
  assert.deepEqual(result, {
    subtotal: 12500,
    discountAmount: 1250,
    taxAmount: 2025,
    total: 13775,
  });
});
