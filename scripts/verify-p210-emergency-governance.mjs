import fs from 'node:fs';
import path from 'node:path';
const root=process.argv[2]||process.cwd();
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sql=read('database/migrations/202611280132-gr7-p210-emergency-controls-sla-and-breakglass.sql');
const lib=read('scripts/p210-emergency-governance-lib.mjs');
const repo=read('backend/api/src/platform/audit-integrity-p210-repository.mjs');
const routes=read('backend/api/src/platform/audit-integrity-p210-routes.ts');
const server=read('backend/api/src/server.ts');
const tests=read('scripts/p210-emergency-governance.test.mjs');
const checks=[
 ['emergency control is scoped to exactly one provider',lib.includes('scope.providerCodes.length!==1')&&lib.includes('EMERGENCY_SCOPE_PROVIDER_MISMATCH')],
 ['emergency disable requires the complete provider action gate',lib.includes('EMERGENCY_ACTION_SCOPE_INCOMPLETE')],
 ['emergency control uses bounded expiry and a reason',lib.includes('MAX_FUTURE_MS')&&lib.includes('EMERGENCY_EXPIRY_INVALID')],
 ['approval requires an independent recent-MFA operator',lib.includes('EMERGENCY_SEPARATION_OF_DUTIES_REQUIRED')],
 ['reenable request and approval reject expired target controls',repo.includes("operation='DISABLE' AND expires_at>now() FOR UPDATE")&&repo.includes("status='ACTIVE' AND expires_at>now() RETURNING id")],
 ['provider effective state is tenant scoped',repo.includes('EMERGENCY_DISABLED')&&repo.includes('WHERE p.tenant_id=:tenantId')],
 ['SLA validates severity and ordered deadline clocks',lib.includes('SLA_CLOCKS_INVALID')&&lib.includes('ACKNOWLEDGEMENT_OVERDUE')],
 ['SLA escalation enqueue is idempotent',repo.includes('ON CONFLICT(tenant_id,idempotency_key) DO NOTHING')],
 ['delivery receipt records attempts and outcome',repo.includes('recordEscalationReceipt')&&repo.includes('delivery_receipt=:receipt')],
 ['break-glass lifetime is capped and two approvals required',lib.includes('MAX_BREAKGLASS_MS')&&lib.includes('approvalsRequired:2')],
 ['break-glass assertion checks tenant, scope, action and expiry',lib.includes('BREAKGLASS_SCOPE_DENIED')&&repo.includes('ACCESS_ASSERTED')],
 ['all seven P210 tables force tenant RLS',sql.includes('FORCE ROW LEVEL SECURITY')&&['emergency_controls','emergency_events','incident_sla_policies','escalation_outbox','breakglass_grants','breakglass_approvals','breakglass_events'].every(x=>sql.includes('evidence_audit_p210_'+x))],
 ['emergency and break-glass histories are append-only',sql.includes('reject_p210_history_mutation')&&sql.includes('BEFORE UPDATE OR DELETE')],
 ['permission catalogue is extended without role auto-grants',sql.includes('INSERT INTO identity.permissions(code,description)')&&sql.includes('ON CONFLICT(code) DO NOTHING')],
 ['API routes require recent MFA and persisted permissions',routes.includes('requireRecentMfa')&&routes.includes('requirePlatformPermission')&&routes.includes('permissions:[permission]')],
 ['P210 router is mounted and unit cases cover the three features',server.includes('auditIntegrityP210Router')&&tests.includes('two independent approvers')&&tests.includes('SLA evaluator emits only')]
];
const result={phase:'P210',checks:checks.map(([name,ok])=>({name,status:ok?'PASS':'FAIL'})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,execution:'SOURCE_CONTRACT_ONLY',unitTests:{authored:8,executed:0},runtimeValidated:false,readiness:'BLOCKED'};
console.log(JSON.stringify(result,null,2));
process.exitCode=result.failed?1:0;