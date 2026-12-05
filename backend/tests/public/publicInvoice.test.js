import { describe, it, expect } from 'vitest';
import { client, registerUser, createInvoice, createSentInvoice } from '../helpers/api.js';
import { fakeInvoice } from '../fixtures/index.js';

/**
 * Stored invoices are strictly private — unauthenticated /public/invoices/*
 * endpoints must always refuse with 404 regardless of invoice status.
 */
describe('GET /public/invoices/:id (disabled / strictly private)', () => {
  it('returns 404 even for a sent invoice', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);

    const res = await client().get(`/public/invoices/${invoiceId}`);

    expect(res.status).toBe(404);
  });

  it('returns 404 for a draft invoice', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createInvoice(agent);

    const res = await client().get(`/public/invoices/${invoiceId}`);

    expect(res.status).toBe(404);
  });

  it('returns 404 for an unknown id', async () => {
    const res = await client().get('/public/invoices/00000000-0000-0000-0000-000000000000');

    expect(res.status).toBe(404);
  });

  it('returns 404 for a malformed id without a server error', async () => {
    const res = await client().get('/public/invoices/not-a-uuid');

    expect(res.status).toBe(404);
  });
});

describe('POST /public/invoices/:id/checkout (disabled)', () => {
  it('returns 404 even when the invoice exists', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);

    const res = await client().post(`/public/invoices/${invoiceId}/checkout`);

    expect(res.status).toBe(404);
  });

  it('returns 404 for an unknown invoice', async () => {
    const res = await client().post(
      '/public/invoices/00000000-0000-0000-0000-000000000000/checkout'
    );

    expect(res.status).toBe(404);
  });
});

describe('Stripe redirect result pages', () => {
  it.each([
    ['success', '/public/pay/success'],
    ['cancel', '/public/pay/cancel'],
  ])('serves the %s page', async (_label, path) => {
    const res = await client().get(path);

    expect(res.status).toBe(200);
  });
});

describe('POST /guest/invoices', () => {
  it('generates a PDF without an account', async () => {
    const res = await client()
      .post('/guest/invoices')
      .send(fakeInvoice())
      .buffer(true)
      .parse((r, cb) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/pdf/);
    expect(res.body.subarray(0, 4).toString('latin1')).toBe('%PDF');
  });

  it('does not persist anything', async () => {
    // The guest flow is stateless by design — no account, no stored invoice.
    const { getPool } = await import('../helpers/testDb.js');

    await client().post('/guest/invoices').send(fakeInvoice());

    const { rows } = await getPool().query('SELECT count(*)::int AS n FROM invoices');
    expect(rows[0].n).toBe(0);
  });

  it('rejects a request with no line items', async () => {
    const res = await client().post('/guest/invoices').send(fakeInvoice({ items: [] }));

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it('rejects a request with no client name', async () => {
    const payload = fakeInvoice();
    delete payload.client_name;

    const res = await client().post('/guest/invoices').send(payload);

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});
