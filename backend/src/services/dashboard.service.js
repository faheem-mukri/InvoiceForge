const pool = require("../db");
const { getRates, convertMinor } = require("../utils/exchangeRates");
const { markOverdueInvoices } = require("./invoice.service");

async function getDashboard(userId) {
  // The dashboard reports an overdue total, so settle the transition first —
  // otherwise the figure is always zero.
  await markOverdueInvoices(userId);

  const [counts, revenueByCurrency, monthlyByCurrency, recentInvoices, recentClients, recentActivity, businessRes, payRes] =
    await Promise.all([
      pool.query(
        `SELECT status, COUNT(*) AS count
         FROM invoices
         WHERE user_id = $1 AND deleted_at IS NULL AND archived_at IS NULL
         GROUP BY status`,
        [userId]
      ),
      // Revenue grouped by the invoice's own currency, so we can normalize each
      // bucket into the business base currency afterwards.
      pool.query(
        `SELECT
           currency,
           COALESCE(SUM(total_amount), 0) AS total_billed,
           COALESCE(SUM(total_amount) FILTER (WHERE status = 'PAID'), 0) AS collected,
           COALESCE(SUM(total_amount) FILTER (WHERE status IN ('SENT', 'OVERDUE')), 0) AS outstanding,
           COALESCE(SUM(total_amount) FILTER (WHERE status = 'OVERDUE'), 0) AS overdue_amount
         FROM invoices
         WHERE user_id = $1 AND deleted_at IS NULL AND archived_at IS NULL
         GROUP BY currency`,
        [userId]
      ),
      pool.query(
        `SELECT
           to_char(date_trunc('month', COALESCE(issue_date, created_at)), 'YYYY-MM') AS month,
           currency,
           COALESCE(SUM(total_amount) FILTER (WHERE status != 'DRAFT' AND status != 'CANCELLED'), 0) AS billed,
           COALESCE(SUM(total_amount) FILTER (WHERE status = 'PAID'), 0) AS collected
         FROM invoices
         WHERE user_id = $1
           AND deleted_at IS NULL
           AND archived_at IS NULL
           AND COALESCE(issue_date, created_at) >= date_trunc('month', now()) - INTERVAL '5 months'
         GROUP BY 1, currency
         ORDER BY 1 ASC`,
        [userId]
      ),
      pool.query(
        `SELECT id, invoice_number, client_name, status, currency, total_amount, due_date, created_at
         FROM invoices
         WHERE user_id = $1 AND deleted_at IS NULL AND archived_at IS NULL
         ORDER BY created_at DESC
         LIMIT 5`,
        [userId]
      ),
      pool.query(
        `SELECT id, client_name, company_name, email, created_at
         FROM clients
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT 5`,
        [userId]
      ),
      pool.query(
        `SELECT id, entity_type, entity_id, action, metadata, created_at
         FROM audit_log
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 8`,
        [userId]
      ),
      pool.query(
        `SELECT default_currency, business_name FROM business_profiles WHERE user_id = $1`,
        [userId]
      ),
      pool.query(
        `SELECT bank_enabled, upi_enabled, upi_id, stripe_enabled, stripe_connection_status,
                razorpay_enabled, paypal_enabled, wise_enabled, cheque_enabled, custom_link_enabled
         FROM payment_settings WHERE user_id = $1`,
        [userId]
      ),
    ]);

  const statusCounts = { DRAFT: 0, SENT: 0, PAID: 0, OVERDUE: 0, CANCELLED: 0 };
  let totalInvoices = 0;
  counts.rows.forEach((row) => {
    const n = parseInt(row.count, 10);
    statusCounts[row.status] = n;
    totalInvoices += n;
  });

  const baseCurrency = businessRes.rows[0]?.default_currency || "USD";
  const hasBusinessName = Boolean((businessRes.rows[0]?.business_name || "").trim());
  const payRow = payRes.rows[0] || {};
  const hasPaymentMethod = Boolean(
    (payRow.upi_enabled && payRow.upi_id) ||
    payRow.bank_enabled ||
    (payRow.stripe_enabled && payRow.stripe_connection_status === "CONNECTED") ||
    payRow.razorpay_enabled ||
    payRow.paypal_enabled ||
    payRow.wise_enabled ||
    payRow.cheque_enabled ||
    payRow.custom_link_enabled
  );

  // Only hit the FX service if at least one invoice is in a non-base currency.
  const needsConversion = revenueByCurrency.rows.some((r) => r.currency !== baseCurrency);
  const rateInfo = needsConversion ? await getRates() : { rates: null, live: true };

  let totalBilled = 0;
  let collected = 0;
  let outstanding = 0;
  let overdue = 0;
  let approximate = false; // true if any amount couldn't be converted with a known rate

  for (const row of revenueByCurrency.rows) {
    const from = row.currency || baseCurrency;
    const conv = (value) => {
      const n = parseInt(value, 10) || 0;
      if (from === baseCurrency) return n;
      const converted = convertMinor(n, from, baseCurrency, rateInfo.rates);
      if (converted === null) {
        approximate = true; // unknown rate — count the raw amount rather than drop it
        return n;
      }
      return converted;
    };
    totalBilled += conv(row.total_billed);
    collected += conv(row.collected);
    outstanding += conv(row.outstanding);
    overdue += conv(row.overdue_amount);
  }

  // Build 6-month revenue trend normalized to baseCurrency.
  const monthBuckets = new Map();
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    monthBuckets.set(key, {
      month: key,
      label: d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      billed: 0,
      collected: 0,
    });
  }
  for (const row of monthlyByCurrency.rows) {
    const bucket = monthBuckets.get(row.month);
    if (!bucket) continue;
    const from = row.currency || baseCurrency;
    const bVal = parseInt(row.billed, 10) || 0;
    const cVal = parseInt(row.collected, 10) || 0;
    bucket.billed += from === baseCurrency ? bVal : (convertMinor(bVal, from, baseCurrency, rateInfo.rates) ?? bVal);
    bucket.collected += from === baseCurrency ? cVal : (convertMinor(cVal, from, baseCurrency, rateInfo.rates) ?? cVal);
  }

  return {
    counts: { ...statusCounts, total: totalInvoices },
    revenue: {
      currency: baseCurrency,
      totalBilled,
      collected,
      outstanding,
      overdue,
      // Tells the UI the figures are normalized from multiple currencies, and
      // whether live rates were used.
      mixedCurrency: needsConversion,
      approximate: approximate || (needsConversion && !rateInfo.live),
    },
    monthlyRevenue: Array.from(monthBuckets.values()),
    recentInvoices: recentInvoices.rows,
    recentClients: recentClients.rows,
    recentActivity: recentActivity.rows,
    setup: {
      defaultCurrency: baseCurrency,
      hasBusinessName,
      hasPaymentMethod,
      hasInvoices: totalInvoices > 0,
      hasClients: recentClients.rows.length > 0,
    },
  };
}

module.exports = { getDashboard };
