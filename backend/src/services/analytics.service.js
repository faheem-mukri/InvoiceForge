const ExcelJS = require("exceljs");
const pool = require("../db");
const { getRates, convertMinor } = require("../utils/exchangeRates");
const { markOverdueInvoices } = require("./invoice.service");

function toDateOnly(d) {
  return new Date(d).toISOString().slice(0, 10);
}

function resolveDateRange({ month, from, to, months = 12 } = {}) {
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    const [y, m] = month.split("-").map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m, 0));
    return { start, end, label: month };
  }

  if (from || to) {
    const end = to ? new Date(`${to}T00:00:00Z`) : new Date();
    const start = from
      ? new Date(`${from}T00:00:00Z`)
      : new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
    return {
      start,
      end,
      label: `${toDateOnly(start)}_to_${toDateOnly(end)}`,
    };
  }

  const count = Math.min(24, Math.max(1, parseInt(months, 10) || 12));
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0));
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1), 1));
  return {
    start,
    end,
    label: `last-${count}-months`,
  };
}

function buildMonthBuckets(start, end) {
  const buckets = new Map();
  const cur = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));

  while (cur <= endMonth) {
    const key = cur.toISOString().slice(0, 7);
    const label = cur.toLocaleString("en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    buckets.set(key, {
      month: key,
      label,
      billed: 0,
      collected: 0,
      outstanding: 0,
      overdue: 0,
      count: 0,
      paidCount: 0,
    });
    cur.setUTCMonth(cur.getUTCMonth() + 1);
  }
  return buckets;
}

// Neutralizes CSV / spreadsheet formula injection on user-supplied strings.
function sanitizeCell(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

async function getAnalytics(userId, opts = {}) {
  await markOverdueInvoices(userId);

  const { start, end, label } = resolveDateRange(opts);
  const startStr = toDateOnly(start);
  const endStr = toDateOnly(end);

  const [bizRes, invRes, auditRes] = await Promise.all([
    pool.query(
      `SELECT business_name, default_currency FROM business_profiles WHERE user_id = $1`,
      [userId]
    ),
    pool.query(
      `SELECT id, invoice_number, client_name, client_email, type, status,
              currency, total_amount, payment_method, issue_date, due_date, paid_at, created_at
       FROM invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND archived_at IS NULL
         AND COALESCE(issue_date, created_at) >= $2::date
         AND COALESCE(issue_date, created_at) < ($3::date + INTERVAL '1 day')
       ORDER BY COALESCE(issue_date, created_at) ASC`,
      [userId, startStr, endStr]
    ),
    pool.query(
      `SELECT id, entity_type, entity_id, action, metadata, created_at
       FROM audit_log
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [userId]
    ),
  ]);

  const businessName = bizRes.rows[0]?.business_name || "Your Business";
  const baseCurrency = bizRes.rows[0]?.default_currency || "USD";
  const invoices = invRes.rows;

  const needsConversion = invoices.some((inv) => (inv.currency || baseCurrency) !== baseCurrency);
  const rateInfo = needsConversion ? await getRates() : { rates: null, live: true };
  let approximate = needsConversion && !rateInfo.live;

  function toBase(amountMinor, currency) {
    const val = parseInt(amountMinor, 10) || 0;
    const from = currency || baseCurrency;
    if (from === baseCurrency) return val;
    const converted = convertMinor(val, from, baseCurrency, rateInfo.rates);
    if (converted === null) {
      approximate = true;
      return val;
    }
    return converted;
  }

  const monthBuckets = buildMonthBuckets(start, end);
  const byStatus = {
    DRAFT: { count: 0, amount: 0 },
    SENT: { count: 0, amount: 0 },
    PAID: { count: 0, amount: 0 },
    OVERDUE: { count: 0, amount: 0 },
    CANCELLED: { count: 0, amount: 0 },
  };
  const methodMap = new Map();
  const clientMap = new Map();
  const aging = {
    "1-15": { bucket: "1-15 days", count: 0, amount: 0 },
    "16-30": { bucket: "16-30 days", count: 0, amount: 0 },
    "31-60": { bucket: "31-60 days", count: 0, amount: 0 },
    "60+": { bucket: "60+ days", count: 0, amount: 0 },
  };

  let totalBilled = 0;
  let collected = 0;
  let outstanding = 0;
  let overdue = 0;
  let nonDraftCount = 0;
  let paidCount = 0;
  let overdueCount = 0;
  let daysToPayTotal = 0;
  let daysToPaySamples = 0;

  const nowMs = Date.now();
  const enrichedInvoices = [];

  for (const inv of invoices) {
    const baseAmount = toBase(inv.total_amount, inv.currency);
    const refDate = new Date(inv.issue_date || inv.created_at);
    const monthKey = refDate.toISOString().slice(0, 7);

    if (byStatus[inv.status]) {
      byStatus[inv.status].count += 1;
      byStatus[inv.status].amount += baseAmount;
    }

    if (inv.status !== "DRAFT" && inv.status !== "CANCELLED") {
      nonDraftCount += 1;
      totalBilled += baseAmount;
    }
    if (inv.status === "PAID") {
      paidCount += 1;
      collected += baseAmount;

      const method = inv.payment_method || "UNSPECIFIED";
      const prevMethod = methodMap.get(method) || { method, count: 0, amount: 0 };
      prevMethod.count += 1;
      prevMethod.amount += baseAmount;
      methodMap.set(method, prevMethod);

      if (inv.paid_at && (inv.issue_date || inv.created_at)) {
        const diffDays = Math.max(
          0,
          Math.round((new Date(inv.paid_at) - refDate) / (1000 * 60 * 60 * 24))
        );
        daysToPayTotal += diffDays;
        daysToPaySamples += 1;
      }
    }
    if (inv.status === "SENT" || inv.status === "OVERDUE") {
      outstanding += baseAmount;
    }
    if (inv.status === "OVERDUE") {
      overdueCount += 1;
      overdue += baseAmount;
      if (inv.due_date) {
        const daysLate = Math.max(
          1,
          Math.floor((nowMs - new Date(inv.due_date).getTime()) / (1000 * 60 * 60 * 24))
        );
        const key =
          daysLate <= 15 ? "1-15" : daysLate <= 30 ? "16-30" : daysLate <= 60 ? "31-60" : "60+";
        aging[key].count += 1;
        aging[key].amount += baseAmount;
      }
    }

    const bucket = monthBuckets.get(monthKey);
    if (bucket && inv.status !== "CANCELLED") {
      bucket.count += 1;
      if (inv.status !== "DRAFT") bucket.billed += baseAmount;
      if (inv.status === "PAID") {
        bucket.paidCount += 1;
        bucket.collected += baseAmount;
      }
      if (inv.status === "SENT" || inv.status === "OVERDUE") bucket.outstanding += baseAmount;
      if (inv.status === "OVERDUE") bucket.overdue += baseAmount;
    }

    const clientKey = (inv.client_name || "Unknown").trim().toLowerCase();
    const prevClient = clientMap.get(clientKey) || {
      client_name: inv.client_name || "Unknown",
      client_email: inv.client_email || null,
      count: 0,
      paidCount: 0,
      billed: 0,
      collected: 0,
      outstanding: 0,
    };
    prevClient.count += 1;
    if (inv.status !== "DRAFT" && inv.status !== "CANCELLED") prevClient.billed += baseAmount;
    if (inv.status === "PAID") {
      prevClient.paidCount += 1;
      prevClient.collected += baseAmount;
    }
    if (inv.status === "SENT" || inv.status === "OVERDUE") {
      prevClient.outstanding += baseAmount;
    }
    clientMap.set(clientKey, prevClient);

    enrichedInvoices.push({
      ...inv,
      base_currency: baseCurrency,
      base_total_amount: baseAmount,
    });
  }

  const topClients = Array.from(clientMap.values())
    .sort((a, b) => b.billed - a.billed)
    .slice(0, 10);

  const byPaymentMethod = Array.from(methodMap.values()).sort((a, b) => b.amount - a.amount);

  return {
    period: { from: startStr, to: endStr, label },
    businessName,
    summary: {
      currency: baseCurrency,
      totalBilled,
      collected,
      outstanding,
      overdue,
      collectionRate: totalBilled > 0 ? Math.round((collected / totalBilled) * 1000) / 10 : 0,
      avgInvoiceValue: nonDraftCount > 0 ? Math.round(totalBilled / nonDraftCount) : 0,
      avgDaysToPay: daysToPaySamples > 0 ? Math.round(daysToPayTotal / daysToPaySamples) : null,
      invoiceCount: invoices.length,
      paidCount,
      overdueCount,
      mixedCurrency: needsConversion,
      approximate,
    },
    monthly: Array.from(monthBuckets.values()),
    byStatus,
    byPaymentMethod,
    topClients,
    overdueAging: Object.values(aging),
    recentActivity: auditRes.rows,
    invoices: enrichedInvoices,
  };
}

function styleHeaderRow(row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2563EB" },
  };
  row.alignment = { vertical: "middle" };
  row.height = 22;
}

async function buildExcelReport(userId, opts = {}) {
  const data = await getAnalytics(userId, opts);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "InvoiceForge";
  workbook.created = new Date();

  const cur = data.summary.currency;
  const toMajor = (minor) => Number(((minor || 0) / 100).toFixed(2));
  const moneyFormat = `#,##0.00 "${cur}"`;

  // 1. Summary sheet
  const summarySheet = workbook.addWorksheet("Summary", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  summarySheet.columns = [
    { header: "Metric", key: "metric", width: 28 },
    { header: "Value", key: "value", width: 24 },
  ];
  styleHeaderRow(summarySheet.getRow(1));
  summarySheet.addRows([
    { metric: "Business", value: sanitizeCell(data.businessName) },
    { metric: "Report Period", value: `${data.period.from} to ${data.period.to}` },
    { metric: "Base Currency", value: cur },
    { metric: "Total Invoices", value: data.summary.invoiceCount },
    { metric: "Paid Invoices", value: data.summary.paidCount },
    { metric: "Overdue Invoices", value: data.summary.overdueCount },
    { metric: `Total Billed (${cur})`, value: toMajor(data.summary.totalBilled) },
    { metric: `Collected (${cur})`, value: toMajor(data.summary.collected) },
    { metric: `Outstanding (${cur})`, value: toMajor(data.summary.outstanding) },
    { metric: `Overdue (${cur})`, value: toMajor(data.summary.overdue) },
    { metric: "Collection Rate (%)", value: data.summary.collectionRate },
    { metric: `Average Invoice (${cur})`, value: toMajor(data.summary.avgInvoiceValue) },
    { metric: "Average Days to Pay", value: data.summary.avgDaysToPay ?? "N/A" },
  ]);
  for (const r of [8, 9, 10, 11, 13]) {
    summarySheet.getCell(`B${r}`).numFmt = moneyFormat;
  }

  // 2. Monthly Breakdown sheet
  const monthlySheet = workbook.addWorksheet("Monthly Breakdown", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  monthlySheet.columns = [
    { header: "Month", key: "label", width: 16 },
    { header: "Invoices", key: "count", width: 12 },
    { header: "Paid", key: "paidCount", width: 10 },
    { header: `Billed (${cur})`, key: "billed", width: 18 },
    { header: `Collected (${cur})`, key: "collected", width: 18 },
    { header: `Outstanding (${cur})`, key: "outstanding", width: 18 },
    { header: `Overdue (${cur})`, key: "overdue", width: 18 },
  ];
  styleHeaderRow(monthlySheet.getRow(1));
  data.monthly.forEach((m) => {
    const row = monthlySheet.addRow({
      label: m.label,
      count: m.count,
      paidCount: m.paidCount,
      billed: toMajor(m.billed),
      collected: toMajor(m.collected),
      outstanding: toMajor(m.outstanding),
      overdue: toMajor(m.overdue),
    });
    for (const col of ["D", "E", "F", "G"]) {
      row.getCell(col).numFmt = moneyFormat;
    }
  });

  // 3. Invoices sheet
  const invSheet = workbook.addWorksheet("Invoices", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  invSheet.columns = [
    { header: "Invoice #", key: "invoice_number", width: 18 },
    { header: "Type", key: "type", width: 12 },
    { header: "Status", key: "status", width: 12 },
    { header: "Client", key: "client_name", width: 24 },
    { header: "Client Email", key: "client_email", width: 26 },
    { header: "Issue Date", key: "issue_date", width: 14 },
    { header: "Due Date", key: "due_date", width: 14 },
    { header: "Paid Date", key: "paid_at", width: 14 },
    { header: "Payment Method", key: "payment_method", width: 16 },
    { header: "Currency", key: "currency", width: 10 },
    { header: "Original Total", key: "original_total", width: 16 },
    { header: `Total (${cur})`, key: "base_total", width: 16 },
  ];
  styleHeaderRow(invSheet.getRow(1));
  data.invoices.forEach((inv) => {
    const row = invSheet.addRow({
      invoice_number: sanitizeCell(inv.invoice_number),
      type: inv.type,
      status: inv.status,
      client_name: sanitizeCell(inv.client_name),
      client_email: sanitizeCell(inv.client_email || ""),
      issue_date: inv.issue_date ? toDateOnly(inv.issue_date) : toDateOnly(inv.created_at),
      due_date: inv.due_date ? toDateOnly(inv.due_date) : "",
      paid_at: inv.paid_at ? toDateOnly(inv.paid_at) : "",
      payment_method: inv.payment_method || "",
      currency: inv.currency,
      original_total: toMajor(inv.total_amount),
      base_total: toMajor(inv.base_total_amount),
    });
    row.getCell("K").numFmt = "#,##0.00";
    row.getCell("L").numFmt = moneyFormat;
  });

  // 4. Top Clients sheet
  const clientSheet = workbook.addWorksheet("Top Clients", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  clientSheet.columns = [
    { header: "Client", key: "client_name", width: 26 },
    { header: "Email", key: "client_email", width: 28 },
    { header: "Invoices", key: "count", width: 12 },
    { header: "Paid", key: "paidCount", width: 10 },
    { header: `Billed (${cur})`, key: "billed", width: 18 },
    { header: `Collected (${cur})`, key: "collected", width: 18 },
    { header: `Outstanding (${cur})`, key: "outstanding", width: 18 },
  ];
  styleHeaderRow(clientSheet.getRow(1));
  data.topClients.forEach((c) => {
    const row = clientSheet.addRow({
      client_name: sanitizeCell(c.client_name),
      client_email: sanitizeCell(c.client_email || ""),
      count: c.count,
      paidCount: c.paidCount,
      billed: toMajor(c.billed),
      collected: toMajor(c.collected),
      outstanding: toMajor(c.outstanding),
    });
    for (const col of ["E", "F", "G"]) {
      row.getCell(col).numFmt = moneyFormat;
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    filename: `invoiceforge-report-${data.period.label}.xlsx`.replace(/[^\w.-]+/g, "-"),
  };
}

function csvEscape(v) {
  const safe = sanitizeCell(v);
  if (/[",\n\r]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

async function buildCsvReport(userId, opts = {}) {
  const data = await getAnalytics(userId, opts);
  const cur = data.summary.currency;
  const header = [
    "Invoice #",
    "Type",
    "Status",
    "Client",
    "Client Email",
    "Issue Date",
    "Due Date",
    "Paid Date",
    "Payment Method",
    "Currency",
    "Original Total",
    `Normalized Total (${cur})`,
  ];
  const lines = [header.map(csvEscape).join(",")];
  for (const inv of data.invoices) {
    lines.push(
      [
        inv.invoice_number,
        inv.type,
        inv.status,
        inv.client_name,
        inv.client_email || "",
        inv.issue_date ? toDateOnly(inv.issue_date) : toDateOnly(inv.created_at),
        inv.due_date ? toDateOnly(inv.due_date) : "",
        inv.paid_at ? toDateOnly(inv.paid_at) : "",
        inv.payment_method || "",
        inv.currency,
        ((inv.total_amount || 0) / 100).toFixed(2),
        ((inv.base_total_amount || 0) / 100).toFixed(2),
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  return {
    csv: `\uFEFF${lines.join("\r\n")}`,
    filename: `invoiceforge-report-${data.period.label}.csv`.replace(/[^\w.-]+/g, "-"),
  };
}

module.exports = { getAnalytics, buildExcelReport, buildCsvReport, sanitizeCell };
