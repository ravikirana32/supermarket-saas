import { readdir, readFile, access } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const failures = [];
const migrationsDir = join(root, "database", "migrations");
const migrationNames = (await readdir(migrationsDir)).filter(n => n.endsWith(".sql")).sort();
if (!migrationNames.length) failures.push("No SQL migrations found");
for (const name of migrationNames) {
  const sql = (await readFile(join(migrationsDir, name), "utf8")).trim();
  if (!sql.startsWith("BEGIN;")) failures.push(`${name}: must begin with BEGIN;`);
  if (!sql.endsWith("COMMIT;")) failures.push(`${name}: must end with COMMIT;`);
}
for (const required of [
  "backend/api/src/server.ts",
  "backend/api/src/platform/commercialization-routes.ts",
  "backend/api/src/platform/commercialization-service.ts",
  "backend/api/src/auth/mfa-service.ts",
  "backend/api/src/auth/mfa-routes.ts",
  "database/migrations/202611250032-user-mfa-recovery.sql",
  "database/migrations/202611270119-gr07-notification-oncall-manual-repair-governance.sql",
  "database/migrations/202611270120-gr07-manual-repair-sla-evidence-integrity.sql",
  "database/migrations/202611270121-gr07-manual-repair-sla-delivery-evidence-lifecycle.sql",
  "database/migrations/202611270122-gr07-manual-repair-evidence-retrieval-retention.sql",
  "apps/superadmin/src/manual-repair-dashboard-contract.ts",
  "database/migrations/202611250036-gr02-organization-store-lifecycle.sql",
  "database/migrations/202611250038-gr02-invitation-delivery.sql",
  "database/migrations/202611250039-gr02-notification-provider-events.sql",
  "backend/api/scripts/notification-outbox-worker.mjs",
  "backend/api/src/notifications/email-webhook.ts",
  "backend/api/src/organization/routes.ts",
  "backend/api/src/procurement/gr6-service.ts",
  "backend/api/src/procurement/gr6-routes.ts",
  "backend/api/src/replenishment/gr6-service.ts",
  "backend/api/src/replenishment/gr6-routes.ts",
  "backend/api/scripts/replenishment-scheduler-worker.ts",
  "database/migrations/202611250048-gr06-procurement-replenishment.sql",
  "database/migrations/202611250053-gr07-pos-pending-payment-expiry.sql",
  "backend/api/scripts/pos-pending-payment-expiry-worker.ts",
  "database/migrations/202611250030-saas-commercialization.sql",
  "apps/superadmin/src/main.tsx",
  "scripts/db-migrate.mjs",
  "scripts/db-verify.mjs"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing required release file: ${required}`); }
}
const envExample = await readFile(join(root, ".env.example"), "utf8");
if (!envExample.includes("AI_FEATURES_ENABLED=false")) failures.push("AI_FEATURES_ENABLED must default false");
if (!envExample.includes("PAYMENT_ADAPTER_SECRET")) failures.push("PAYMENT_ADAPTER_SECRET documentation missing");
if (!envExample.includes("MFA_ENCRYPTION_KEY")) failures.push("MFA_ENCRYPTION_KEY documentation missing");
if (!envExample.includes("EMAIL_WEBHOOK_SECRET")) failures.push("EMAIL_WEBHOOK_SECRET documentation missing");
if (!envExample.includes("POS_PENDING_PAYMENT_TTL_MINUTES")) failures.push("POS pending payment TTL configuration missing");
if (!envExample.includes("POS_PENDING_PAYMENT_POLL_MS")) failures.push("POS pending payment worker polling configuration missing");
const rootPkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
if (!rootPkg.scripts?.["notifications:worker"]) failures.push("Notification outbox worker command missing");
if (!rootPkg.scripts?.["replenishment:scheduler-worker"]) failures.push("Scheduled replenishment worker command missing");
if (!rootPkg.scripts?.["notifications:oncall-cycle-reconciliation-scheduler"]) failures.push("GR-07 cycle reconciliation scheduler command missing");
if (!rootPkg.scripts?.["verify:p144-oncall-cycle-reconciliation-approval"]) failures.push("GR-07 P144 reconciliation approval governance verifier missing");
if (!rootPkg.scripts?.["verify:p145-oncall-repair-outcomes"]) failures.push("GR-07 P145 post-apply repair outcome verifier missing");
if (!rootPkg.scripts?.["verify:p146-oncall-followup-lifecycle"]) failures.push("GR-07 P146 follow-up lifecycle verifier missing");
if (!rootPkg.scripts?.["verify:p147-oncall-verification-hardening"]) failures.push("GR-07 P147 verification hardening verifier missing");
if (!rootPkg.scripts?.["verify:p148-oncall-manual-repair-governance"]) failures.push("GR-07 P148 manual repair governance verifier missing");
if (!rootPkg.scripts?.["verify:p149-oncall-manual-repair-dashboard"]) failures.push("GR-07 P149 manual repair dashboard verifier missing");
if (!rootPkg.scripts?.["verify:p150-manual-repair-sla-evidence"]) failures.push("GR-07 P150 manual repair SLA/evidence verifier missing");
if (!rootPkg.scripts?.["verify:p151-manual-repair-sla-delivery"]) failures.push("GR-07 P151 manual repair SLA delivery verifier missing");
if (!rootPkg.scripts?.["verify:p152-manual-repair-evidence-lifecycle"]) failures.push("GR-07 P152 evidence lifecycle verifier missing");
if (!rootPkg.scripts?.["verify:p153-manual-repair-evidence-operations"]) failures.push("GR-07 P153 evidence operations verifier missing");
if (!rootPkg.scripts?.["notifications:oncall-manual-repair-sla-escalations-worker"]) failures.push("GR-07 P150 manual repair SLA escalation worker command missing");
const apiPkg = JSON.parse(await readFile(join(root, "backend/api/package.json"), "utf8"));
for (const script of ["build", "typecheck", "test"]) if (!apiPkg.scripts?.[script]) failures.push(`API package missing ${script} script`);
// P154 evidence provider readiness verifier must remain part of the release gate.

const p155Verifier = rootPkg.scripts?.["verify:p155-evidence-provider-runtime"];
if (!p155Verifier) failures.push("GR-07 P155 provider runtime verifier missing");
for (const required of [
  "backend/api/src/notifications/notification-oncall-p155-evidence-provider-runtime.mjs",
  "backend/api/scripts/evidence-provider-p155-runtime-contract-probe.mjs",
  "backend/api/scripts/verify-p155-evidence-provider-runtime.mjs"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P155 release file: ${required}`); }
}

const p156Verifier = rootPkg.scripts?.["verify:p156-evidence-provider-certification"];
if (!p156Verifier) failures.push("GR-07 P156 evidence provider certification verifier missing");
for (const required of [
  "backend/api/src/notifications/notification-oncall-p156-evidence-provider-certification.mjs",
  "backend/api/scripts/evidence-provider-p156-certification-contract-probe.mjs",
  "backend/api/scripts/verify-p156-evidence-provider-certification.mjs"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P156 release file: ${required}`); }
}



// P157 provider-neutral onboarding dossier gate; never enables production.
const p157Verifier = rootPkg.scripts?.["verify:p157-evidence-provider-onboarding"];
if (!p157Verifier) failures.push("GR-07 P157 provider onboarding verifier missing");
for (const required of [
  "backend/api/src/notifications/notification-oncall-p157-evidence-provider-onboarding.mjs",
  "backend/api/scripts/evidence-provider-p157-onboarding-contract-probe.mjs",
  "backend/api/scripts/verify-p157-evidence-provider-onboarding.mjs"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P157 release file: ${required}`); }
}


// P158 provider upload and complete sandbox lifecycle contract.
const p158Verifier = rootPkg.scripts?.["verify:p158-evidence-provider-upload-lifecycle"];
if (!p158Verifier) failures.push("GR-07 P158 provider upload lifecycle verifier missing");
for (const required of [
  "backend/api/src/notifications/notification-oncall-p158-evidence-provider-upload-lifecycle.mjs",
  "backend/api/scripts/evidence-provider-p158-upload-lifecycle-contract-probe.mjs",
  "backend/api/scripts/verify-p158-evidence-provider-upload-lifecycle.mjs"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P158 release file: ${required}`); }
}


// P159 provider approval, credential lifecycle and revocation governance.
const p159Verifier = rootPkg.scripts?.["verify:p159-evidence-provider-governance"];
if (!p159Verifier) failures.push("GR-07 P159 evidence provider governance verifier missing");
for (const required of [
  "backend/api/src/notifications/notification-oncall-p159-evidence-provider-governance.mjs",
  "backend/api/scripts/evidence-provider-p159-governance-contract-probe.mjs",
  "backend/api/scripts/verify-p159-evidence-provider-governance.mjs"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P159 release file: ${required}`); }
}

// P165 authenticated API/Superadmin acceptance source gate.
if (!rootPkg.scripts?.["verify:p165-api-superadmin-acceptance"]) failures.push("GR-07 P165 API/Superadmin acceptance verifier missing");
for (const required of [
  "backend/api/scripts/verify-p165-api-superadmin-acceptance.mjs",
  "apps/superadmin/src/EvidenceProviderGovernancePanel.tsx",
  "docs/runbooks/gr7-p165-api-superadmin-runtime-acceptance.md"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P165 acceptance file: ${required}`); }
}


// P160-P168 durable governance, runtime harness and negative-path acceptance.
const governanceReleaseChecks = [
  ["test:evidence-provider-p160-durable-governance", [
    "backend/api/src/notifications/evidence-provider-governance-p160-repository.mjs",
    "backend/api/scripts/evidence-provider-p160-durable-governance-probe.mjs"
  ]],
  ["verify:p161-evidence-provider-governance", [
    "backend/api/scripts/verify-p161-evidence-provider-governance-operations.mjs"
  ]],
  ["verify:p162-evidence-provider-runtime", [
    "backend/api/src/notifications/evidence-provider-governance-p162-postgres.integration.test.ts",
    "backend/api/scripts/verify-p162-evidence-provider-runtime.mjs"
  ]],
  ["verify:p163-target-environment-readiness", [
    "backend/api/scripts/verify-p163-target-environment-readiness.mjs",
    "docs/runbooks/evidence-provider-p162-runtime-assurance.md"
  ]],
  ["test:p164-db-ledger-contract", [
    "scripts/verify-p164-db-migration-ledger-contract.mjs",
    "backend/api/scripts/verify-p164-evidence-provider-postgres.mjs"
  ]],
  ["verify:p165-api-superadmin-acceptance", [
    "backend/api/scripts/verify-p165-api-superadmin-acceptance.mjs",
    "docs/runbooks/gr7-p165-api-superadmin-runtime-acceptance.md"
  ]],
  ["verify:p166-governance-revocation-safety", [
    "backend/api/scripts/verify-p166-governance-revocation-safety.mjs"
  ]],
  ["test:p167-governance-negative-path", [
    "backend/api/scripts/evidence-provider-p167-governance-contract-probe.mjs"
  ]],
  ["verify:p167-governance-negative-path", [
    "backend/api/scripts/verify-p167-governance-negative-path.mjs"
  ]],
  ["verify:p168-evidence-provider-postgres", [
    "backend/api/scripts/verify-p168-evidence-provider-postgres-acceptance.mjs",
    "backend/api/src/notifications/evidence-provider-governance-p168-postgres.integration.test.ts",
    "docs/runbooks/gr7-p168-postgres-acceptance.md"
  ]]
];
for (const [script, requiredFiles] of governanceReleaseChecks) {
  if (!rootPkg.scripts?.[script]) failures.push(`GR-07 release verifier missing: ${script}`);
  for (const required of requiredFiles) {
    try { await access(join(root, required)); }
    catch { failures.push(`Missing GR-07 release file: ${required}`); }
  }
}

// P169 authenticated API, MFA and persisted RBAC acceptance.
if (!rootPkg.scripts?.["verify:p169-authenticated-api"]) failures.push("GR-07 P169 authenticated API verifier missing");
if (!rootPkg.scripts?.["test:p169-authz-unit"]) failures.push("GR-07 P169 auth middleware unit test command missing");
if (!rootPkg.scripts?.["test:p169-authenticated-http"]) failures.push("GR-07 P169 HTTP acceptance command missing");
for (const required of [
  "backend/api/src/platform/evidence-provider-authz-p169.test.ts",
  "backend/api/scripts/p169-authenticated-api-acceptance.mjs",
  "backend/api/scripts/verify-p169-authenticated-api-acceptance.mjs",
  "docs/phase-details/P169-GR7-AUTHENTICATED-API-MFA-RBAC.md",
  "docs/runbooks/gr7-p169-authenticated-api-acceptance.md"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P169 acceptance file: ${required}`); }
}

// P170 Superadmin Provider Governance UI acceptance.
for (const required of [
  "apps/superadmin/src/evidence-provider-governance-ui-acceptance.test.mjs",
  "apps/superadmin/scripts/verify-p170-evidence-provider-ui.mjs",
  "docs/phase-details/P170-GR7-SUPERADMIN-BROWSER-ACCEPTANCE.md",
  "docs/runbooks/gr7-p170-superadmin-browser-acceptance.md"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P170 UI acceptance file: ${required}`); }
}
if (!rootPkg.scripts?.["verify:p170-evidence-provider-ui"]) failures.push("P170 UI verifier package script missing");
if (!rootPkg.scripts?.["test:evidence-provider-governance-ui"]) failures.push("P170 UI contract test package script missing");

// P171 integrated disposable runtime orchestration and target-safety gate.
if (!rootPkg.scripts?.["verify:p171-integrated-runtime"]) failures.push("GR-07 P171 integrated runtime verifier missing");
if (!rootPkg.scripts?.["test:p171-integrated-runtime"]) failures.push("GR-07 P171 integrated runtime command missing");
if (!rootPkg.scripts?.["test:p171-runtime-safety"]) failures.push("GR-07 P171 runtime safety test command missing");
for (const required of [
  "backend/api/scripts/p171-runtime-safety.mjs",
  "backend/api/scripts/p171-runtime-safety.test.mjs",
  "backend/api/scripts/p171-integrated-runtime-acceptance.mjs",
  "backend/api/scripts/verify-p171-integrated-runtime-acceptance.mjs",
  "docs/phase-details/P171-GR7-INTEGRATED-DISPOSABLE-RUNTIME.md",
  "docs/runbooks/gr7-p171-integrated-runtime-acceptance.md"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P171 runtime acceptance file: ${required}`); }
}

// P172 read-only disposable runtime readiness audit.
if (!rootPkg.scripts?.["verify:p172-runtime-readiness"]) failures.push("GR-07 P172 runtime readiness verifier missing");
if (!rootPkg.scripts?.["test:p172-runtime-readiness"]) failures.push("GR-07 P172 readiness test command missing");
if (!rootPkg.scripts?.["audit:p172-runtime-readiness"]) failures.push("GR-07 P172 readiness audit command missing");
for (const required of [
  "backend/api/scripts/p172-readiness-contract.mjs",
  "backend/api/scripts/p172-readiness-contract.test.mjs",
  "backend/api/scripts/p172-disposable-runtime-readiness.mjs",
  "backend/api/scripts/verify-p172-runtime-readiness.mjs",
  "docs/phase-details/P172-GR7-RUNTIME-READINESS-AUDIT.md",
  "docs/runbooks/gr7-p172-runtime-readiness-audit.md",
  "artifacts/p172-readiness-evidence.json"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P172 readiness file: ${required}`); }
}

// P173 disposable environment and live acceptance orchestration.
if (!rootPkg.scripts?.["p173:environment"]) failures.push("GR-07 P173 environment command missing");
if (!rootPkg.scripts?.["p173:live-acceptance"]) failures.push("GR-07 P173 live acceptance command missing");
if (!rootPkg.scripts?.["verify:p173-environment"]) failures.push("GR-07 P173 verifier command missing");
for (const required of [
  "docker-compose.p173.yml",
  "scripts/p173-disposable-environment.mjs",
  "scripts/p173-live-acceptance.mjs",
  "scripts/verify-p173-disposable-environment.mjs",
  "docs/phase-details/P173-GR7-DISPOSABLE-ENVIRONMENT.md",
  "docs/runbooks/gr7-p173-disposable-environment.md",
  "artifacts/p173-live-acceptance-evidence.json"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P173 environment file: ${required}`); }
}

// P174 read-only GR-07 runtime prerequisite doctor.
if (!rootPkg.scripts?.["p174:doctor"]) failures.push("GR-07 P174 doctor command missing");
if (!rootPkg.scripts?.["verify:p174-doctor"]) failures.push("GR-07 P174 verifier command missing");
for (const required of [
  "scripts/p174-runtime-doctor.mjs",
  "scripts/verify-p174-runtime-doctor.mjs",
  "docs/phase-details/P174-GR7-RUNTIME-DOCTOR.md",
  "docs/runbooks/gr7-p174-runtime-doctor.md",
  "P174-DELIVERY-REPORT.md",
  "P174-IMPLEMENTATION-CHECKLIST.md",
  "P174-VERIFICATION-REPORT.md",
  "artifacts/p174-runtime-doctor-evidence.json"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P174 runtime doctor file: ${required}`); }
}

// P175 workspace dependency reproducibility gates.
if (!rootPkg.scripts?.["p175:manifest-audit"]) failures.push("GR-07 P175 manifest audit command missing");
if (!rootPkg.scripts?.["p175:generate-lockfile"]) failures.push("GR-07 P175 lockfile generator command missing");
if (!rootPkg.scripts?.["verify:p175-workspace"]) failures.push("GR-07 P175 workspace verifier command missing");
for (const required of [
  ".npmrc",
  "scripts/p175-workspace-manifest-audit.mjs",
  "scripts/p175-generate-lockfile.mjs",
  "scripts/verify-p175-workspace-manifest.mjs",
  "docs/phase-details/P175-GR7-WORKSPACE-REPRODUCIBILITY.md",
  "docs/runbooks/gr7-p175-dependency-reproducibility.md",
  "P175-DELIVERY-REPORT.md",
  "P175-IMPLEMENTATION-CHECKLIST.md",
  "P175-VERIFICATION-REPORT.md",
  "artifacts/p175-workspace-audit-evidence.json"
]) {
  try { await access(join(root, required)); }
  catch { failures.push(`Missing P175 workspace reproducibility file: ${required}`); }
}

// Final result must be emitted only after every phase-specific gate above has run.
if (failures.length) {
  console.error("FAIL release preflight");
  for (const item of failures) console.error(`- ${item}`);
  process.exitCode = 1;
} else {
  console.log(`PASS static release preflight: ${migrationNames.length} ordered transactional migrations; required release files and security defaults present`);
}
