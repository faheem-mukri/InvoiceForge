import { describe, it, expect } from 'vitest';
import { registerUser, createInvoice, createSentInvoice } from '../helpers/api.js';
import { getPool } from '../helpers/testDb.js';

/**
 * OVERDUE was previously unreachable: due_date was validated and stored but
 * never compared to the current date, so nothing ever assigned the status. An
 * unpaid invoice stayed SENT forever and every overdue figure read zero.
 *
 * These tests pin the rule down, including the boundaries — an invoice due today
 * is not yet late, one with no due date can never be late, and terminal statuses
 * are left alone.
 */
const statusOf = async (invoiceId) => {
  const { rows } = await getPool().query('SELECT status FROM invoices WHERE id = $1', [invoiceId]);
  return rows[0]?.status;
};

/** Backdates the due date to simulate the passage of time. */
const setDueDate = (invoiceId, interval) =>
  getPool().query(
    `UPDATE invoices SET due_date = now() + interval '${interval}' WHERE id = $1`,
    [invoiceId]
  );

describe('overdue transition', () => {
  it('marks a sent invoice overdue once its due date has passed', async () => {
    // Arrange
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    // Act — any read that surfaces status settles the transition.
    await agent.get('/invoices');

    // Assert
    expect(await statusOf(invoiceId)).toBe('OVERDUE');
  });

  it('does not mark an invoice due today as overdue', async () => {
    // Payment is due by end of day, so today is not yet late.
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await getPool().query(
      'UPDATE invoices SET due_date = CURRENT_DATE WHERE id = $1',
      [invoiceId]
    );

    await agent.get('/invoices');

    expect(await statusOf(invoiceId)).toBe('SENT');
  });

  it('does not mark an invoice due in the future as overdue', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '7 days');

    await agent.get('/invoices');

    expect(await statusOf(invoiceId)).toBe('SENT');
  });

  it('never marks an invoice with no due date as overdue', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await getPool().query('UPDATE invoices SET due_date = NULL WHERE id = $1', [invoiceId]);

    await agent.get('/invoices');

    expect(await statusOf(invoiceId)).toBe('SENT');
  });

  it('leaves a draft alone, however old', async () => {
    // A draft was never billed to anyone, so it cannot be late.
    const { agent } = await registerUser();
    const { invoiceId } = await createInvoice(agent);
    await setDueDate(invoiceId, '-30 days');

    await agent.get('/invoices');

    expect(await statusOf(invoiceId)).toBe('DRAFT');
  });

  it('leaves a paid invoice alone, even if it was paid late', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await agent.post(`/invoices/${invoiceId}/mark-paid`).send({ method: 'CASH' });
    await setDueDate(invoiceId, '-10 days');

    await agent.get('/invoices');

    expect(await statusOf(invoiceId)).toBe('PAID');
  });

  it('only touches the requesting user\'s invoices', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    const a = await createSentInvoice(userA.agent);
    const b = await createSentInvoice(userB.agent);
    await setDueDate(a.invoiceId, '-1 day');
    await setDueDate(b.invoiceId, '-1 day');

    await userA.agent.get('/invoices');

    expect(await statusOf(a.invoiceId)).toBe('OVERDUE');
    expect(await statusOf(b.invoiceId)).toBe('SENT');
  });
});

describe('overdue invoices in reads', () => {
  it('appears in the list with the overdue status', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const res = await agent.get('/invoices');

    const invoice = res.body.data.invoices.find((i) => i.id === invoiceId);
    expect(invoice.status).toBe('OVERDUE');
  });

  it('is returned by the OVERDUE list filter', async () => {
    // The filter existed but could never match anything.
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const res = await agent.get('/invoices?status=OVERDUE');

    expect(res.body.data.invoices.map((i) => i.id)).toContain(invoiceId);
  });

  it('is counted as overdue in the summary', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const res = await agent.get('/invoices/summary');

    expect(res.body.data.OVERDUE).toBe(1);
    expect(res.body.data.SENT).toBe(0);
  });

  it('shows a non-zero overdue total on the dashboard', async () => {
    const { agent } = await registerUser();
    await agent.put('/business').send({ default_currency: 'INR' });
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const res = await agent.get('/dashboard');

    expect(res.body.data.counts.OVERDUE).toBe(1);
    expect(res.body.data.revenue.overdue).toBe(500000);
  });

  it('still counts an overdue invoice as outstanding', async () => {
    // Overdue money is still owed, so it must not vanish from outstanding.
    const { agent } = await registerUser();
    await agent.put('/business').send({ default_currency: 'INR' });
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const res = await agent.get('/dashboard');

    expect(res.body.data.revenue.outstanding).toBe(500000);
  });

  it('reflects the status on the invoice detail page', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const res = await agent.get(`/invoices/${invoiceId}`);

    expect(res.body.data.invoice.status).toBe('OVERDUE');
  });
});

describe('actions available on an overdue invoice', () => {
  async function makeOverdue(agent) {
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');
    await agent.get('/invoices'); // settle the transition
    expect(await statusOf(invoiceId)).toBe('OVERDUE');
    return invoiceId;
  }

  it('can still be paid', async () => {
    // Being late must not block collecting the money.
    const { agent } = await registerUser();
    const invoiceId = await makeOverdue(agent);

    const res = await agent.post(`/invoices/${invoiceId}/mark-paid`).send({ method: 'CASH' });

    expect(res.status).toBe(200);
    expect(await statusOf(invoiceId)).toBe('PAID');
  });

  it('can be resent as a reminder', async () => {
    const { agent } = await registerUser();
    const invoiceId = await makeOverdue(agent);

    const res = await agent.post(`/invoices/${invoiceId}/resend`);

    expect(res.status).toBe(200);
    expect(await statusOf(invoiceId)).toBe('OVERDUE');
  });

  it('is still visible to the customer on the public page', async () => {
    const { agent } = await registerUser();
    const invoiceId = await makeOverdue(agent);

    const { client } = await import('../helpers/api.js');
    const res = await client().get(`/public/invoices/${invoiceId}`);

    expect(res.status).toBe(200);
    expect(res.body.data.invoice.status).toBe('OVERDUE');
  });

  it('can still be paid online by the customer', async () => {
    const { agent } = await registerUser();
    const invoiceId = await makeOverdue(agent);

    const res = await agent.post('/payments/stripe/checkout').send({ invoiceId });

    expect(res.status).toBe(200);
  });

  it('still renders a PDF', async () => {
    const { agent } = await registerUser();
    const invoiceId = await makeOverdue(agent);

    const res = await agent.get(`/invoices/${invoiceId}/pdf`);

    expect(res.status).toBe(200);
  });
});

describe('markOverdueInvoices (scheduled sweep)', () => {
  it('transitions invoices across all users when unscoped', async () => {
    // The cron script relies on this: nobody has to log in for the sweep to run.
    const userA = await registerUser();
    const userB = await registerUser();
    const a = await createSentInvoice(userA.agent);
    const b = await createSentInvoice(userB.agent);
    await setDueDate(a.invoiceId, '-1 day');
    await setDueDate(b.invoiceId, '-1 day');

    const { markOverdueInvoices } = await import('../../src/services/invoice.service.js');
    const count = await markOverdueInvoices();

    expect(count).toBe(2);
    expect(await statusOf(a.invoiceId)).toBe('OVERDUE');
    expect(await statusOf(b.invoiceId)).toBe('OVERDUE');
  });

  it('is idempotent — a second sweep changes nothing', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createSentInvoice(agent);
    await setDueDate(invoiceId, '-1 day');

    const { markOverdueInvoices } = await import('../../src/services/invoice.service.js');
    expect(await markOverdueInvoices()).toBe(1);
    expect(await markOverdueInvoices()).toBe(0);

    expect(await statusOf(invoiceId)).toBe('OVERDUE');
  });

  it('reports zero when nothing is due', async () => {
    const { agent } = await registerUser();
    await createSentInvoice(agent); // due in the future

    const { markOverdueInvoices } = await import('../../src/services/invoice.service.js');

    expect(await markOverdueInvoices()).toBe(0);
  });
});
