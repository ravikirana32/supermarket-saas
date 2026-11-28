import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { QueryTypes } from "sequelize";
import { sequelize } from "./index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, "../../../../database/migrations");
const LOCK_KEY = 7419202601;

/**
 * Ordered bootstrap runner with PostgreSQL advisory lock and checksum drift
 * detection. Run with a dedicated migration DB role. Rollbacks remain explicit
 * operator-managed scripts; never use sequelize.sync().
 */
export async function runMigrations(): Promise<void> {
  const connection = await sequelize.connectionManager.getConnection({ type: "WRITE" });
  try {
    await sequelize.query("SELECT pg_advisory_lock(:key)", { replacements: { key: LOCK_KEY }, connection });
    await sequelize.query(`CREATE TABLE IF NOT EXISTS public.schema_migrations (
      filename text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`, { connection });
    const files = (await readdir(migrationsDir)).filter(name => name.endsWith(".sql")).sort();
    for (const filename of files) {
      const sql = (await readFile(path.join(migrationsDir, filename), "utf8"))
        .replace(/^\\s*BEGIN\\s*;?/i, "").replace(/COMMIT\\s*;?\\s*$/i, "");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const existing = await sequelize.query<{ filename: string; checksum: string }>(
        "SELECT filename, checksum FROM public.schema_migrations WHERE filename = :filename",
        { replacements: { filename }, type: QueryTypes.SELECT, connection }
      );
      if (existing.length) {
        if (existing[0].checksum !== checksum) throw new Error(`MIGRATION_CHECKSUM_MISMATCH:${filename}`);
        continue;
      }
      await sequelize.transaction(async transaction => {
        await sequelize.query(sql, { transaction });
        await sequelize.query(
          "INSERT INTO public.schema_migrations(filename, checksum) VALUES (:filename, :checksum)",
          { replacements: { filename, checksum }, transaction }
        );
      });
    }
  } finally {
    try { await sequelize.query("SELECT pg_advisory_unlock(:key)", { replacements: { key: LOCK_KEY }, connection }); }
    finally { await sequelize.connectionManager.releaseConnection(connection); }
  }
}
