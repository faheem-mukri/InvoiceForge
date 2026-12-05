const express = require("express");
const requireAuth = require("../middleware/requireAuth");
const { overview, exportReport } = require("../controllers/analytics.controller");

const router = express.Router();

router.get("/", requireAuth, overview);
router.get("/export", requireAuth, exportReport);

module.exports = router;
