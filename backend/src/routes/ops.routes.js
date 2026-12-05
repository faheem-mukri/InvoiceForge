const express = require("express");
const { authLimiter } = require("../middleware/authRateLimit");
const requireOpsAdmin = require("../middleware/requireOpsAdmin");
const {
  opsLogin,
  opsLogout,
  opsMe,
  opsMonitoring,
  opsUsers,
  opsAuditLogs,
} = require("../controllers/ops.controller");

const router = express.Router();

router.post("/auth/login", authLimiter, opsLogin);
router.post("/auth/logout", opsLogout);

router.use(requireOpsAdmin);

router.get("/auth/me", opsMe);
router.get("/monitoring", opsMonitoring);
router.get("/users", opsUsers);
router.get("/audit-logs", opsAuditLogs);

module.exports = router;
