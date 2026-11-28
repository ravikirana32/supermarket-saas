import { QueryTypes } from "sequelize";
import { sequelize } from "../src/db/index.js";

try {
  const escalations = await sequelize.query<{ task_id: string; escalation_id: string; escalation_type: string }>(
    "SELECT * FROM identity.run_oncall_manual_repair_sla_escalations()",
    { type: QueryTypes.SELECT }
  );
  const dispatches = await sequelize.query<{ dispatch_id: string; escalation_id: string; outbox_id: string | null; dispatch_status: string }>(
    "SELECT * FROM identity.run_oncall_manual_repair_sla_notification_dispatch()",
    { type: QueryTypes.SELECT }
  );
  process.stdout.write(JSON.stringify({
    detected: escalations.length,
    dispatchesQueued: dispatches.filter(row => row.dispatch_status === "queued").length,
    noRecipient: dispatches.filter(row => row.dispatch_status === "no_recipient").length,
    escalations,
    dispatches,
    delivery: "outbox-enqueued-provider-delivery-pending"
  }) + "\n");
} catch (error) {
  process.stderr.write((error instanceof Error ? error.message : "MANUAL_REPAIR_SLA_DISPATCH_FAILED") + "\n");
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
