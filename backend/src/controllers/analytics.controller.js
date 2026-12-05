const {
  getAnalytics,
  buildExcelReport,
  buildCsvReport,
} = require("../services/analytics.service");

async function overview(req, res) {
  try {
    const { month, from, to, months } = req.query;
    const data = await getAnalytics(req.user.id, { month, from, to, months });
    // Omit full invoice rows from the overview payload to keep it lean;
    // the full register is streamed on /analytics/export.
    const { invoices: _invoices, ...summaryPayload } = data;
    return res.json({ success: true, data: summaryPayload });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not load analytics." },
    });
  }
}

async function exportReport(req, res) {
  try {
    const { month, from, to, months, format = "xlsx" } = req.query;
    if (format === "csv") {
      const { csv, filename } = await buildCsvReport(req.user.id, { month, from, to, months });
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.send(csv);
    }

    const { buffer, filename } = await buildExcelReport(req.user.id, { month, from, to, months });
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(buffer);
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not export report." },
    });
  }
}

module.exports = { overview, exportReport };
