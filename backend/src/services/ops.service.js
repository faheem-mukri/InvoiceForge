const pool = require("../db");
const { isRedisConfigured, checkRedisReadiness } = require("./redis");
const { getQueueStats } = require("../queues/emailQueue");

/**
 * Aggregates high-level platform metrics (users, invoices by status, payment volume)
 * across all accounts for the isolated server-side /ops monitoring portal.
 */
async function getPlatformOverview() {
  const [usersRes, invoicesRes, paymentsRes] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*) AS total_users,
        COUNT(*) FILTER (WHERE deleted_at IS NULL) AS active_users,
        COUNT(*) FILTER (WHERE deleted_at IS NOT NULL) AS deleted_users,
        COUNT(*) FILTER (WHERE last_login_at >= now() - INTERVAL '30 days' AND deleted_at IS NULL) AS active_30d
      FROM users
    `),
    pool.query(`
      SELECT status, COUNT(*) AS count
      FROM invoices
      WHERE deleted_at IS NULL
      GROUP BY status
    `),
    pool.query(`
      SELECT status, provider, currency, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS volume
      FROM payments
      GROUP BY status, provider, currency
    `),
  ]);

  const u = usersRes.rows[0] || {};
  const invoiceCounts = { DRAFT: 0, SENT: 0, PAID: 0, OVERDUE: 0, CANCELLED: 0, total: 0 };
  for (const row of invoicesRes.rows) {
    const c = parseInt(row.count, 10) || 0;
    invoiceCounts[row.status] = c;
    invoiceCounts.total += c;
  }

  return {
    users: {
      total: parseInt(u.total_users, 10) || 0,
      active: parseInt(u.active_users, 10) || 0,
      pendingDeletion: parseInt(u.deleted_users, 10) || 0,
      active30d: parseInt(u.active_30d, 10) || 0,
    },
    invoices: invoiceCounts,
    payments: paymentsRes.rows.map((r) => ({
      status: r.status,
      provider: r.provider,
      currency: r.currency,
      count: parseInt(r.count, 10) || 0,
      volume: parseInt(r.volume, 10) || 0,
    })),
  };
}

/**
 * Lists registered accounts with non-sensitive profile summary & invoice counts.
 */
async function listUsers({ q, page = 1, limit = 20 } = {}) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (safePage - 1) * safeLimit;

  const params = [];
  let where = "1=1";
  if (q) {
    params.push(`%${q}%`);
    where = `(u.email ILIKE $1 OR COALESCE(u.first_name, '') ILIKE $1 OR COALESCE(u.last_name, '') ILIKE $1)`;
  }

  const [rowsRes, countRes] = await Promise.all([
    pool.query(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.auth_provider,
              u.two_factor_enabled, u.created_at, u.last_login_at, u.deleted_at,
              COUNT(i.id) FILTER (WHERE i.deleted_at IS NULL)::int AS invoice_count
       FROM users u
       LEFT JOIN invoices i ON i.user_id = u.id
       WHERE ${where}
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, safeLimit, offset]
    ),
    pool.query(`SELECT COUNT(*) FROM users u WHERE ${where}`, params),
  ]);

  const total = parseInt(countRes.rows[0].count, 10) || 0;
  return {
    users: rowsRes.rows,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      hasNextPage: safePage * safeLimit < total,
      hasPrevPage: safePage > 1,
    },
  };
}

/**
 * Lists recent platform audit events, optionally filtered by entity_type.
 */
async function listAuditLogs({ entityType, page = 1, limit = 25 } = {}) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
  const offset = (safePage - 1) * safeLimit;

  const params = [];
  let where = "1=1";
  if (entityType && ["INVOICE", "PAYMENT", "CLIENT", "USER"].includes(entityType)) {
    params.push(entityType);
    where = `a.entity_type = $1`;
  }

  const [rowsRes, countRes] = await Promise.all([
    pool.query(
      `SELECT a.id, a.entity_type, a.entity_id, a.action, a.metadata, a.created_at,
              u.email AS actor_email
       FROM audit_log a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE ${where}
       ORDER BY a.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, safeLimit, offset]
    ),
    pool.query(`SELECT COUNT(*) FROM audit_log a WHERE ${where}`, params),
  ]);

  const total = parseInt(countRes.rows[0].count, 10) || 0;
  return {
    logs: rowsRes.rows,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      hasNextPage: safePage * safeLimit < total,
      hasPrevPage: safePage > 1,
    },
  };
}

/**
 * Collects live runtime, PostgreSQL, Redis, queue, failed email, and payment telemetry.
 */
async function getMonitoringSnapshot() {
  const dbStart = Date.now();
  let dbHealth = { ok: false, latencyMs: null, sizeBytes: null, activeConnections: null };

  try {
    const [statRes] = await Promise.all([
      pool.query(`
        SELECT
          pg_database_size(current_database())::bigint AS size_bytes,
          (SELECT COUNT(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS active_connections
      `),
    ]);
    const row = statRes.rows[0] || {};
    dbHealth = {
      ok: true,
      latencyMs: Date.now() - dbStart,
      sizeBytes: Number(row.size_bytes) || 0,
      activeConnections: Number(row.active_connections) || 0,
    };
  } catch (err) {
    dbHealth = { ok: false, latencyMs: Date.now() - dbStart, error: err.message };
  }

  const [redisStatus, queues, overview, failedEmailsRes, recentPaymentsRes] = await Promise.all([
    isRedisConfigured() ? checkRedisReadiness() : Promise.resolve("not_configured"),
    getQueueStats(),
    getPlatformOverview(),
    pool.query(`
      SELECT i.id, i.invoice_number, i.client_email, i.total_amount, i.currency, i.updated_at,
             u.email AS owner_email
      FROM invoices i
      JOIN users u ON u.id = i.user_id
      WHERE i.delivery_status = 'FAILED' AND i.deleted_at IS NULL
      ORDER BY i.updated_at DESC
      LIMIT 15
    `),
    pool.query(`
      SELECT p.id, p.provider, p.method, p.status, p.amount, p.currency, p.created_at,
             i.invoice_number
      FROM payments p
      LEFT JOIN invoices i ON i.id = p.invoice_id
      ORDER BY p.created_at DESC
      LIMIT 15
    `),
  ]);

  const mem = process.memoryUsage();

  return {
    checkedAt: new Date().toISOString(),
    runtime: {
      nodeVersion: process.version,
      env: process.env.NODE_ENV || "development",
      uptimeSeconds: Math.round(process.uptime()),
      pid: process.pid,
      memoryMb: {
        rss: Math.round(mem.rss / (1024 * 1024)),
        heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
        heapTotal: Math.round(mem.heapTotal / (1024 * 1024)),
      },
    },
    database: dbHealth,
    redis: {
      configured: isRedisConfigured(),
      status: redisStatus,
    },
    queues,
    overview,
    failedDeliveries: failedEmailsRes.rows,
    recentPayments: recentPaymentsRes.rows,
  };
}

module.exports = {
  getMonitoringSnapshot,
  listUsers,
  listAuditLogs,
};
