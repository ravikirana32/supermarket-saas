import { spawnSync } from 'node:child_process';
const scripts=['notification-oncall-p138-recovery-progress-escalation-contract-probe.mjs','verify-p137-oncall-recovery-progress.mjs'];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
console.log(`P138 and P114-P137 regression wrapper: ${scripts.length}/${scripts.length} suites PASS`);
