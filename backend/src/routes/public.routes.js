const express = require("express");
const { paySuccess, payCancel } = require("../controllers/public.controller");

const router = express.Router();

// Generic Stripe redirect result pages (contain zero invoice data).
router.get("/pay/success", paySuccess);
router.get("/pay/cancel", payCancel);

// All stored invoices are strictly private — reject any public invoice route.
router.use("/invoices", (_req, res) =>
  res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Not found." },
  })
);

module.exports = router;
