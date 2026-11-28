import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";
import { generateRefundDisputeDeadlineAlerts } from "../src/billing/refund-recovery-service.js";

const pollMs = Math.min(Math.max(Number(process.env.REFUND_DISPUTE_DEADLINE_POLL_MS ?? 300000), 30000), 3600000);
let running = true;
process.on("SIGINT", () => { running = false; });
process.on("SIGTERM", () => { running = false; });

async function runOnce() {
  const tenants = await sequelize.query<{ id: string }>(
    "SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",
    { type: QueryTypes.SELECT }
  );
  let created = 0;
  for (const tenant of tenants) {
    const result = await generateRefundDisputeDeadlineAlerts(tenant.id);
    created += result.created;
  }
  if (created) process.stdout.write(`Created ${created} refund dispute deadline alert(s)\n`);
}

try {
  while (running) {
    await runOnce();
    await new Promise(resolve => setTimeout(resolve, pollMs));
  }
} finally {
  await sequelize.close();
}
