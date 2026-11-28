import fs from"node:fs";import path from"node:path";const root=process.argv[2]||process.cwd(),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const repo=read("backend/api/src/platform/audit-integrity-p212-repository.mjs"),client=read("backend/api/src/billing/refund-dispute-evidence-provider-client.ts"),service=read("backend/api/src/billing/refund-dispute-evidence-submission.ts"),route=read("backend/api/src/platform/audit-integrity-p212-routes.ts"),server=read("backend/api/src/server.ts"),sql=read("database/migrations/202611280134-gr7-p212-provider-operation-evidence.sql"),rollback=read("database/migrations/rollback/202611280134-gr7-p212-provider-operation-evidence.rollback.sql"),unit=read("backend/api/src/platform/audit-integrity-p212-repository.test.mjs"),clientTest=read("backend/api/src/billing/refund-dispute-evidence-provider-client.test.ts"),pkg=read("backend/api/package.json");
const checks=[
["provider registry row is share-locked for duration of provider I/O",repo.includes("provider_registry")&&repo.includes("FOR SHARE")&&repo.includes("await operation()")],
["all emergency-control rows are locked to serialize approval races",repo.includes("p210_emergency_controls")&&repo.includes("FOR SHARE")],
["break-glass grant row is locked and scope checked",repo.includes("p210_breakglass_grants")&&repo.includes("grant.scope?.providerCodes")],
["provider endpoint origin must match registered origin",repo.includes("P212_PROVIDER_ENDPOINT_MISMATCH")],
["operation outcome evidence is persisted after provider I/O",repo.includes("evidence_audit_p212_provider_operation_events")&&repo.includes("duration_ms")],
["provider submit requires gate and executes write inside gate",client.includes("P212_PROVIDER_OPERATION_GATE_REQUIRED")&&client.includes('gate("provider.write"')],
["provider status lookup requires gate and executes read inside gate",client.includes('gate("provider.read"')],
["refund dispute submit path injects tenant/provider/actor gate",service.includes("providerOperationExecutor(tenantId, source.dispute.provider_code, actorId")&&service.includes("}, executeProviderOperation)")],
["refund dispute reconciliation path injects provider read gate",service.includes("providerOperationExecutor(tenantId, record.provider_code, actorId")],
["operation history API is permission protected",route.includes("provider.operation_history.read")],
["server mounts P212 router",server.includes("auditIntegrityP212Router")],
["migration enforces forced RLS and append-only history",sql.includes("FORCE ROW LEVEL SECURITY")&&sql.includes("BEFORE UPDATE OR DELETE")],
["rollback is supplied",rollback.includes("DROP TABLE")],
["repository tests cover locking, deny, endpoint and break-glass",unit.includes("share-locked")&&unit.includes("emergency disable")&&unit.includes("endpoint mismatch")&&unit.includes("break-glass")],
["client tests prove no fetch without authorization",clientTest.includes("not.toHaveBeenCalled()")&&clientTest.includes("P212_PROVIDER_OPERATION_GATE_REQUIRED")],
["test and verifier commands registered",pkg.includes("verify:p212-provider-runtime")&&pkg.includes("test:p212-provider-runtime")]
];
const result={phase:"P212",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,execution:"SOURCE_CONTRACT_ONLY",unitTests:{repository:4,providerClient:6,executed:0},migrationApplied:false,postgresqlRlsValidated:false,providerNetworkRuntimeValidated:false,readiness:"BLOCKED"};console.log(JSON.stringify(result,null,2));process.exitCode=result.failed?1:0;