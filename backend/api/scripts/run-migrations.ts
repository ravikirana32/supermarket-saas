import { runMigrations } from "../src/db/migration-runner.js";
import { sequelize } from "../src/db/index.js";

try {
  await runMigrations();
  process.stdout.write("Database migrations completed successfully.\n");
} finally {
  await sequelize.close();
}
