const Redis = require("ioredis");
const logger = require("../utils/logger");

let sharedClient = null;
const extraConnections = new Set();

function isRedisConfigured() {
  return Boolean(process.env.REDIS_URL && process.env.NODE_ENV !== "test");
}

function buildRedisClient({ bullmq = false } = {}) {
  const url = process.env.REDIS_URL;
  if (!url || process.env.NODE_ENV === "test") return null;

  const opts = {
    lazyConnect: true,
    enableReadyCheck: true,
    maxRetriesPerRequest: bullmq ? null : 2,
    retryStrategy(times) {
      if (times > 10) return null;
      return Math.min(times * 250, 3000);
    },
  };

  if (url.startsWith("rediss://")) {
    opts.tls = { rejectUnauthorized: process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== "false" };
  }

  const client = new Redis(url, opts);
  client.on("error", (err) => {
    logger.warn("Redis connection error", { message: err.message });
  });

  return client;
}

/**
 * Shared Redis client for rate limiting and caching. Returns null when
 * REDIS_URL is unset or running tests.
 */
function getRedisClient() {
  if (!isRedisConfigured()) return null;
  if (!sharedClient) {
    sharedClient = buildRedisClient({ bullmq: false });
  }
  return sharedClient;
}

/**
 * Dedicated Redis connection for BullMQ Queue / Worker instances
 * (requires maxRetriesPerRequest: null). Tracked for clean shutdown.
 */
function createBullConnection() {
  if (!isRedisConfigured()) return null;
  const conn = buildRedisClient({ bullmq: true });
  if (conn) extraConnections.add(conn);
  return conn;
}

async function checkRedisReadiness() {
  const client = getRedisClient();
  if (!client) return "not_configured";
  try {
    if (client.status === "wait") {
      await client.connect();
    }
    const pong = await client.ping();
    return pong === "PONG" ? "ok" : "error";
  } catch (err) {
    logger.warn("Redis readiness ping failed", { message: err.message });
    return "error";
  }
}

async function closeRedis() {
  const targets = [];
  if (sharedClient) {
    targets.push(sharedClient);
    sharedClient = null;
  }
  for (const conn of extraConnections) {
    targets.push(conn);
  }
  extraConnections.clear();

  await Promise.allSettled(
    targets.map(async (c) => {
      try {
        if (c.status === "end" || c.status === "close") return;
        await c.quit();
      } catch {
        c.disconnect();
      }
    })
  );
}

module.exports = {
  isRedisConfigured,
  getRedisClient,
  createBullConnection,
  checkRedisReadiness,
  closeRedis,
};
