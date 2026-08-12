/**
 * Transitions SENT invoices past their due date to OVERDUE.
 *
 * The API also does this before any read that surfaces status, so the figures a
 * user sees are always current. This script exists for the cases where nobody
 * logs in: scheduled reports, reminder emails, and analytics run against the
 * database directly.
 *
 * Intended to run once a day, shortly after midnight:
 *
 *   node scripts/markOverdue.js
 *
 * Exits 0 on success (printing how many invoices changed), 1 on failure.
 */
const { markOverdueInvoices } = require("../src/services/invoice.service");
const pool = require("../src/db");

(async () => {
  try {
    const count = await markOverdueInvoices();
    console.log(`Marked ${count} invoice(s) as OVERDUE.`);
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error("Overdue sweep failed:", err);
    try {
      await pool.end();
    } catch {
      // ignore
    }
    process.exit(1);
  }
})();
