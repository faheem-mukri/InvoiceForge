require("dotenv").config();
const { validateEnv } = require("./utils/env");
const logger = require("./utils/logger");
const pool = require("./db");
const { isRedisConfigured, closeRedis } = require("./services/redis");
const { startEmailWorkers, closeEmailQueues } = require("./queues/emailQueue");

validateEnv();

if (!isRedisConfigured()) {
  logger.error("Cannot start background worker without REDIS_URL configured.");
  process.exit(1);
}

startEmailWorkers();
logger.info("Background worker started", { env: process.env.NODE_ENV || "development" });

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Worker graceful shutdown initiated", { signal });

  const timer = setTimeout(() => {
    logger.error("Worker forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
  timer.unref();

  try {
    await closeEmailQueues();
    await closeRedis();
    await pool.end();
    logger.info("Worker shutdown complete");
    process.exit(0);
  } catch (err) {
    logger.error("Worker shutdown failed", { err });
    process.exit(1);
  }
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
