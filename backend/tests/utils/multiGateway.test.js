import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const { encrypt } = require('../../src/utils/crypto.js');
const {
  sanitizePaymentSettings,
  decryptGatewaySecrets,
  resolveOnlineGateways,
} = require('../../src/services/paymentSettings.service.js');
const {
  verifyRazorpayCallbackSignature,
  verifyRazorpayWebhookSignature,
} = require('../../src/payments/razorpay.js');
const { buildInvoiceEmailContent } = require('../../src/utils/email.js');

describe('payment settings secret sanitization & decryption', () => {
  it('strips raw gateway secrets from API output and sets safe boolean flags', () => {
    const raw = {
      id: 'ps_1',
      stripe_account_id: 'acct_123',
      stripe_connection_status: 'CONNECTED',
      razorpay_key_id: 'rzp_test_abc',
      razorpay_key_secret: encrypt('rzp_secret_xyz'),
      razorpay_webhook_secret: encrypt('whsec_rzp'),
      razorpay_connection_status: 'CONNECTED',
      paypal_client_id: 'pp_client_abc',
      paypal_client_secret: encrypt('pp_secret_xyz'),
      paypal_webhook_id: null,
      paypal_mode: 'sandbox',
      paypal_connection_status: 'CONNECTED',
      wise_api_token: encrypt('wise_tok_123'),
      wise_connection_status: 'CONNECTED',
    };

    const safe = sanitizePaymentSettings(raw);
    expect(safe.razorpay_key_secret).toBeUndefined();
    expect(safe.razorpay_webhook_secret).toBeUndefined();
    expect(safe.paypal_client_secret).toBeUndefined();
    expect(safe.wise_api_token).toBeUndefined();
    expect(JSON.stringify(safe)).not.toContain('enc:v1:');
    expect(safe.has_razorpay_secret).toBe(true);
    expect(safe.has_razorpay_webhook_secret).toBe(true);
    expect(safe.has_paypal_secret).toBe(true);
    expect(safe.has_paypal_webhook_id).toBe(false);
    expect(safe.has_wise_api_token).toBe(true);

    const decrypted = decryptGatewaySecrets(raw);
    expect(decrypted.razorpayKeySecret).toBe('rzp_secret_xyz');
    expect(decrypted.razorpayWebhookSecret).toBe('whsec_rzp');
    expect(decrypted.paypalClientSecret).toBe('pp_secret_xyz');
    expect(decrypted.wiseApiToken).toBe('wise_tok_123');
  });
});

describe('resolveOnlineGateways', () => {
  it('resolves connected gateways and honors portal_default_gateway priority', () => {
    const settings = {
      stripe_enabled: true,
      stripe_connection_status: 'CONNECTED',
      stripe_account_id: 'acct_123',
      razorpay_enabled: true,
      razorpay_connection_status: 'CONNECTED',
      razorpay_key_id: 'rzp_live_123',
      paypal_enabled: true,
      paypal_connection_status: 'CONNECTED',
      paypal_client_id: 'pp_123',
      portal_default_gateway: 'RAZORPAY',
    };

    const resolved = resolveOnlineGateways(settings);
    expect(resolved.defaultGateway).toBe('RAZORPAY');
    expect(resolved.gateways.map((g) => g.id)).toEqual(['ONLINE', 'RAZORPAY', 'PAYPAL']);
    expect(resolved.gateways.find((g) => g.id === 'RAZORPAY').isDefault).toBe(true);
    expect(resolved.gateways.find((g) => g.id === 'ONLINE').isDefault).toBe(false);
  });

  it('falls back to default_method when portal_default_gateway is unset', () => {
    const settings = {
      stripe_enabled: true,
      stripe_connection_status: 'CONNECTED',
      stripe_account_id: 'acct_123',
      razorpay_enabled: true,
      razorpay_payment_link: 'https://rzp.io/l/test',
      default_method: 'ONLINE',
    };

    const resolved = resolveOnlineGateways(settings);
    expect(resolved.defaultGateway).toBe('ONLINE');
    expect(resolved.gateways.find((g) => g.id === 'RAZORPAY').mode).toBe('link');
  });
});

describe('Razorpay HMAC signatures', () => {
  it('verifies valid callback signatures and rejects tampered inputs', () => {
    const secret = 'rzp_test_secret_123';
    const payload = 'plink_1|ref_1|paid|pay_1';
    const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    expect(
      verifyRazorpayCallbackSignature({
        paymentLinkId: 'plink_1',
        referenceId: 'ref_1',
        paymentLinkStatus: 'paid',
        paymentId: 'pay_1',
        signature: validSig,
        keySecret: secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayCallbackSignature({
        paymentLinkId: 'plink_1',
        referenceId: 'ref_1',
        paymentLinkStatus: 'paid',
        paymentId: 'pay_tampered',
        signature: validSig,
        keySecret: secret,
      })
    ).toBe(false);
  });

  it('verifies Razorpay webhook HMAC signatures over raw payloads', () => {
    const webhookSecret = 'whsec_test';
    const body = Buffer.from(JSON.stringify({ event: 'payment_link.paid' }), 'utf8');
    const sig = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');

    expect(verifyRazorpayWebhookSignature(body, sig, webhookSecret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(body, 'bad_sig', webhookSecret)).toBe(false);
  });
});

describe('UPI invoice email without public invoice links', () => {
  it('includes UPI instructions and PDF notice with zero public invoice or portal URLs', () => {
    const content = buildInvoiceEmailContent({
      invoice: {
        id: 'inv-uuid-1',
        invoice_number: 'INV-0099',
        total_amount: 150000,
        currency: 'INR',
        client_name: 'Asha',
        payment_method: 'UPI',
        payment_details: { upi_id: 'asha@okicici', upi_merchant_name: 'Studio' },
      },
      business: { business_name: 'Studio' },
    });

    expect(content.html).toContain('UPI ID: asha@okicici');
    expect(content.html).toContain('attached PDF');
    expect(content.html).not.toContain('/pay/inv-uuid-1');
    expect(content.html).not.toContain('/public/invoices/');
  });
});
