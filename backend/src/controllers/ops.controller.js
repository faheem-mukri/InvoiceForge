const { setOpsCookie, clearOpsCookie } = require("../utils/cookies");
const logger = require("../utils/logger");
const {
  isOpsConfigured,
  verifyOpsCredentials,
  diagnoseOpsMismatch,
  signOpsToken,
} = require("../services/opsAuth.service");
const {
  getMonitoringSnapshot,
  listUsers,
  listAuditLogs,
} = require("../services/ops.service");

async function opsLogin(req, res) {
  if (!isOpsConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        code: "OPS_NOT_CONFIGURED",
        message: "Server-side ops admin credentials are not configured.",
      },
    });
  }

  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({
      success: false,
      error: { code: "MISSING_FIELD", message: "Username and password are required." },
    });
  }

  try {
    const validUser = await verifyOpsCredentials(username, password);
    if (!validUser) {
      const reason = await diagnoseOpsMismatch(username, password).catch(() => "unknown");
      logger.warn("Failed ops admin login attempt", {
        ip: req.ip,
        reason,
        requestId: req.requestId,
      });
      return res.status(401).json({
        success: false,
        error: { code: "INVALID_CREDENTIALS", message: "Invalid operator credentials." },
      });
    }

    const token = signOpsToken(validUser);
    setOpsCookie(res, token);
    logger.info("Ops admin signed in", { username: validUser, requestId: req.requestId });

    return res.json({
      success: true,
      data: { username: validUser, scope: "ops_admin" },
    });
  } catch (err) {
    logger.error("Ops login error", { err, requestId: req.requestId });
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not complete ops sign-in." },
    });
  }
}

function opsLogout(_req, res) {
  clearOpsCookie(res);
  return res.json({ success: true });
}

function opsMe(req, res) {
  return res.json({ success: true, data: req.opsAdmin });
}

async function opsMonitoring(req, res) {
  try {
    const data = await getMonitoringSnapshot();
    return res.json({ success: true, data });
  } catch (err) {
    logger.error("Ops monitoring error", { err, requestId: req.requestId });
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not load monitoring telemetry." },
    });
  }
}

async function opsUsers(req, res) {
  try {
    const data = await listUsers({
      q: req.query.q || null,
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.json({ success: true, data });
  } catch (err) {
    logger.error("Ops users error", { err, requestId: req.requestId });
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not load users." },
    });
  }
}

async function opsAuditLogs(req, res) {
  try {
    const data = await listAuditLogs({
      entityType: req.query.entityType || null,
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.json({ success: true, data });
  } catch (err) {
    logger.error("Ops audit logs error", { err, requestId: req.requestId });
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not load audit logs." },
    });
  }
}

module.exports = {
  opsLogin,
  opsLogout,
  opsMe,
  opsMonitoring,
  opsUsers,
  opsAuditLogs,
};
