/**
 * Safely generates server-side Ops Admin (.env) config without shell quoting bugs.
 * Usage: npm run ops:hash
 */
const crypto = require("crypto");
const readline = require("readline");
const bcrypt = require("bcrypt");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function ask(q) {
  return new Promise((resolve) => rl.question(q, resolve));
}

(async () => {
  try {
    const usernameInput = await ask("Ops admin username (default ops-admin): ");
    const username = (usernameInput || "ops-admin").trim().toLowerCase();
    const password = await ask("Ops admin password: ");

    if (!password || password.length < 8) {
      console.error("Error: please enter a password with at least 8 characters.");
      process.exitCode = 1;
      return;
    }

    const hash = await bcrypt.hash(password, 12);
    const secret = crypto.randomBytes(32).toString("hex");

    console.log("\nCopy these lines into backend/.env (and restart the backend):\n");
    console.log(`OPS_ADMIN_USERNAME=${username}`);
    console.log(`OPS_ADMIN_PASSWORD_HASH=${hash}`);
    console.log(`OPS_ADMIN_SECRET=${secret}\n`);
  } finally {
    rl.close();
  }
})();
