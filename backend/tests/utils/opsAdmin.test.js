import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const require = createRequire(import.meta.url);
const opsAuth = require('../../src/services/opsAuth.service.js');
const requireOpsAdmin = require('../../src/middleware/requireOpsAdmin.js');

const {
  isOpsConfigured,
  verifyOpsCredentials,
  signOpsToken,
  verifyOpsToken,
} = opsAuth;

function makeMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('opsAuth.service and requireOpsAdmin isolation', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    process.env = { ...saved };
    process.env.JWT_ACCESS_SECRET = 'user-access-secret';
    delete process.env.OPS_ADMIN_PASSWORD_HASH;
    delete process.env.OPS_ADMIN_PASSWORD;
    delete process.env.OPS_ADMIN_USERNAME;
    delete process.env.OPS_ADMIN_SECRET;
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it('fails closed when neither OPS_ADMIN_PASSWORD nor OPS_ADMIN_PASSWORD_HASH is configured', async () => {
    expect(isOpsConfigured()).toBe(false);
    await expect(verifyOpsCredentials('ops-admin', 'anything')).rejects.toThrow(
      'OPS_NOT_CONFIGURED'
    );

    const res = makeMockRes();
    let called = false;
    requireOpsAdmin({ cookies: {}, headers: {} }, res, () => {
      called = true;
    });
    expect(called).toBe(false);
    expect(res.statusCode).toBe(503);
    expect(res.body.error.code).toBe('OPS_NOT_CONFIGURED');
  });

  it('verifies bcrypt hashed server credentials and issues scope-isolated ops JWTs', async () => {
    process.env.OPS_ADMIN_USERNAME = 'sysops@invoiceforge.local';
    process.env.OPS_ADMIN_PASSWORD_HASH = await bcrypt.hash('StrongOpsPass!42', 4);
    process.env.OPS_ADMIN_SECRET = 'dedicated-ops-secret';

    expect(isOpsConfigured()).toBe(true);
    expect(await verifyOpsCredentials('SYSOPS@invoiceforge.local', 'StrongOpsPass!42')).toBe(
      'sysops@invoiceforge.local'
    );
    expect(await verifyOpsCredentials('sysops@invoiceforge.local', 'wrong-pass')).toBeNull();
    expect(await verifyOpsCredentials('other-user', 'StrongOpsPass!42')).toBeNull();

    const opsJwt = signOpsToken('sysops@invoiceforge.local');
    const decoded = verifyOpsToken(opsJwt);
    expect(decoded.scope).toBe('ops_admin');
    expect(decoded.username).toBe('sysops@invoiceforge.local');

    // Regular customer user JWT must never pass requireOpsAdmin
    const customerJwt = jwt.sign(
      { userId: 'u-1', role: 'ADMIN' },
      process.env.JWT_ACCESS_SECRET
    );
    const resRejected = makeMockRes();
    let passedCustomer = false;
    requireOpsAdmin(
      { cookies: { ops_admin_token: customerJwt }, headers: {} },
      resRejected,
      () => {
        passedCustomer = true;
      }
    );
    expect(passedCustomer).toBe(false);
    expect(resRejected.statusCode).toBe(401);

    // Valid ops_admin cookie passes middleware
    const reqAllowed = { cookies: { ops_admin_token: opsJwt }, headers: {} };
    const resAllowed = makeMockRes();
    let passedOps = false;
    requireOpsAdmin(reqAllowed, resAllowed, () => {
      passedOps = true;
    });
    expect(passedOps).toBe(true);
    expect(reqAllowed.opsAdmin).toEqual({
      username: 'sysops@invoiceforge.local',
      scope: 'ops_admin',
    });
  });

  it('supports plaintext OPS_ADMIN_PASSWORD with constant-time check', async () => {
    process.env.OPS_ADMIN_USERNAME = 'ops';
    process.env.OPS_ADMIN_PASSWORD = 'DevOpsPassword99';

    expect(await verifyOpsCredentials('ops', 'DevOpsPassword99')).toBe('ops');
    expect(await verifyOpsCredentials('ops', 'DevOpsPassword98')).toBeNull();
  });
});
