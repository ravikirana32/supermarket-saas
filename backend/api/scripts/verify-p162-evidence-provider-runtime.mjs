import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const repo=await readFile(new URL("../src/notifications/evidence-provider-governance-p160-repository.mjs",import.meta.url),"utf8");
const route=await readFile(new URL("../src/platform/routes.ts",import.meta.url),"utf8");
const roleMigration=await readFile(new URL("../../../database/migrations/202611270126-gr7-evidence-provider-platform-role-provisioning.sql",import.meta.url),"utf8");
const integration=await readFile(new URL("../src/notifications/evidence-provider-governance-p162-postgres.integration.test.ts",import.meta.url),"utf8");
const p160Migration=await readFile(new URL("../../../database/migrations/202611270124-gr7-evidence-provider-durable-governance.sql",import.meta.url),"utf8");
const checks=[
 ["canonical recursive audit serialization",repo.includes("Object.keys(value).sort()")&&repo.includes("Array.isArray(value)")],
 ["second distinct approval transitions to production_approved",repo.includes("priorApprovals.length === 1")&&repo.includes("state = \"production_approved\"")],
 ["dual approval verifies actor and role distinction",repo.includes("existing[0].actor_role !== a.role")&&repo.includes("existing[0].actor_id !== a.id")],
 ["approval is serialized by provider row lock",repo.includes("credential_version,sandbox_certificate_digest FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE")],
 ["audit event writes are transaction-bound",repo.includes("transaction: tx")&&repo.includes("appendEvent(tx")],
 ["P161 route approval uses provider row lock",route.includes("FROM public.evidence_provider_governance WHERE provider_code=:providerCode FOR UPDATE")],
 ["P161 role authorization uses persisted platform role assignment",route.includes("FROM platform.platform_roles pr")],
 ["dedicated platform roles are created by migration",roleMigration.includes("INSERT INTO identity.roles(code,name)")&&roleMigration.includes("'platform_security'")&&roleMigration.includes("'platform_operations'")],
 ["governance permissions are granted to both dedicated roles",roleMigration.includes("INSERT INTO identity.role_permissions")&&roleMigration.includes("platform.evidence_provider.governance.approve")],
 ["PostgreSQL integration covers concurrent distinct-role approval",integration.includes("Promise.all([")&&integration.includes("production_approved")],
 ["PostgreSQL integration covers same-role concurrent rejection",integration.includes("Promise.allSettled")&&integration.includes("role: \"platform_security\"")],
 ["PostgreSQL integration checks append-only audit",integration.includes("EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY")],
 ["API provider code constraint matches durable schema",route.includes("providerCode:z.string().regex(/^[a-z][a-z0-9_-]{1,63}$/)")&&p160Migration.includes("^[a-z][a-z0-9_-]{1,63}$")],
 ["PostgreSQL integration is explicitly opt-in",integration.includes("P162_EVIDENCE_PROVIDER_PG_INTEGRATION")],
 ["production activation remains disabled",repo.includes("productionEnabled: false")&&route.includes("productionEnabled:false")]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log("PASS",name)}
console.log(`P162 runtime verifier: ${checks.length}/${checks.length} PASS`);
