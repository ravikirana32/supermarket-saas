import { spawnSync } from 'node:child_process';
const scripts = ['notification-oncall-p136-recovery-breach-escalation-sla-contract-probe.mjs', 'verify-p135-oncall-recovery-breach-escalation.mjs'];
for (const script of scripts) { const result = spawnSync(process.execPath, [`backend/api/scripts/${script}`], { stdio: 'inherit' }); if (result.status !== 0) process.exit(result.status ?? 1); }
console.log(`P136 and P114-P135 regression: ${scripts.length}/${scripts.length} suites PASS`);
