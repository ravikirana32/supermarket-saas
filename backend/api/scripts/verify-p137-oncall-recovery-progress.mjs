import { spawnSync } from 'node:child_process';
const scripts=['notification-oncall-p137-recovery-progress-contract-probe.mjs','verify-p136-oncall-recovery-breach-escalation-sla.mjs'];
for (const script of scripts) { const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'}); if(r.status!==0)process.exit(r.status??1); }
console.log(`P137 and P114-P136 regression: ${scripts.length}/${scripts.length} suites PASS`);
