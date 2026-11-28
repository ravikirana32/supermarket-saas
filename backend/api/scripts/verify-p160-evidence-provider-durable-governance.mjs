import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createDurableEvidenceProviderGovernance } from "../src/notifications/evidence-provider-governance-p160-repository.mjs";
const migration=await readFile(new URL("../../../database/migrations/202611270124-gr7-evidence-provider-durable-governance.sql",import.meta.url),"utf8");
const repo=await readFile(new URL("../src/notifications/evidence-provider-governance-p160-repository.mjs",import.meta.url),"utf8");
const checks=[
  ["durable provider table",/CREATE TABLE IF NOT EXISTS public\.evidence_provider_governance/.test(migration)],
  ["approval persistence",/CREATE TABLE IF NOT EXISTS public\.evidence_provider_approvals/.test(migration)],
  ["append-only audit table",/CREATE TABLE IF NOT EXISTS public\.evidence_provider_governance_events/.test(migration)],
  ["database immutability trigger",/BEFORE UPDATE OR DELETE/.test(migration)],
  ["transactional row lock",/FOR UPDATE/.test(repo)],
  ["two distinct approval roles",/UNIQUE\(provider_code, actor_role, credential_version\)/.test(migration)],
  ["credential versioned approvals",/credential_version integer NOT NULL/.test(migration)],
  ["external secret reference only",/secret:\\\/\\\//.test(repo)],
  ["production remains disabled",/productionEnabled: false/.test(repo)],
  ["revocation persisted",/production_revoked=true/.test(repo)],
  ["audit hash chain",/previous_hash|eventHash/.test(repo)],
  ["no secret resolution implementation",!/resolveSecret\s*\(/.test(repo)]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log("PASS",name)}
console.log(`P160 source verifier: ${checks.length}/${checks.length} PASS`);
