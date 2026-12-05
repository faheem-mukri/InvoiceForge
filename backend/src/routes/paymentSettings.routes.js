const express = require("express");
const requireAuth = require("../middleware/requireAuth");
const {
  get,
  update,
  stripeConnect,
  stripeStatus,
  stripeDisconnect,
  razorpayConnect,
  razorpayDisconnect,
  paypalConnect,
  paypalDisconnect,
  wiseConnect,
  wiseDisconnect,
} = require("../controllers/paymentSettings.controller");

const router = express.Router();

router.get("/", requireAuth, get);
router.put("/", requireAuth, update);

router.post("/stripe/connect", requireAuth, stripeConnect);
router.get("/stripe/status", requireAuth, stripeStatus);
router.post("/stripe/disconnect", requireAuth, stripeDisconnect);

router.post("/razorpay/connect", requireAuth, razorpayConnect);
router.post("/razorpay/disconnect", requireAuth, razorpayDisconnect);

router.post("/paypal/connect", requireAuth, paypalConnect);
router.post("/paypal/disconnect", requireAuth, paypalDisconnect);

router.post("/wise/connect", requireAuth, wiseConnect);
router.post("/wise/disconnect", requireAuth, wiseDisconnect);

module.exports = router;
