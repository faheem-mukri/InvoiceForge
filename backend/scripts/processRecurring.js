require("dotenv").config({ path: require("path").join(__dirname, "../.env") });

const pool = require("../src/db");
const logger = require("../src/utils/logger");
const { processDueRecurring } = require("../src/services/recurring.service");

async function main() {
  const result = await processDueRecurring();
  logger.info("Recurring invoice run complete", result);
  await pool.end();
}

main().catch(async (err) => {
  logger.error("Recurring invoice run failed", { err });
  try {
    await pool.end();
  } catch {}
  process.exit(1);
});
