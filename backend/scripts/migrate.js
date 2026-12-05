/**
 * Versioned SQL migration runner for PostgreSQL.
 *
 * Tracks applied migration files inside `schema_migrations` so existing
 * production databases can upgrade incrementally inside transactions.
 *
 * Usage: npm run db:migrate
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("../src/db");

const MIGRATIONS_DIR = path.resolve(__dirname, "..", "db", "migrations");

async function runMigrations() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT now()
      )
    `);

    const appliedRes = await client.query(`SELECT filename FROM schema_migrations`);
    const applied = new Set(appliedRes.rows.map((r) => r.filename));

    const files = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    let count = 0;
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(`INSERT INTO schema_migrations (filename) VALUES ($1)`, [file]);
        await client.query("COMMIT");
        console.log(`Applied migration: ${file}`);
        count += 1;
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log(count === 0 ? "Database schema is up to date." : `Applied ${count} migration(s).`);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error("Migration failed:", err.message);
  process.exit(1);
});
