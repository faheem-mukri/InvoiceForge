import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import request from 'supertest';
import express from 'express';

const require = createRequire(import.meta.url);
const pool = require('../../src/db.js');
const stripe = require('../../src/payments/stripe.js');
const paypalModule = require('../../src/payments/paypal.js');
const paymentSettingsSvc = require('../../src/services/paymentSettings.service.js');
const paymentSvc = require('../../src/services/payment.service.js');
const webhookRoutes = require('../../src/routes/webhook.routes.js');

function buildApp() {
  const app = express();
  app.use('/webhooks', webhookRoutes);
  return app;
}

describe('Payment webhook routes (/webhooks/stripe, /webhooks/razorpay, /webhooks/paypal)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    stripe.__resetTestClient();
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_stripe';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test_rzp';
    process.env.PAYPAL_WEBHOOK_ID = 'WH_TEST_PAYPAL';
  });

  afterEach(() => {
    stripe.__resetTestClient();
  });

  it('POST /webhooks/stripe handles checkout.session.completed, payment_intent.payment_failed, charge.refunded, and account.updated', async () => {
    const settleSpy = vi.spyOn(paymentSvc, 'settleOnlinePayment').mockResolvedValue({ settled: true });
    const failSpy = vi.spyOn(paymentSvc, 'recordFailedOnlinePayment').mockResolvedValue({ updated: true });
    const refundSpy = vi.spyOn(paymentSvc, 'recordRefundedOnlinePayment').mockResolvedValue({ recorded: true });
    const poolSpy = vi.spyOn(pool, 'query').mockResolvedValue({ rows: [], rowCount: 1 });

    const constructSpy = vi.fn();
    stripe.__setTestClient({ webhooks: { constructEvent: constructSpy } });
    const app = buildApp();

    // 1. Checkout completed
    constructSpy.mockReturnValueOnce({
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_1', payment_intent: 'pi_1', metadata: { invoiceId: 'inv_1' } } },
    });
    const res1 = await request(app)
      .post('/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=sig')
      .set('Content-Type', 'application/json')
      .send(Buffer.from(JSON.stringify({ id: 'evt_1' })));
    expect(res1.status).toBe(200);
    expect(settleSpy).toHaveBeenCalledWith('inv_1', {
      provider: 'STRIPE',
      method: 'ONLINE',
      providerPaymentId: 'pi_1',
    });

    // 2. Payment failed
    constructSpy.mockReturnValueOnce({
      type: 'payment_intent.payment_failed',
      data: {
        object: {
          id: 'pi_2',
          metadata: { invoiceId: 'inv_2' },
          last_payment_error: { message: 'Card declined' },
        },
      },
    });
    const res2 = await request(app)
      .post('/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=sig')
      .set('Content-Type', 'application/json')
      .send(Buffer.from('{}'));
    expect(res2.status).toBe(200);
    expect(failSpy).toHaveBeenCalledWith('inv_2', {
      provider: 'STRIPE',
      method: 'ONLINE',
      providerPaymentId: 'pi_2',
      reason: 'Card declined',
    });

    // 3. Charge refunded
    constructSpy.mockReturnValueOnce({
      type: 'charge.refunded',
      data: { object: { id: 'ch_1', payment_intent: 'pi_3', amount_refunded: 5000, metadata: { invoiceId: 'inv_3' } } },
    });
    const res3 = await request(app)
      .post('/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=sig')
      .set('Content-Type', 'application/json')
      .send(Buffer.from('{}'));
    expect(res3.status).toBe(200);
    expect(refundSpy).toHaveBeenCalledWith('inv_3', {
      provider: 'STRIPE',
      providerPaymentId: 'pi_3',
      refundId: 'ch_1',
      amountRefunded: 5000,
    });

    // 4. Connected account updated
    constructSpy.mockReturnValueOnce({
      type: 'account.updated',
      data: { object: { id: 'acct_123', charges_enabled: true, details_submitted: true } },
    });
    const res4 = await request(app)
      .post('/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=sig')
      .set('Content-Type', 'application/json')
      .send(Buffer.from('{}'));
    expect(res4.status).toBe(200);
    expect(poolSpy).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE payment_settings'),
      ['acct_123', 'CONNECTED']
    );

    // 5. Invalid signature returns 400
    constructSpy.mockImplementationOnce(() => {
      throw new Error('Bad sig');
    });
    const resBad = await request(app)
      .post('/webhooks/stripe')
      .set('stripe-signature', 'bad')
      .set('Content-Type', 'application/json')
      .send(Buffer.from('{}'));
    expect(resBad.status).toBe(400);
  });

  it('POST /webhooks/razorpay verifies HMAC signature and handles payment_link.paid, payment.failed, and refund.processed', async () => {
    vi.spyOn(pool, 'query').mockResolvedValue({ rows: [{ user_id: 'u_1' }], rowCount: 1 });
    vi.spyOn(paymentSettingsSvc, 'getRawPaymentSettings').mockResolvedValue({});
    vi.spyOn(paymentSettingsSvc, 'decryptGatewaySecrets').mockReturnValue({
      razorpayWebhookSecret: 'whsec_test_rzp',
    });
    const settleSpy = vi.spyOn(paymentSvc, 'settleOnlinePayment').mockResolvedValue({ settled: true });
    const failSpy = vi.spyOn(paymentSvc, 'recordFailedOnlinePayment').mockResolvedValue({ updated: true });
    const refundSpy = vi.spyOn(paymentSvc, 'recordRefundedOnlinePayment').mockResolvedValue({ recorded: true });

    const app = buildApp();

    const sign = (bodyStr) =>
      crypto.createHmac('sha256', 'whsec_test_rzp').update(bodyStr).digest('hex');

    // 1. payment_link.paid
    const paidPayload = JSON.stringify({
      event: 'payment_link.paid',
      payload: {
        payment_link: { entity: { id: 'plink_1', notes: { invoiceId: 'inv_r1' } } },
        payment: { entity: { id: 'pay_r1' } },
      },
    });
    const r1 = await request(app)
      .post('/webhooks/razorpay')
      .set('x-razorpay-signature', sign(paidPayload))
      .set('Content-Type', 'application/json')
      .send(paidPayload);
    expect(r1.status).toBe(200);
    expect(settleSpy).toHaveBeenCalledWith('inv_r1', {
      provider: 'RAZORPAY',
      method: 'RAZORPAY',
      providerPaymentId: 'pay_r1',
    });

    // 2. payment.failed
    const failPayload = JSON.stringify({
      event: 'payment.failed',
      payload: {
        payment: { entity: { id: 'pay_r2', error_description: 'UPI timeout', notes: { invoiceId: 'inv_r2' } } },
      },
    });
    const r2 = await request(app)
      .post('/webhooks/razorpay')
      .set('x-razorpay-signature', sign(failPayload))
      .set('Content-Type', 'application/json')
      .send(failPayload);
    expect(r2.status).toBe(200);
    expect(failSpy).toHaveBeenCalledWith('inv_r2', {
      provider: 'RAZORPAY',
      method: 'RAZORPAY',
      providerPaymentId: 'pay_r2',
      reason: 'UPI timeout',
    });

    // 3. refund.processed
    const refundPayload = JSON.stringify({
      event: 'refund.processed',
      payload: {
        refund: { entity: { id: 'rfnd_1', payment_id: 'pay_r3', amount: 2500, notes: { invoiceId: 'inv_r3' } } },
      },
    });
    const r3 = await request(app)
      .post('/webhooks/razorpay')
      .set('x-razorpay-signature', sign(refundPayload))
      .set('Content-Type', 'application/json')
      .send(refundPayload);
    expect(r3.status).toBe(200);
    expect(refundSpy).toHaveBeenCalledWith('inv_r3', {
      provider: 'RAZORPAY',
      providerPaymentId: 'pay_r3',
      refundId: 'rfnd_1',
      amountRefunded: 2500,
    });

    // 4. Invalid signature rejected with 400
    const rBad = await request(app)
      .post('/webhooks/razorpay')
      .set('x-razorpay-signature', '0000')
      .set('Content-Type', 'application/json')
      .send(paidPayload);
    expect(rBad.status).toBe(400);
  });

  it('POST /webhooks/paypal verifies signature and handles COMPLETED, DENIED, and REFUNDED events', async () => {
    vi.spyOn(pool, 'query').mockResolvedValue({ rows: [{ user_id: 'u_1' }], rowCount: 1 });
    vi.spyOn(paymentSettingsSvc, 'getRawPaymentSettings').mockResolvedValue({});
    vi.spyOn(paymentSettingsSvc, 'decryptGatewaySecrets').mockReturnValue({
      paypalClientId: 'pp_cid',
      paypalClientSecret: 'pp_sec',
      paypalMode: 'sandbox',
      paypalWebhookId: 'WH_TEST_PAYPAL',
    });
    const verifySpy = vi.spyOn(paypalModule, 'verifyPayPalWebhookSignature').mockResolvedValue(true);
    const settleSpy = vi.spyOn(paymentSvc, 'settleOnlinePayment').mockResolvedValue({ settled: true });
    const failSpy = vi.spyOn(paymentSvc, 'recordFailedOnlinePayment').mockResolvedValue({ updated: true });
    const refundSpy = vi.spyOn(paymentSvc, 'recordRefundedOnlinePayment').mockResolvedValue({ recorded: true });

    const app = buildApp();

    // 1. PAYMENT.CAPTURE.COMPLETED
    const p1 = await request(app)
      .post('/webhooks/paypal')
      .send({
        event_type: 'PAYMENT.CAPTURE.COMPLETED',
        resource: { id: 'cap_1', custom_id: 'inv_p1' },
      });
    expect(p1.status).toBe(200);
    expect(settleSpy).toHaveBeenCalledWith('inv_p1', {
      provider: 'PAYPAL',
      method: 'PAYPAL',
      providerPaymentId: 'cap_1',
    });

    // 2. PAYMENT.CAPTURE.DENIED
    const p2 = await request(app)
      .post('/webhooks/paypal')
      .send({
        event_type: 'PAYMENT.CAPTURE.DENIED',
        resource: { id: 'cap_2', custom_id: 'inv_p2', status_details: { reason: 'DECLINED' } },
      });
    expect(p2.status).toBe(200);
    expect(failSpy).toHaveBeenCalledWith('inv_p2', {
      provider: 'PAYPAL',
      method: 'PAYPAL',
      providerPaymentId: 'cap_2',
      reason: 'DECLINED',
    });

    // 3. PAYMENT.CAPTURE.REFUNDED
    const p3 = await request(app)
      .post('/webhooks/paypal')
      .send({
        event_type: 'PAYMENT.CAPTURE.REFUNDED',
        resource: { id: 'ref_p1', custom_id: 'inv_p3', amount: { value: '100.00' } },
      });
    expect(p3.status).toBe(200);
    expect(refundSpy).toHaveBeenCalledWith('inv_p3', {
      provider: 'PAYPAL',
      providerPaymentId: 'ref_p1',
      refundId: 'ref_p1',
      amountRefunded: '100.00',
    });

    // 4. Failed signature verification returns 400
    verifySpy.mockResolvedValueOnce(false);
    const pBad = await request(app)
      .post('/webhooks/paypal')
      .send({
        event_type: 'PAYMENT.CAPTURE.COMPLETED',
        resource: { id: 'cap_bad', custom_id: 'inv_p4' },
      });
    expect(pBad.status).toBe(400);
  });
});
