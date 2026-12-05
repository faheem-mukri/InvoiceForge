const express = require("express");
const requireAuth = require("../middleware/requireAuth");
const { list, create, update, remove, runDue } = require("../controllers/recurring.controller");

const router = express.Router();

router.use(requireAuth);
router.get("/", list);
router.post("/", create);
router.post("/run", runDue);
router.put("/:id", update);
router.delete("/:id", remove);

module.exports = router;
