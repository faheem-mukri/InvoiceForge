import { describe, it, expect } from 'vitest';
import { client, registerUser, createSentInvoice } from '../helpers/api.js';
import { getPool } from '../helpers/testDb.js';
import stripeMock, { __calls, failNext } from '../mocks/stripe.mock.js';

/**
 * Stripe Connect is what makes this multi-tenant: charges are created on the
 * business's own connected account so the money lands in their balance rather
 * than the platform's. These tests cover onboarding, status refresh, and the
 * refusal to take online payments before an account is connected — the case
 * where funds would otherwise be routed to the wrong party.
 */
const settingsRow = async (userId) => {
  const { rows } = await getPool().query(
    `SELECT stripe_account_id, stripe_connection_status, stripe_enabled
     FROM payment_settings WHERE user_id = $1`,
    [userId]
  );
  return rows[0];
};

describe('POST /payment-settings/stripe/connect', () => {
  it('creates a connected account and returns an onboarding link', async () => {
    // Arrange
    const { agent } = await registerUser();

    // Act
    const res = await agent.post('/payment-settings/stripe/connect');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data.url).toMatch(/^https:\/\/connect\.stripe\.test\//);
    expect(stripeMock.accounts.create).toHaveBeenCalledTimes(1);
    expect(stripeMock.accountLinks.create).toHaveBeenCalledTimes(1);
  });

  it('stores the connected account id against the user', async () => {
    const { agent, userId } = await registerUser();

    await agent.post('/payment-settings/stripe/connect');

    const row = await settingsRow(userId);
    expect(row.stripe_account_id).toMatch(/^acct_/);
  });

  it('sends the customer back to our settings page after onboarding', async () => {
    const { agent } = await registerUser();

    await agent.post('/payment-settings/stripe/connect');

    const { params } = __calls.accountLinks[0];
    expect(params.return_url).toContain('/settings');
    expect(params.refresh_url).toContain('/settings');
    expect(params.type).toBe('account_onboarding');
  });

  it('reuses the existing account instead of creating a second one', async () => {
    // Creating duplicate accounts would split a business's payouts.
    const { agent, userId } = await registerUser();
    await agent.post('/payment-settings/stripe/connect');
    const first = await settingsRow(userId);

    await agent.post('/payment-settings/stripe/connect');

    expect(await settingsRow(userId)).toMatchObject({
      stripe_account_id: first.stripe_account_id,
    });
    expect(stripeMock.accounts.create).toHaveBeenCalledTimes(1);
  });

  it('reports a clear error when Connect is not enabled on the platform account', async () => {
    // A fresh Stripe account has Connect switched off, which is a
    // configuration problem the user can act on — not a server fault.
    const { agent } = await registerUser();
    failNext(new Error('Connect is not enabled'));

    const res = await agent.post('/payment-settings/stripe/connect');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('STRIPE_CONNECT_UNAVAILABLE');
    expect(res.body.error.message).toMatch(/connect/i);
  });

  it('requires authentication', async () => {
    const res = await client().post('/payment-settings/stripe/connect');

    expect(res.status).toBe(401);
  });
});

describe('GET /payment-settings/stripe/status', () => {
  it('reports not connected before onboarding has started', async () => {
    const { agent } = await registerUser();

    const res = await agent.get('/payment-settings/stripe/status');

    expect(res.status).toBe(200);
    expect(res.body.data.stripe_connection_status).not.toBe('CONNECTED');
  });

  it('promotes the account to CONNECTED once Stripe reports charges enabled', async () => {
    const { agent, userId } = await registerUser();
    await agent.post('/payment-settings/stripe/connect');

    const res = await agent.get('/payment-settings/stripe/status');

    expect(res.status).toBe(200);
    expect(stripeMock.accounts.retrieve).toHaveBeenCalled();
    expect((await settingsRow(userId)).stripe_connection_status).toBe('CONNECTED');
  });

  it('does not contact Stripe when there is no account yet', async () => {
    const { agent } = await registerUser();

    await agent.get('/payment-settings/stripe/status');

    expect(stripeMock.accounts.retrieve).not.toHaveBeenCalled();
  });

  it('requires authentication', async () => {
    const res = await client().get('/payment-settings/stripe/status');

    expect(res.status).toBe(401);
  });
});

describe('public checkout is disabled for invoice privacy', () => {
  it('returns 404 on public checkout even when Stripe is connected', async () => {
    const { agent } = await registerUser();
    await agent.post('/payment-settings/stripe/connect');
    await agent.get('/payment-settings/stripe/status');
    await agent.put('/payment-settings').send({ stripe_enabled: true });
    const { invoiceId } = await createSentInvoice(agent);

    const res = await client().post(`/public/invoices/${invoiceId}/checkout`);

    expect(res.status).toBe(404);
    expect(stripeMock.checkout.sessions.create).not.toHaveBeenCalled();
  });
});

describe('PUT /payment-settings', () => {
  it('cannot be used to fake a Stripe connection', async () => {
    // Connection status is derived from Stripe, never from client input —
    // otherwise a user could enable online payments with no account behind it.
    const { agent, userId } = await registerUser();

    await agent.put('/payment-settings').send({
      stripe_connection_status: 'CONNECTED',
      stripe_account_id: 'acct_attacker_supplied',
    });

    const row = await settingsRow(userId);
    expect(row.stripe_account_id).not.toBe('acct_attacker_supplied');
    expect(row.stripe_connection_status).not.toBe('CONNECTED');
  });
});
