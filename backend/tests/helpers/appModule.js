/**
 * Access application modules the way the application does.
 *
 * A CommonJS file loaded through `await import()` is a *different instance* from
 * the same file loaded through `require()`. That has two consequences a test can
 * easily be caught by:
 *
 *  1. State does not carry across — a value set on one copy is invisible to the
 *     other (this is why Stripe injection reaches for createRequire too).
 *  2. Coverage is reported for both copies, so importing a service directly in a
 *     test drags its coverage down with a near-unexecuted duplicate.
 *
 * Requiring through createRequire resolves to Node's CJS cache, which is the
 * instance the running app holds.
 */
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);

/** Require an app module by path relative to this file. */
export const requireAppModule = (path) => nodeRequire(path);

export const invoiceService = nodeRequire('../../src/services/invoice.service.js');
export const authService = nodeRequire('../../src/services/auth.service.js');
export const dashboardService = nodeRequire('../../src/services/dashboard.service.js');
