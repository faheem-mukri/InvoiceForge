const pool = require("../db");
const { markOverdueInvoices, remindInvoice } = require("./invoice.service");
const logger = require("../utils/logger");

const DEFAULT_COOLDOWN_DAYS = 7;

/**
 * Identifies SENT invoices due within 3 days or OVERDUE invoices belonging to
 * users with `notify_reminders = true`, excluding invoices reminded within
 * the cooldown window.
 */
async function findInvoicesNeedingReminder(executor = pool, cooldownDays = DEFAULT_COOLDOWN_DAYS) {
  const result = await executor.query(
    `SELECT i.id, i.user_id, i.invoice_number, i.client_email, i.status, i.due_date
     FROM invoices i
     JOIN users u ON u.id = i.user_id
     WHERE u.deleted_at IS NULL
       AND u.notify_reminders = true
       AND i.deleted_at IS NULL
       AND i.archived_at IS NULL
       AND i.client_email IS NOT NULL
       AND TRIM(i.client_email) <> ''
       AND i.due_date IS NOT NULL
       AND i.status IN ('SENT', 'OVERDUE')
       AND i.due_date <= CURRENT_DATE + INTERVAL '3 days'
       AND NOT EXISTS (
         SELECT 1 FROM audit_log a
         WHERE a.entity_type = 'INVOICE'
           AND a.entity_id = i.id
           AND a.action = 'INVOICE_REMINDER_SENT'
           AND a.created_at >= now() - ($1::int * INTERVAL '1 day')
       )
     ORDER BY i.due_date ASC
     LIMIT 200`,
    [cooldownDays]
  );
  return result.rows;
}

/**
 * Transitions overdue invoices and dispatches reminder emails (via BullMQ or inline).
 */
async function processScheduledReminders({ cooldownDays = DEFAULT_COOLDOWN_DAYS } = {}) {
  const overdueUpdated = await markOverdueInvoices(null);
  const candidates = await findInvoicesNeedingReminder(pool, cooldownDays);

  let sent = 0;
  let failed = 0;

  for (const row of candidates) {
    try {
      const res = await remindInvoice(row.user_id, row.id);
      if (res?.emailed) sent += 1;
    } catch (err) {
      failed += 1;
      logger.warn("Scheduled invoice reminder failed", {
        invoiceId: row.id,
        message: err.message,
      });
    }
  }

  return { overdueUpdated, scanned: candidates.length, sent, failed };
}

module.exports = {
  findInvoicesNeedingReminder,
  processScheduledReminders,
};
