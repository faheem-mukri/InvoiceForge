const {
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
  processDueRecurring,
} = require("../services/recurring.service");

const VALIDATION_ERRORS = {
  TITLE_REQUIRED: "Schedule title is required.",
  INVALID_FREQUENCY: "Frequency must be WEEKLY, MONTHLY, or QUARTERLY.",
  INVALID_NEXT_RUN_AT: "Next run date must be formatted as YYYY-MM-DD.",
  INVALID_TEMPLATE_TYPE: "Template invoice type must be PRODUCT or SERVICE.",
  CLIENT_REQUIRED: "Select a client or provide a client name.",
  CLIENT_NOT_FOUND: "Selected client was not found.",
  INVALID_ITEMS: "At least one line item is required.",
  INVALID_ITEM: "Each line item must include a description.",
  INVALID_QUANTITY: "Line item quantity must be greater than zero.",
  INVALID_PRICE: "Line item price cannot be negative.",
};

async function list(req, res) {
  try {
    const schedules = await listRecurring(req.user.id);
    return res.json({ success: true, data: schedules });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not load recurring schedules." },
    });
  }
}

async function create(req, res) {
  try {
    const created = await createRecurring(req.user.id, req.body);
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    if (VALIDATION_ERRORS[err.message]) {
      const status = err.message === "CLIENT_NOT_FOUND" ? 404 : 422;
      return res.status(status).json({
        success: false,
        error: { code: err.message, message: VALIDATION_ERRORS[err.message] },
      });
    }
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not create recurring schedule." },
    });
  }
}

async function update(req, res) {
  try {
    const updated = await updateRecurring(req.user.id, req.params.id, req.body);
    return res.json({ success: true, data: updated });
  } catch (err) {
    if (err.message === "RECURRING_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        error: { code: err.message, message: "Recurring schedule not found." },
      });
    }
    if (VALIDATION_ERRORS[err.message]) {
      return res.status(422).json({
        success: false,
        error: { code: err.message, message: VALIDATION_ERRORS[err.message] },
      });
    }
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not update recurring schedule." },
    });
  }
}

async function remove(req, res) {
  try {
    await deleteRecurring(req.user.id, req.params.id);
    return res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    if (err.message === "RECURRING_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        error: { code: err.message, message: "Recurring schedule not found." },
      });
    }
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not delete recurring schedule." },
    });
  }
}

async function runDue(req, res) {
  try {
    const summary = await processDueRecurring(req.user.id);
    return res.json({ success: true, data: summary });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not process recurring schedules." },
    });
  }
}

module.exports = { list, create, update, remove, runDue };
