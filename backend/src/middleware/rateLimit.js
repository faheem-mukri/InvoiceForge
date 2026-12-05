/**
 * Bounded fixed-window rate limiter with optional Redis shared backing store.
 *
 * When a Redis client is registered (see services/redis.js), counters are
 * stored centrally in Redis so rate limits apply consistently across multiple
 * backend replicas. When Redis is unavailable or unconfigured, falls back cleanly
 * to a bounded in-memory Map with periodic expired-entry pruning.
 */
let sharedRedisGetter = null;

function registerRedisStore(getter) {
  sharedRedisGetter = getter;
}

const MAX_LOCAL_KEYS = 10_000;

function rateLimit({
  windowMs = 60_000,
  max = 10,
  prefix = "rl",
  keyGenerator = null,
  skip = () => process.env.DISABLE_RATE_LIMIT === "true",
} = {}) {
  const hits = new Map();
  let lastPrune = Date.now();

  function pruneExpired(now) {
    if (now - lastPrune < windowMs && hits.size < MAX_LOCAL_KEYS) return;
    lastPrune = now;
    for (const [k, entry] of hits.entries()) {
      if (now > entry.resetAt) hits.delete(k);
    }
    while (hits.size >= MAX_LOCAL_KEYS) {
      const oldestKey = hits.keys().next().value;
      if (!oldestKey) break;
      hits.delete(oldestKey);
    }
  }

  return async function rateLimitMiddleware(req, res, next) {
    try {
      if (skip && skip(req)) return next();

      const resolvedMax = typeof max === "function" ? Number(max(req)) : Number(max);
      const rawKey = keyGenerator
        ? keyGenerator(req)
        : req.ip || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown";
      const key = `${prefix}:${String(rawKey)}`;

      const redis = sharedRedisGetter ? sharedRedisGetter() : null;
      if (redis && redis.status === "ready") {
        try {
          const count = await redis.incr(key);
          if (count === 1) {
            await redis.pexpire(key, windowMs);
          }
          if (count > resolvedMax) {
            const pttl = await redis.pttl(key);
            const retryAfter = Math.max(1, Math.ceil((pttl > 0 ? pttl : windowMs) / 1000));
            res.setHeader("Retry-After", String(retryAfter));
            return res.status(429).json({
              success: false,
              error: {
                code: "RATE_LIMITED",
                message: "Too many requests. Please try again shortly.",
              },
            });
          }
          return next();
        } catch {
          // Fall back to process-local limiter if Redis transiently errors.
        }
      }

      const now = Date.now();
      pruneExpired(now);

      let entry = hits.get(key);
      if (!entry || now > entry.resetAt) {
        entry = { count: 0, resetAt: now + windowMs };
        hits.set(key, entry);
      }

      entry.count += 1;

      if (entry.count > resolvedMax) {
        const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        res.setHeader("Retry-After", String(retryAfter));
        return res.status(429).json({
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Too many requests. Please try again shortly.",
          },
        });
      }

      return next();
    } catch {
      return next();
    }
  };
}

module.exports = rateLimit;
module.exports.registerRedisStore = registerRedisStore;
