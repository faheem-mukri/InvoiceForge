import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pool = require('../../src/db.js');
const { encrypt } = require('../../src/utils/crypto.js');
const reminderService = require('../../src/services/reminder.service.js');
const opsService = require('../../src/services/ops.service.js');
const recurringService = require('../../src/services/recurring.service.js');
const paymentSettingsService = require('../../src/services/paymentSettings.service.js');
const paymentService = require('../../src/services/payment.service.js');
const wisePayment = require('../../src/payments/wise.js');

const originalFetch = globalThis.fetch;

describe('backend services unit coverage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  describe('reminder.service', () => {
    it('queries due and overdue reminder candidates via findInvoicesNeedingReminder', async () => {
      const executor = {
        query: vi.fn().mockResolvedValue({
          rows: [{ id: 'inv_1', invoice_number: 'INV-101', client_email: 'c@example.com' }],
        }),
      };

      const rows = await reminderService.findInvoicesNeedingReminder(executor, 5);
      expect(rows).toHaveLength(1);
      expect(executor.query).toHaveBeenCalledWith(expect.stringContaining('audit_log'), [5]);
    });

    it('processes scheduled reminders cleanly when zero candidates match', async () => {
      const querySpy = vi
        .spyOn(pool, 'query')
        .mockResolvedValueOnce({ rowCount: 2, rows: [] }) // markOverdueInvoices
        .mockResolvedValueOnce({ rows: [] }); // findInvoicesNeedingReminder

      const result = await reminderService.processScheduledReminders({ cooldownDays: 7 });
      expect(querySpy).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ overdueUpdated: 2, scanned: 0, sent: 0, failed: 0 });
    });

    it('tallies failures when reminding a candidate rejects', async () => {
      vi.spyOn(pool, 'query')
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({
          rows: [{ id: 'inv_missing', user_id: 'user_1', invoice_number: 'INV-9' }],
        })
        .mockRejectedValueOnce(new Error('DB read failed'));

      const result = await reminderService.processScheduledReminders();
      expect(result).toEqual({ overdueUpdated: 0, scanned: 1, sent: 0, failed: 1 });
    });
  });

  describe('ops.service', () => {
    it('lists users with search filtering and pagination metadata', async () => {
      const querySpy = vi
        .spyOn(pool, 'query')
        .mockResolvedValueOnce({ rows: [{ id: 'u1', email: 'alex@example.com', invoice_count: 3 }] })
        .mockResolvedValueOnce({ rows: [{ count: '25' }] });

      const out = await opsService.listUsers({ q: 'alex', page: 2, limit: 10 });
      expect(querySpy).toHaveBeenCalledTimes(2);
      expect(out.users).toHaveLength(1);
      expect(out.pagination).toEqual({
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
        hasNextPage: true,
        hasPrevPage: true,
      });
    });

    it('lists audit logs with entity filter and ignores unsupported entityType', async () => {
      const querySpy = vi
        .spyOn(pool, 'query')
        .mockResolvedValueOnce({ rows: [{ id: 'a1', entity_type: 'INVOICE' }] })
        .mockResolvedValueOnce({ rows: [{ count: '1' }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ count: '0' }] });

      const filtered = await opsService.listAuditLogs({ entityType: 'INVOICE', page: 1, limit: 25 });
      expect(filtered.logs).toHaveLength(1);
      expect(querySpy.mock.calls[0][1]).toEqual(['INVOICE', 25, 0]);

      const unfiltered = await opsService.listAuditLogs({ entityType: 'INVALID_TYPE' });
      expect(unfiltered.logs).toEqual([]);
      expect(querySpy.mock.calls[2][1]).toEqual([25, 0]);
    });

    it('builds getMonitoringSnapshot on healthy DB and handles DB probe failure cleanly', async () => {
      vi.spyOn(pool, 'query').mockImplementation((sql) => {
        if (sql.includes('pg_database_size')) {
          return Promise.resolve({ rows: [{ size_bytes: '4096', active_connections: 3 }] });
        }
        if (sql.includes('COUNT(*) AS total_users')) {
          return Promise.resolve({
            rows: [{ total_users: '4', active_users: '4', deleted_users: '0', active_30d: '2' }],
          });
        }
        if (sql.includes('GROUP BY status') && sql.includes('FROM invoices')) {
          return Promise.resolve({ rows: [{ status: 'PAID', count: '5' }] });
        }
        return Promise.resolve({ rows: [] });
      });

      const healthy = await opsService.getMonitoringSnapshot();
      expect(healthy.database.ok).toBe(true);
      expect(healthy.database.sizeBytes).toBe(4096);
      expect(healthy.overview.invoices.PAID).toBe(5);

      vi.spyOn(pool, 'query').mockImplementation((sql) => {
        if (sql.includes('pg_database_size')) {
          return Promise.reject(new Error('pg unavailable'));
        }
        return Promise.resolve({ rows: [] });
      });

      const degraded = await opsService.getMonitoringSnapshot();
      expect(degraded.database.ok).toBe(false);
      expect(degraded.database.error).toBe('pg unavailable');
    });
  });

  describe('recurring.service CRUD & execution', () => {
    const validPayload = {
      title: 'Monthly Retainer',
      client_id: '11111111-1111-1111-1111-111111111111',
      frequency: 'MONTHLY',
      next_run_at: '2026-05-01',
      template_data: {
        items: [{ description: 'Retainer', quantity: 1, unit_price: 50000 }],
      },
    };

    it('lists, creates, updates, toggles, and soft-deletes recurring schedules', async () => {
      vi.spyOn(pool, 'query')
        .mockResolvedValueOnce({ rows: [{ id: 'rec_1', title: 'Monthly Retainer' }] }) // listRecurring
        .mockResolvedValueOnce({ rows: [] }) // createRecurring client missing
        .mockResolvedValueOnce({ rows: [{ id: validPayload.client_id }] }) // client exists
        .mockResolvedValueOnce({ rows: [{ id: 'rec_1', ...validPayload }] }) // insert
        .mockResolvedValueOnce({ rows: [] }) // updateRecurring missing
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'rec_1',
              client_id: validPayload.client_id,
              title: 'Monthly Retainer',
              frequency: 'MONTHLY',
              next_run_at: new Date('2026-05-01T00:00:00Z'),
              auto_send: false,
              is_active: true,
              template_data: validPayload.template_data,
            },
          ],
        }) // existing row for toggle
        .mockResolvedValueOnce({ rows: [{ id: 'rec_1', is_active: false, auto_send: true }] }) // toggle update
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'rec_1',
              client_id: validPayload.client_id,
              title: 'Monthly Retainer',
              frequency: 'MONTHLY',
              next_run_at: '2026-05-01',
              auto_send: false,
              is_active: true,
              template_data: validPayload.template_data,
            },
          ],
        }) // existing row for full update
        .mockResolvedValueOnce({ rows: [{ id: 'rec_1', frequency: 'QUARTERLY' }] }) // full update
        .mockResolvedValueOnce({ rows: [{ id: 'rec_1' }] }) // deleteRecurring ok
        .mockResolvedValueOnce({ rows: [] }); // deleteRecurring missing

      const listed = await recurringService.listRecurring('u1');
      expect(listed).toHaveLength(1);

      await expect(recurringService.createRecurring('u1', validPayload)).rejects.toThrow('CLIENT_NOT_FOUND');

      const created = await recurringService.createRecurring('u1', validPayload);
      expect(created.id).toBe('rec_1');

      await expect(recurringService.updateRecurring('u1', 'rec_missing', { is_active: false })).rejects.toThrow(
        'RECURRING_NOT_FOUND'
      );

      const toggled = await recurringService.updateRecurring('u1', 'rec_1', {
        is_active: false,
        auto_send: true,
      });
      expect(toggled.is_active).toBe(false);

      const updated = await recurringService.updateRecurring('u1', 'rec_1', { frequency: 'QUARTERLY' });
      expect(updated.frequency).toBe('QUARTERLY');

      const deleted = await recurringService.deleteRecurring('u1', 'rec_1');
      expect(deleted.id).toBe('rec_1');

      await expect(recurringService.deleteRecurring('u1', 'rec_1')).rejects.toThrow('RECURRING_NOT_FOUND');
    });

    it('handles processDueRecurring cleanly with no due rows and row-level errors', async () => {
      vi.spyOn(pool, 'query')
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [{ id: 'rec_fail', user_id: 'u1', frequency: 'MONTHLY', next_run_at: '2026-04-01' }],
        });

      const emptyRes = await recurringService.processDueRecurring('u1');
      expect(emptyRes).toEqual({ processed: 0, generated: 0, failed: 0, invoices: [] });

      vi.spyOn(pool, 'connect').mockRejectedValueOnce(new Error('tx failed'));
      const errRes = await recurringService.processDueRecurring();
      expect(errRes.processed).toBe(1);
      expect(errRes.failed).toBe(1);
    });
  });

  describe('multi-gateway settings & checkout services', () => {
    const baseSettingsRow = {
      user_id: 'u1',
      razorpay_key_id: null,
      razorpay_key_secret: null,
      razorpay_webhook_secret: null,
      razorpay_payment_link: null,
      razorpay_connection_status: 'NOT_CONNECTED',
      paypal_client_id: null,
      paypal_client_secret: null,
      paypal_webhook_id: null,
      paypal_mode: 'sandbox',
      paypal_email: null,
      paypal_link: null,
      paypal_connection_status: 'NOT_CONNECTED',
      wise_api_token: null,
      wise_profile_id: null,
      wise_connection_status: 'NOT_CONNECTED',
    };

    it('connects and disconnects Razorpay, PayPal, and Wise after credential checks', async () => {
      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('api.razorpay.com')) {
          return { ok: true, status: 200, text: async () => '{}' };
        }
        if (String(url).includes('paypal.com/v1/oauth2/token')) {
          return { ok: true, status: 200, json: async () => ({ access_token: 'pp_tok' }) };
        }
        if (String(url).includes('api.wise.com/v1/profiles')) {
          return {
            ok: true,
            status: 200,
            json: async () => ([{ id: 7788, type: 'business', details: { name: 'Northwind' } }]),
          };
        }
        return { ok: false, status: 500, json: async () => ({}) };
      });

      await expect(wisePayment.verifyWiseCredentials('')).rejects.toThrow('WISE_CREDENTIALS_REQUIRED');

      vi.spyOn(pool, 'query').mockImplementation((sql) => {
        if (sql.includes('SELECT * FROM payment_settings')) {
          return Promise.resolve({ rows: [baseSettingsRow] });
        }
        return Promise.resolve({
          rows: [
            {
              ...baseSettingsRow,
              razorpay_key_id: 'rzp_test_1',
              razorpay_connection_status: 'CONNECTED',
              paypal_client_id: 'pp_cid',
              paypal_connection_status: 'CONNECTED',
              wise_profile_id: '7788',
              wise_connection_status: 'CONNECTED',
            },
          ],
        });
      });

      await expect(paymentSettingsService.connectRazorpay('u1', {})).rejects.toThrow(
        'RAZORPAY_CREDENTIALS_REQUIRED'
      );
      await expect(
        paymentSettingsService.connectRazorpay('u1', {
          keyId: 'rzp_test_1',
          keySecret: 'sec_1',
          razorpayPaymentLink: 'javascript:alert(1)',
        })
      ).rejects.toThrow('INVALID_PAYMENT_URL');

      const rzpConnected = await paymentSettingsService.connectRazorpay('u1', {
        keyId: 'rzp_test_1',
        keySecret: 'sec_1',
        webhookSecret: 'whsec_1',
      });
      expect(rzpConnected.razorpay_connection_status).toBe('CONNECTED');
      expect(rzpConnected.razorpay_key_secret).toBeUndefined();

      const rzpDisconnected = await paymentSettingsService.disconnectRazorpay('u1');
      expect(rzpDisconnected).toBeTruthy();

      await expect(paymentSettingsService.connectPayPal('u1', {})).rejects.toThrow(
        'PAYPAL_CREDENTIALS_REQUIRED'
      );
      const ppConnected = await paymentSettingsService.connectPayPal('u1', {
        clientId: 'pp_cid',
        clientSecret: 'pp_sec',
        mode: 'sandbox',
      });
      expect(ppConnected.paypal_connection_status).toBe('CONNECTED');
      await paymentSettingsService.disconnectPayPal('u1');

      await expect(paymentSettingsService.connectWise('u1', {})).rejects.toThrow('WISE_CREDENTIALS_REQUIRED');
      const wiseConnected = await paymentSettingsService.connectWise('u1', { apiToken: 'wise_tok' });
      expect(wiseConnected.wise_connection_status).toBe('CONNECTED');
      await paymentSettingsService.disconnectWise('u1');
    });

    it('creates Razorpay/PayPal checkouts, falls back to static links, and logs failures/refunds', async () => {
      const sentInvoice = {
        id: 'inv_pay_1',
        user_id: 'u1',
        invoice_number: 'INV-501',
        status: 'SENT',
        total_amount: 15000,
        currency: 'USD',
        client_name: 'Kestrel',
        client_email: 'kestrel@example.com',
      };

      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('payment_links')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ id: 'plink_1', short_url: 'https://rzp.io/i/plink_1' }),
          };
        }
        if (String(url).includes('oauth2/token')) {
          return { ok: true, status: 200, json: async () => ({ access_token: 'pp_tok' }) };
        }
        if (String(url).includes('checkout/orders')) {
          return {
            ok: true,
            status: 201,
            json: async () => ({
              id: 'ORD_1',
              links: [{ rel: 'approve', href: 'https://paypal.com/checkoutnow?token=ORD_1' }],
            }),
          };
        }
        return { ok: false, status: 500, json: async () => ({}) };
      });

      const connectedSettings = {
        ...baseSettingsRow,
        razorpay_connection_status: 'CONNECTED',
        razorpay_key_id: 'rzp_test_1',
        razorpay_key_secret: encrypt('sec_1'),
        paypal_connection_status: 'CONNECTED',
        paypal_client_id: 'pp_cid',
        paypal_client_secret: encrypt('pp_sec'),
      };

      vi.spyOn(pool, 'query').mockImplementation((sql) => {
        if (sql.includes('FROM invoices WHERE id = $1 AND user_id = $2')) {
          return Promise.resolve({ rows: [sentInvoice] });
        }
        if (sql.includes('FROM payment_settings')) {
          return Promise.resolve({ rows: [connectedSettings] });
        }
        if (sql.includes('SELECT user_id FROM invoices')) {
          return Promise.resolve({ rows: [{ user_id: 'u1' }] });
        }
        return Promise.resolve({ rowCount: 1, rows: [{ user_id: 'u1' }] });
      });

      const rzp = await paymentService.createRazorpayCheckout('u1', 'inv_pay_1');
      expect(rzp).toEqual({
        url: 'https://rzp.io/i/plink_1',
        paymentLinkId: 'plink_1',
        autoUpdates: true,
      });

      const pp = await paymentService.createPayPalCheckout('u1', 'inv_pay_1');
      expect(pp).toEqual({
        url: 'https://paypal.com/checkoutnow?token=ORD_1',
        orderId: 'ORD_1',
        autoUpdates: true,
      });

      const failRes = await paymentService.recordFailedOnlinePayment('inv_pay_1', {
        provider: 'STRIPE',
        reason: 'declined',
      });
      expect(failRes.updated).toBe(true);
      expect(await paymentService.recordFailedOnlinePayment(null)).toEqual({ updated: false });

      await paymentService.resolveInvoiceIdByProviderPayment('pi_test_1');

      const refundRes = await paymentService.recordRefundedOnlinePayment('inv_pay_1', {
        provider: 'STRIPE',
        refundId: 're_1',
      });
      expect(refundRes.recorded).toBe(true);
      expect(await paymentService.recordRefundedOnlinePayment(null)).toEqual({ recorded: false });

      // Static link fallback when disconnected
      vi.spyOn(pool, 'query').mockImplementation((sql) => {
        if (sql.includes('FROM invoices WHERE id = $1 AND user_id = $2')) {
          return Promise.resolve({ rows: [sentInvoice] });
        }
        if (sql.includes('FROM payment_settings')) {
          return Promise.resolve({
            rows: [
              {
                ...baseSettingsRow,
                razorpay_enabled: true,
                razorpay_payment_link: 'https://razorpay.me/@northwind',
                paypal_enabled: true,
                paypal_link: 'https://paypal.me/northwind',
              },
            ],
          });
        }
        return Promise.resolve({ rowCount: 0, rows: [] });
      });

      const staticRzp = await paymentService.createRazorpayCheckout('u1', 'inv_pay_1');
      expect(staticRzp).toEqual({ url: 'https://razorpay.me/@northwind', autoUpdates: false });

      const staticPp = await paymentService.createPayPalCheckout('u1', 'inv_pay_1');
      expect(staticPp).toEqual({ url: 'https://paypal.me/northwind', autoUpdates: false });

      // Not connected error when disabled & no link
      vi.spyOn(pool, 'query').mockImplementation((sql) => {
        if (sql.includes('FROM invoices WHERE id = $1 AND user_id = $2')) {
          return Promise.resolve({ rows: [sentInvoice] });
        }
        return Promise.resolve({ rows: [baseSettingsRow] });
      });

      await expect(paymentService.createRazorpayCheckout('u1', 'inv_pay_1')).rejects.toThrow(
        'RAZORPAY_NOT_CONNECTED'
      );
      await expect(paymentService.createPayPalCheckout('u1', 'inv_pay_1')).rejects.toThrow(
        'PAYPAL_NOT_CONNECTED'
      );
    });
  });
});
