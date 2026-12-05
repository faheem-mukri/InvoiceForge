/**
 * Scheduled job: updates overdue invoices and dispatches due-date / overdue
 * payment reminders for users with `notify_reminders = true`.
 *
 * Usage: npm run reminders
 */
require("dotenv").config();
const pool = require("../src/db");
const logger = require("../src/utils/logger");
const { processScheduledReminders } = require("../src/services/reminder.service");

(async () => {
  try {
    const summary = await processScheduledReminders();
    logger.info("Scheduled reminders sweep completed", summary);
  } catch (err) {
    logger.error("Scheduled reminders sweep failed", { err });
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
