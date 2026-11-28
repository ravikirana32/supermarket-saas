import { spawnSync } from 'node:child_process';
const scripts=[
 'notification-oncall-p134-recovery-sla-contract-probe.mjs',
 'verify-p133-oncall-recovery-ownership.mjs','verify-p132-oncall-recovery-queue.mjs',
 'verify-p131-oncall-escalation-decisions.mjs','verify-p130-oncall-responder-execution.mjs',
 'verify-p129-oncall-escalation-policies.mjs','verify-p128-oncall-health-incidents.mjs',
 'verify-p127-oncall-worker-health.mjs','verify-p126-oncall-worker-history.mjs',
 'verify-p125-oncall-worker-observability.mjs','verify-p124-oncall-worker-lifecycle.mjs',
 'verify-p123-oncall-multiworker-rls.mjs','verify-p122-oncall-postgres-recovery.mjs',
 'verify-p121-oncall-fault-injection.mjs','verify-p120-oncall-worker-recovery.mjs',
 'verify-p119-oncall-capacity-concurrency.mjs','verify-p118-oncall-capacity-selection.mjs',
 'verify-p117-oncall-capacity-routing.mjs','verify-p116-handover-analytics.mjs',
 'verify-p115-notification-handover-ack.mjs','verify-p114-notification-oncall-handover.mjs'
];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
console.log(`P134 and historical GR-07 regression: ${scripts.length}/${scripts.length} suites PASS`);
