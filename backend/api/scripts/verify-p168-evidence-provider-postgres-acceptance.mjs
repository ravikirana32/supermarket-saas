import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const integration = await readFile(new URL("../src/notifications/evidence-provider-governance-p168-postgres.integration.test.ts", import.meta.url), "utf8");
const repository = await readFile(new URL("../src/notifications/evidence-provider-governance-p160-repository.mjs", import.meta.url), "utf8");
const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const checks = [];
const check = (name, condition) => {
  assert.ok(condition, name);
  checks.push(name);
  console.log(`PASS ${name}`);
};

check("integration suite is opt-in and requires DATABASE_URL", /process\.env\.DATABASE_URL/.test(integration) && /P168_EVIDENCE_PROVIDER_PG_INTEGRATION === "1"/.test(integration));
check("integration suite requires explicit disposable-target acknowledgement", /P168_EVIDENCE_PROVIDER_PG_TARGET === "disposable"/.test(integration));
check("database name must be a test/integration/sandbox/CI database", /test\|tests\|integration\|sandbox\|ci/.test(integration));
check("production-like database names are rejected", /prod\|production\|live/.test(integration));
check("required governance tables are checked before execution", ["evidence_provider_governance", "evidence_provider_approvals", "evidence_provider_governance_events"].every(name => integration.includes(name)));
check("unknown-provider revoke asserts stable not-found code", /rejects\.toThrow\("EVIDENCE_PROVIDER_NOT_FOUND"\)/.test(integration));
check("unknown-provider revoke compares provider, approval and audit row counts", ["evidence_provider_governance", "evidence_provider_approvals", "evidence_provider_governance_events"].every(name => integration.includes(name)) && /expect\(after\)\.toEqual\(before\)/.test(integration));
check("duplicate actor approval is rejected", /rejects\.toThrow\("DUPLICATE_APPROVER"\)/.test(integration));
check("duplicate role approval is rejected", /actor: \{ id: randomUUID\(\), role: "platform_security" \}/.test(integration));
check("concurrent distinct-role approval test exists", /serializes concurrent distinct-role approvals/.test(integration));
check("concurrent approval persists two distinct actor identities", /new Set\(approvals\.map\(row => row\.actor_id\)\)\.size\)\.toBe\(2\)/.test(integration));
check("concurrent approval persists two distinct roles", /new Set\(approvals\.map\(row => row\.actor_role\)\)\.size\)\.toBe\(2\)/.test(integration));
check("revocation test verifies production remains disabled", /productionEnabled: false/.test(integration));
check("revocation test verifies approvals are cleared", /countFor\("evidence_provider_approvals", providerCode\)\)\.toBe\(0\)/.test(integration));
check("revocation test verifies append-only hash-linked audit", /previous_hash\)\.toBe\(afterEvents\[index - 1\]\.event_hash/.test(integration) && /EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY/.test(integration));
check("repository itself checks provider existence before writes", /if \(!providerRows\.length\) throw new Error\("EVIDENCE_PROVIDER_NOT_FOUND"\)/.test(repository));
check("dedicated P168 integration command is registered", packageJson.scripts["test:p168-evidence-provider-postgres"] === "vitest run src/notifications/evidence-provider-governance-p168-postgres.integration.test.ts");
check("dedicated P168 verifier command is registered", packageJson.scripts["verify:p168-evidence-provider-postgres"] === "node scripts/verify-p168-evidence-provider-postgres-acceptance.mjs");

console.log(`P168 PostgreSQL acceptance verifier: ${checks.length}/${checks.length} PASS`);
