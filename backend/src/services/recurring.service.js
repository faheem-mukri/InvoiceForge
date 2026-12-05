const pool = require("../db");
const { createInvoice, sendInvoice } = require("./invoice.service");
const { recordAudit } = require("../utils/audit");
const logger = require("../utils/logger");

const FREQUENCIES = ["WEEKLY", "MONTHLY", "QUARTERLY"];

/**
 * Formats a Date (UTC) as YYYY-MM-DD.
 * @param {Date} date
 * @returns {string}
 */
function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Adds a whole number of days to an ISO date string (YYYY-MM-DD).
 * @param {string} isoDate
 * @param {number} days
 * @returns {string}
 */
function addDaysIso(isoDate, days) {
  const base = new Date(`${String(isoDate).slice(0, 10)}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + (parseInt(days, 10) || 0));
  return toIsoDate(base);
}

/**
 * Computes the next scheduled run date for a recurring schedule, clamping to
 * month-end when advancing monthly/quarterly from e.g. the 31st.
 * @param {string|Date} currentRunAt
 * @param {"WEEKLY"|"MONTHLY"|"QUARTERLY"} frequency
 * @returns {string} YYYY-MM-DD
 */
function computeNextRunDate(currentRunAt, frequency) {
  const iso =
    currentRunAt instanceof Date
      ? toIsoDate(currentRunAt)
      : String(currentRunAt).slice(0, 10);

  if (frequency === "WEEKLY") {
    return addDaysIso(iso, 7);
  }

  const [y, m, d] = iso.split("-").map((part) => parseInt(part, 10));
  const monthsToAdd = frequency === "QUARTERLY" ? 3 : 1;
  const targetZeroMonth = m - 1 + monthsToAdd;
  const targetYear = y + Math.floor(targetZeroMonth / 12);
  const targetMonth = targetZeroMonth % 12;
  const maxDayInMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDayInMonth);
  return toIsoDate(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
}

/**
 * Validates and normalizes recurring schedule input and its embedded invoice template.
 * @param {object} data
 */
function normalizeRecurringPayload(data = {}) {
  const title = String(data.title || "").trim();
  if (!title) {
    throw new Error("TITLE_REQUIRED");
  }

  const frequency = String(data.frequency || "").toUpperCase();
  if (!FREQUENCIES.includes(frequency)) {
    throw new Error("INVALID_FREQUENCY");
  }

  const nextRunAt = String(data.next_run_at || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextRunAt)) {
    throw new Error("INVALID_NEXT_RUN_AT");
  }

  const template = data.template_data || {};
  const type = String(template.type || "SERVICE").toUpperCase();
  if (!["PRODUCT", "SERVICE"].includes(type)) {
    throw new Error("INVALID_TEMPLATE_TYPE");
  }

  if (!data.client_id && !String(template.client_name || "").trim()) {
    throw new Error("CLIENT_REQUIRED");
  }

  const items = Array.isArray(template.items) ? template.items : [];
  if (items.length === 0) {
    throw new Error("INVALID_ITEMS");
  }
  for (const item of items) {
    if (!String(item?.description || "").trim()) {
      throw new Error("INVALID_ITEM");
    }
    if (!(Number(item.quantity) > 0)) {
      throw new Error("INVALID_QUANTITY");
    }
    if (Number(item.unit_price) < 0 || Number.isNaN(Number(item.unit_price))) {
      throw new Error("INVALID_PRICE");
    }
  }

  const dueDays = Math.max(0, Math.min(365, parseInt(template.due_days, 10) || 14));

  return {
    title,
    client_id: data.client_id || null,
    frequency,
    next_run_at: nextRunAt,
    auto_send: Boolean(data.auto_send),
    is_active: data.is_active === undefined ? true : Boolean(data.is_active),
    template_data: {
      type,
      client_name: template.client_name || null,
      client_email: template.client_email || null,
      currency: String(template.currency || "USD").toUpperCase(),
      payment_method: template.payment_method || "BANK_TRANSFER",
      payment_terms: template.payment_terms || null,
      due_days: dueDays,
      discount_type: template.discount_type || "NONE",
      discount_value: Number(template.discount_value) || 0,
      tax_type: template.tax_type || "NONE",
      tax_rate: Number(template.tax_rate) || 0,
      notes: template.notes || null,
      terms: template.terms || null,
      items: items.map((item) => ({
        description: String(item.description).trim(),
        quantity: Number(item.quantity),
        unit: item.unit || null,
        unit_price: Math.round(Number(item.unit_price)),
        discount: parseInt(item.discount, 10) || 0,
        tax: parseInt(item.tax, 10) || 0,
      })),
    },
  };
}

/**
 * Lists all active/paused recurring schedules for the given user.
 * @param {string} userId
 */
async function listRecurring(userId) {
  const res = await pool.query(
    `SELECT r.*, c.client_name AS linked_client_name, c.email AS linked_client_email
     FROM recurring_invoices r
     LEFT JOIN clients c ON c.id = r.client_id AND c.deleted_at IS NULL
     WHERE r.user_id = $1 AND r.deleted_at IS NULL
     ORDER BY r.is_active DESC, r.next_run_at ASC, r.created_at DESC`,
    [userId]
  );
  return res.rows;
}

/**
 * Creates a new recurring invoice schedule.
 * @param {string} userId
 * @param {object} data
 */
async function createRecurring(userId, data) {
  const normalized = normalizeRecurringPayload(data);

  if (normalized.client_id) {
    const clientRes = await pool.query(
      `SELECT id FROM clients WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [normalized.client_id, userId]
    );
    if (clientRes.rows.length === 0) {
      throw new Error("CLIENT_NOT_FOUND");
    }
  }

  const res = await pool.query(
    `INSERT INTO recurring_invoices (
       user_id, client_id, title, frequency, next_run_at, auto_send, is_active, template_data
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
     RETURNING *`,
    [
      userId,
      normalized.client_id,
      normalized.title,
      normalized.frequency,
      normalized.next_run_at,
      normalized.auto_send,
      normalized.is_active,
      JSON.stringify(normalized.template_data),
    ]
  );
  return res.rows[0];
}

/**
 * Updates an existing recurring schedule owned by the user.
 * @param {string} userId
 * @param {string} id
 * @param {object} data
 */
async function updateRecurring(userId, id, data) {
  const existingRes = await pool.query(
    `SELECT * FROM recurring_invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [id, userId]
  );
  if (existingRes.rows.length === 0) {
    throw new Error("RECURRING_NOT_FOUND");
  }
  const existing = existingRes.rows[0];

  // Allow lightweight pause/resume toggles without requiring the full template payload.
  if (Object.keys(data).every((k) => k === "is_active" || k === "auto_send")) {
    const nextActive =
      data.is_active === undefined ? existing.is_active : Boolean(data.is_active);
    const nextAutoSend =
      data.auto_send === undefined ? existing.auto_send : Boolean(data.auto_send);
    const upd = await pool.query(
      `UPDATE recurring_invoices
       SET is_active = $1, auto_send = $2, updated_at = now()
       WHERE id = $3 AND user_id = $4
       RETURNING *`,
      [nextActive, nextAutoSend, id, userId]
    );
    return upd.rows[0];
  }

  const merged = {
    title: data.title ?? existing.title,
    client_id: data.client_id === undefined ? existing.client_id : data.client_id,
    frequency: data.frequency ?? existing.frequency,
    next_run_at:
      data.next_run_at ??
      (existing.next_run_at instanceof Date
        ? toIsoDate(existing.next_run_at)
        : String(existing.next_run_at).slice(0, 10)),
    auto_send: data.auto_send === undefined ? existing.auto_send : data.auto_send,
    is_active: data.is_active === undefined ? existing.is_active : data.is_active,
    template_data: data.template_data ?? existing.template_data,
  };
  const normalized = normalizeRecurringPayload(merged);

  const upd = await pool.query(
    `UPDATE recurring_invoices
     SET client_id = $1,
         title = $2,
         frequency = $3,
         next_run_at = $4,
         auto_send = $5,
         is_active = $6,
         template_data = $7::jsonb,
         updated_at = now()
     WHERE id = $8 AND user_id = $9
     RETURNING *`,
    [
      normalized.client_id,
      normalized.title,
      normalized.frequency,
      normalized.next_run_at,
      normalized.auto_send,
      normalized.is_active,
      JSON.stringify(normalized.template_data),
      id,
      userId,
    ]
  );
  return upd.rows[0];
}

/**
 * Soft-deletes a recurring schedule.
 * @param {string} userId
 * @param {string} id
 */
async function deleteRecurring(userId, id) {
  const res = await pool.query(
    `UPDATE recurring_invoices
     SET deleted_at = now(), is_active = false, updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );
  if (res.rows.length === 0) {
    throw new Error("RECURRING_NOT_FOUND");
  }
  return res.rows[0];
}

/**
 * Executes a single due recurring row: creates the invoice, optionally sends it,
 * and advances next_run_at.
 * @param {object} row
 */
async function executeRecurringRow(row) {
  const template = row.template_data || {};
  const issueDate = toIsoDate(new Date());
  const dueDate = addDaysIso(issueDate, template.due_days ?? 14);

  const { invoice } = await createInvoice(row.user_id, {
    ...template,
    client_id: row.client_id || template.client_id || null,
    issue_date: issueDate,
    due_date: dueDate,
  });

  let emailed = false;
  if (row.auto_send) {
    try {
      const sendRes = await sendInvoice(row.user_id, invoice.id);
      emailed = Boolean(sendRes?.emailed);
    } catch (err) {
      logger.warn("Auto-send failed for generated recurring invoice", {
        recurringId: row.id,
        invoiceId: invoice.id,
        err,
      });
    }
  }

  const nextRun = computeNextRunDate(row.next_run_at, row.frequency);
  await pool.query(
    `UPDATE recurring_invoices
     SET next_run_at = $1, last_run_at = now(), updated_at = now()
     WHERE id = $2`,
    [nextRun, row.id]
  );

  await recordAudit(null, {
    userId: row.user_id,
    entityType: "INVOICE",
    entityId: invoice.id,
    action: "RECURRING_INVOICE_GENERATED",
    metadata: {
      recurringId: row.id,
      nextRunAt: nextRun,
      autoSent: emailed,
    },
  });

  return {
    recurringId: row.id,
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoice_number,
    nextRunAt: nextRun,
    emailed,
  };
}

/**
 * Runs all due recurring schedules, optionally scoped to one user.
 * @param {string|null} [userId]
 */
async function processDueRecurring(userId = null) {
  const params = [];
  let where = `is_active = true AND deleted_at IS NULL AND next_run_at <= CURRENT_DATE`;
  if (userId) {
    params.push(userId);
    where += ` AND user_id = $1`;
  }

  const res = await pool.query(
    `SELECT * FROM recurring_invoices WHERE ${where} ORDER BY next_run_at ASC`,
    params
  );

  const results = {
    processed: res.rows.length,
    generated: 0,
    failed: 0,
    invoices: [],
  };

  for (const row of res.rows) {
    try {
      const created = await executeRecurringRow(row);
      results.generated += 1;
      results.invoices.push(created);
    } catch (err) {
      results.failed += 1;
      logger.error("Failed to process recurring schedule", { recurringId: row.id, err });
    }
  }

  return results;
}

module.exports = {
  FREQUENCIES,
  addDaysIso,
  computeNextRunDate,
  normalizeRecurringPayload,
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
  processDueRecurring,
};
