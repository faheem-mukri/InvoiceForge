const { Queue, Worker } = require("bullmq");
const { isRedisConfigured, createBullConnection } = require("../services/redis");
const logger = require("../utils/logger");

const INVOICE_EMAIL_QUEUE = "invoice-emails";
const PAYMENT_NOTIFICATION_QUEUE = "payment-notifications";

let invoiceEmailQueue = null;
let paymentNotificationQueue = null;
const activeWorkers = [];

function getQueues() {
  if (!isRedisConfigured()) return null;

  if (!invoiceEmailQueue) {
    const conn = createBullConnection();
    if (!conn) return null;
    invoiceEmailQueue = new Queue(INVOICE_EMAIL_QUEUE, {
      connection: conn,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: "exponential", delay: 3000 },
        removeOnComplete: { age: 86400, count: 500 },
        removeOnFail: { age: 7 * 86400, count: 500 },
      },
    });
  }

  if (!paymentNotificationQueue) {
    const conn = createBullConnection();
    if (!conn) return null;
    paymentNotificationQueue = new Queue(PAYMENT_NOTIFICATION_QUEUE, {
      connection: conn,
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: "exponential", delay: 3000 },
        removeOnComplete: { age: 86400, count: 500 },
        removeOnFail: { age: 7 * 86400, count: 500 },
      },
    });
  }

  return { invoiceEmailQueue, paymentNotificationQueue };
}

/**
 * Enqueue customer invoice PDF + email delivery when REDIS_URL is enabled;
 * falls back cleanly to inline execution when Redis is unconfigured, in tests,
 * or if queue enqueueing errors.
 */
async function enqueueInvoiceEmail({ userId, invoiceId, opts = {} }, inlineFallback) {
  const queues = getQueues();
  if (!queues) {
    return inlineFallback();
  }

  try {
    const job = await queues.invoiceEmailQueue.add(
      "send-invoice-email",
      { userId, invoiceId, opts },
      { jobId: `invoice-email:${invoiceId}:${Date.now()}` }
    );
    logger.info("Enqueued invoice email job", { invoiceId, jobId: job.id });
    return { emailed: true, queued: true, jobId: job.id, emailReason: null };
  } catch (err) {
    logger.warn("Failed to enqueue invoice email; executing inline", {
      invoiceId,
      message: err.message,
    });
    return inlineFallback();
  }
}

/**
 * Enqueue payment receipt + owner notification emails with deduplicated jobId
 * per invoice settlement, falling back inline if Redis is absent/unavailable.
 */
async function enqueuePaymentNotifications({ invoiceId, userId }, inlineFallback) {
  const queues = getQueues();
  if (!queues) {
    return inlineFallback();
  }

  try {
    const job = await queues.paymentNotificationQueue.add(
      "send-payment-notifications",
      { invoiceId, userId },
      { jobId: `pay-notif:${invoiceId}` }
    );
    logger.info("Enqueued payment notification job", { invoiceId, jobId: job.id });
    return { queued: true, jobId: job.id };
  } catch (err) {
    logger.warn("Failed to enqueue payment notification; executing inline", {
      invoiceId,
      message: err.message,
    });
    return inlineFallback();
  }
}

/**
 * Start dedicated BullMQ workers (executed by src/worker.js).
 */
function startEmailWorkers() {
  if (!isRedisConfigured()) {
    logger.warn("REDIS_URL not set; email workers skipped.");
    return [];
  }

  const emailConn = createBullConnection();
  const notifConn = createBullConnection();
  if (!emailConn || !notifConn) return [];

  const emailWorker = new Worker(
    INVOICE_EMAIL_QUEUE,
    async (job) => {
      const { deliverInvoiceEmailNow } = require("../services/invoice.service");
      const { userId, invoiceId, opts } = job.data;
      const result = await deliverInvoiceEmailNow(userId, invoiceId, opts || {});
      if (!result.emailed && result.emailReason === "EMAIL_ERROR") {
        throw new Error("Invoice email delivery failed");
      }
      return result;
    },
    { connection: emailConn, concurrency: 5 }
  );

  emailWorker.on("failed", (job, err) => {
    logger.error("Invoice email worker job failed", {
      jobId: job?.id,
      invoiceId: job?.data?.invoiceId,
      message: err.message,
    });
  });

  const notifWorker = new Worker(
    PAYMENT_NOTIFICATION_QUEUE,
    async (job) => {
      const { sendPaymentNotifications } = require("../utils/paymentNotifications");
      const { invoiceId, userId } = job.data;
      await sendPaymentNotifications(invoiceId, userId);
      return { sent: true };
    },
    { connection: notifConn, concurrency: 5 }
  );

  notifWorker.on("failed", (job, err) => {
    logger.error("Payment notification worker job failed", {
      jobId: job?.id,
      invoiceId: job?.data?.invoiceId,
      message: err.message,
    });
  });

  activeWorkers.push(emailWorker, notifWorker);
  return activeWorkers;
}

async function getQueueStats() {
  const queues = getQueues();
  if (!queues) {
    return { configured: false, mode: "inline" };
  }

  try {
    const [emailCounts, notifCounts] = await Promise.all([
      queues.invoiceEmailQueue.getJobCounts("waiting", "active", "delayed", "failed", "completed"),
      queues.paymentNotificationQueue.getJobCounts(
        "waiting",
        "active",
        "delayed",
        "failed",
        "completed"
      ),
    ]);
    return {
      configured: true,
      mode: "bullmq",
      queues: {
        invoiceEmails: emailCounts,
        paymentNotifications: notifCounts,
      },
    };
  } catch (err) {
    return { configured: true, mode: "bullmq", error: err.message };
  }
}

async function closeEmailQueues() {
  await Promise.allSettled([
    ...activeWorkers.map((w) => w.close()),
    invoiceEmailQueue ? invoiceEmailQueue.close() : Promise.resolve(),
    paymentNotificationQueue ? paymentNotificationQueue.close() : Promise.resolve(),
  ]);
  activeWorkers.length = 0;
  invoiceEmailQueue = null;
  paymentNotificationQueue = null;
}

module.exports = {
  INVOICE_EMAIL_QUEUE,
  PAYMENT_NOTIFICATION_QUEUE,
  enqueueInvoiceEmail,
  enqueuePaymentNotifications,
  startEmailWorkers,
  getQueueStats,
  closeEmailQueues,
};
