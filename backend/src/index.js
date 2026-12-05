require("dotenv").config();
const { validateEnv } = require("./utils/env");
const logger = require("./utils/logger");
const pool = require("./db");
const app = require("./app");

validateEnv();

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  logger.info("Server started", { port: PORT, env: process.env.NODE_ENV || "development" });
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info("Graceful shutdown initiated", { signal });

  const forceTimer = setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  try {
    await new Promise((resolve) => server.close(resolve));
    if (typeof app.closeBackgroundConnections === "function") {
      await app.closeBackgroundConnections();
    }
    await pool.end();
    logger.info("Shutdown complete");
    process.exit(0);
  } catch (err) {
    logger.error("Error during shutdown", { err });
    process.exit(1);
  }
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
