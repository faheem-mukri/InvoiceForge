import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const logger = require('../../src/utils/logger.js');
const envModule = require('../../src/utils/env.js');
const emailModule = require('../../src/utils/email.js');
const rateLimitModule = require('../../src/middleware/rateLimit.js');
const emailQueueModule = require('../../src/queues/emailQueue.js');
const guestController = require('../../src/controllers/guest.controller.js');

const { sanitizeValue } = logger;
const { validateEnv } = envModule;
const { escapeHtml, buildInvoiceEmailContent } = emailModule;
const rateLimit = rateLimitModule;
const { registerRedisStore } = rateLimitModule;
const { enqueueInvoiceEmail, enqueuePaymentNotifications } = emailQueueModule;
const { createGuestInvoice } = guestController;

function makeMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('logger.sanitizeValue', () => {
  it('redacts sensitive keys, Bearer headers, and enc:v1 ciphertexts', () => {
    const clean = sanitizeValue({
      userId: 'u-1',
      password: 'plain-password',
      razorpay_key_secret: 'rzp_live_secret',
      header: 'Bearer super-secret-jwt',
      nested: {
        ciphertext: 'enc:v1:abc:def:ghi',
        ok: 'hello',
      },
    });

    expect(clean.userId).toBe('u-1');
    expect(clean.password).toBe('[REDACTED]');
    expect(clean.razorpay_key_secret).toBe('[REDACTED]');
    expect(clean.header).toBe('Bearer [REDACTED]');
    expect(clean.nested.ciphertext).toBe('[REDACTED_CIPHERTEXT]');
    expect(clean.nested.ok).toBe('hello');
  });

  it('extracts name, message, and code from Error instances without stack dumps', () => {
    const err = new Error('Boom');
    err.code = 'EBAD';
    const clean = sanitizeValue({ err });
    expect(clean.err).toEqual({ name: 'Error', message: 'Boom', code: 'EBAD' });
  });
});

describe('env.validateEnv', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    process.env = { ...saved };
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it('throws in production when required secrets are missing', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.DATABASE_URL;
    expect(() => validateEnv()).toThrow(/Missing required production environment variables/);
  });

  it('throws in production if JWT access and refresh secrets match', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://db';
    process.env.JWT_ACCESS_SECRET = 'same-secret';
    process.env.JWT_REFRESH_SECRET = 'same-secret';
    process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef';
    expect(() => validateEnv()).toThrow(/must be distinct/);
  });

  it('passes in production when distinct secrets and valid key exist', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://db';
    process.env.JWT_ACCESS_SECRET = 'access-secret-1';
    process.env.JWT_REFRESH_SECRET = 'refresh-secret-2';
    process.env.ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef';
    expect(() => validateEnv()).not.toThrow();
  });
});

describe('email HTML escaping & safe URL handling', () => {
  it('escapes HTML meta-characters and neutralizes unsafe href links', () => {
    expect(escapeHtml('<script>alert(1)</script> & "x"')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;'
    );

    const content = buildInvoiceEmailContent({
      invoice: {
        invoice_number: 'INV-100',
        client_name: '<img src=x onerror=alert(1)>',
        client_email: 'client@example.com',
        currency: 'USD',
        total_amount: 1000,
      },
      business: { business_name: '<b>Acme & Co</b>' },
      portalUrl: 'javascript:alert(1)',
      onlineOptions: {
        upiId: 'acme@upi',
        customPaymentLink: 'javascript:evil()',
      },
    });

    expect(content.html).not.toContain('<script>');
    expect(content.html).not.toContain('<img src=x');
    expect(content.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(content.html).toContain('&lt;b&gt;Acme &amp; Co&lt;/b&gt;');
    expect(content.html).not.toContain('javascript:alert(1)');
    expect(content.html).not.toContain('javascript:evil()');
    expect(content.html).not.toContain('/pay/');
  });
});

describe('rateLimit middleware', () => {
  afterEach(() => {
    registerRedisStore(null);
  });

  it('enforces local fixed window and returns 429 with Retry-After once exceeded', async () => {
    const limiter = rateLimit({
      windowMs: 60_000,
      max: 2,
      prefix: 'test-local',
      skip: () => false,
    });

    for (let i = 0; i < 2; i++) {
      let calledNext = false;
      const req = { ip: '1.2.3.4', headers: {} };
      const res = makeMockRes();
      await limiter(req, res, () => {
        calledNext = true;
      });
      expect(calledNext).toBe(true);
    }

    let thirdNext = false;
    const res3 = makeMockRes();
    await limiter({ ip: '1.2.3.4', headers: {} }, res3, () => {
      thirdNext = true;
    });
    expect(thirdNext).toBe(false);
    expect(res3.statusCode).toBe(429);
    expect(res3.body.error.code).toBe('RATE_LIMITED');
    expect(Number(res3.headers['Retry-After'])).toBeGreaterThanOrEqual(1);
  });

  it('uses registered Redis client when ready and falls back cleanly on Redis failure', async () => {
    let counts = 0;
    registerRedisStore(() => ({
      status: 'ready',
      async incr() {
        counts += 1;
        return counts;
      },
      async pexpire() {},
      async pttl() {
        return 12_000;
      },
    }));

    const limiter = rateLimit({
      windowMs: 60_000,
      max: 1,
      prefix: 'test-redis',
      skip: () => false,
    });

    const res1 = makeMockRes();
    let passed1 = false;
    await limiter({ ip: '5.5.5.5', headers: {} }, res1, () => {
      passed1 = true;
    });
    expect(passed1).toBe(true);

    const res2 = makeMockRes();
    await limiter({ ip: '5.5.5.5', headers: {} }, res2, () => {});
    expect(res2.statusCode).toBe(429);
    expect(res2.headers['Retry-After']).toBe('12');

    // Simulate Redis error -> falls back to local store instead of throwing 500
    registerRedisStore(() => ({
      status: 'ready',
      async incr() {
        throw new Error('ECONNRESET');
      },
    }));
    const res3 = makeMockRes();
    let passed3 = false;
    await limiter({ ip: '9.9.9.9', headers: {} }, res3, () => {
      passed3 = true;
    });
    expect(passed3).toBe(true);
  });
});

describe('emailQueue inline fallback', () => {
  it('runs inline fallback immediately when Redis is inactive (test env)', async () => {
    const emailRes = await enqueueInvoiceEmail(
      { userId: 'u1', invoiceId: 'inv1' },
      async () => ({ emailed: true, emailReason: null })
    );
    expect(emailRes).toEqual({ emailed: true, emailReason: null });

    let notifRan = false;
    await enqueuePaymentNotifications(
      { invoiceId: 'inv1', userId: 'u1' },
      async () => {
        notifRan = true;
      }
    );
    expect(notifRan).toBe(true);
  });
});

describe('guest.controller strict validation bounds', () => {
  it('rejects empty items arrays, >100 items, and non-integer minor amounts', async () => {
    const resEmpty = makeMockRes();
    await createGuestInvoice(
      { body: { client_name: 'Alice', currency: 'USD', items: [] } },
      resEmpty
    );
    expect(resEmpty.statusCode).toBe(400);
    expect(resEmpty.body.error.code).toBe('INVALID_ITEMS');

    const tooMany = Array.from({ length: 101 }, () => ({
      description: 'Work',
      quantity: 1,
      unit_price: 100,
    }));
    const resMany = makeMockRes();
    await createGuestInvoice(
      { body: { client_name: 'Alice', currency: 'USD', items: tooMany } },
      resMany
    );
    expect(resMany.statusCode).toBe(400);
    expect(resMany.body.error.code).toBe('INVALID_ITEMS');

    const resFloat = makeMockRes();
    await createGuestInvoice(
      {
        body: {
          client_name: 'Alice',
          currency: 'USD',
          items: [{ description: 'Work', quantity: 1, unit_price: 10.5 }],
        },
      },
      resFloat
    );
    expect(resFloat.statusCode).toBe(400);
  });
});
