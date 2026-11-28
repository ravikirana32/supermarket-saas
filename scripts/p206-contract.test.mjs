import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  evaluateAuditIntegrity, planAuditIntegritySchedule, summarizeAuditOutbox,
  listDeadLetterSummaries, requeueAuditDeadLetter, runProviderFailureScenario,
  requestEvidenceCleanup, approveEvidenceCleanup, authorizeEvidenceCleanupExecution,
  buildP206OperationalReport, hashIntegritySnapshot
} from "./p206-audit-operations-lib.mjs";
import { buildAuditEnvelope } from "./p205-durable-audit-recovery-lib.mjs";

const event = { eventId:"e1", tenantId:"t1", actorId:"u1", action:"EVIDENCE_VIEWED", resourceType:"evidence", resourceId:"x1", occurredAt:"2026-11-28T10:00:00Z", outcome:"SUCCESS", details:{} };
const first = buildAuditEnvelope(event, { nextSequence:1, lastHash:"GENESIS" });
const second = buildAuditEnvelope({ ...event, eventId:"e2", action:"EVIDENCE_UPDATED" }, { nextSequence:2, lastHash:first.hash });
const goodHead = { nextSequence:3, lastHash:second.hash };

test("integrity verifier records healthy full-chain status", () => {
  const r = evaluateAuditIntegrity({ tenantId:"t1", rows:[first,second], head:goodHead, checkedAt:"2026-11-28T12:00:00Z", runId:"run-1" });
  assert.equal(r.status,"HEALTHY"); assert.equal(r.rowCount,2); assert.equal(r.discrepancy,null);
});
test("integrity verifier distinguishes unavailable database observation", () => {
  assert.equal(evaluateAuditIntegrity({ tenantId:"t1", observed:false }).status,"NOT_OBSERVED");
});
test("integrity verifier reports missing audit head", () => {
  assert.equal(evaluateAuditIntegrity({ tenantId:"t1", rows:[first], head:null }).discrepancy.reason,"AUDIT_HEAD_MISSING");
});
test("integrity verifier persists sequence discrepancy details", () => {
  const r = evaluateAuditIntegrity({ tenantId:"t1", rows:[{...first,sequence:3}], head:goodHead });
  assert.equal(r.status,"FAILED"); assert.equal(r.discrepancy.reason,"SEQUENCE_GAP");
});
test("integrity verifier rejects missing tenant identity", () => {
  assert.throws(()=>evaluateAuditIntegrity({}),/AUDIT_TENANT_REQUIRED/);
});
test("scheduler reports due work when no prior run exists", () => {
  assert.equal(planAuditIntegritySchedule({now:100000}).action,"RUN_DUE");
});
test("scheduler waits until cadence expires", () => {
  assert.equal(planAuditIntegritySchedule({lastRunAt:new Date(100000).toISOString(),intervalMs:60000,now:120000}).action,"WAIT");
});
test("scheduler skips overlapping active lease", () => {
  assert.equal(planAuditIntegritySchedule({leaseExpiresAt:new Date(200000).toISOString(),now:100000}).action,"SKIP_ACTIVE_LEASE");
});
test("scheduler supports disabled tenants and rejects unsafe cadence", () => {
  assert.equal(planAuditIntegritySchedule({enabled:false}).action,"DISABLED");
  assert.throws(()=>planAuditIntegritySchedule({intervalMs:1000}),/AUDIT_INTERVAL_INVALID/);
});
test("outbox summary exposes aggregate state without message payloads", () => {
  const s = summarizeAuditOutbox([
    {tenantId:"t1",status:"pending",createdAt:"2026-11-28T10:00:00Z",payload:"secret"},
    {tenantId:"t1",status:"dead_letter",attempts:3,maxAttempts:3},
    {tenantId:"t2",status:"pending"}
  ],{tenantId:"t1",now:Date.parse("2026-11-28T11:00:00Z")});
  assert.equal(s.total,2); assert.equal(s.counts.pending,1); assert.equal(s.counts.deadLetter,1);
  assert.equal("payload" in s,false);
});
test("dead-letter list is redacted and tenant scoped", () => {
  const rows = listDeadLetterSummaries([
    {id:"1",tenantId:"t1",eventId:"e1",status:"dead_letter",attempts:2,maxAttempts:2,payload:"secret",providerResponse:"secret"},
    {id:"2",tenantId:"t2",status:"dead_letter"}
  ],{tenantId:"t1"});
  assert.equal(rows.length,1); assert.equal("payload" in rows[0],false); assert.equal("providerResponse" in rows[0],false);
});
test("dead-letter replay requires explicit authorization, MFA and reason", () => {
  const row={id:"o1",tenantId:"t1",eventId:"e1",status:"dead_letter",attempts:4,maxAttempts:4};
  assert.throws(()=>requeueAuditDeadLetter(row,{}),/OUTBOX_TENANT_OR_ACTOR_REQUIRED/);
  const r=requeueAuditDeadLetter(row,{actorId:"admin",tenantId:"t1",permissions:["identity.audit_outbox.requeue"],mfaVerified:true,stepUpAt:new Date(100000).toISOString(),reason:"approved operator replay",commandId:"cmd-1"},{now:100000});
  assert.equal(r.row.status,"pending"); assert.equal(r.row.attempts,0); assert.equal(r.auditEvent.action,"AUDIT_OUTBOX_DEAD_LETTER_REQUEUED");
});
test("dead-letter replay clears the current dead-letter timestamp and retains operator history", () => {
  const row={id:"o1",tenantId:"t1",eventId:"e1",status:"dead_letter",attempts:4,maxAttempts:4,deadLetteredAt:"2026-11-28T10:00:00Z"};
  const r=requeueAuditDeadLetter(row,{actorId:"admin",tenantId:"t1",permissions:["identity.audit_outbox.requeue"],mfaVerified:true,stepUpAt:new Date(100000).toISOString(),reason:"approved replay after provider recovery",commandId:"cmd-2"},{now:100000});
  assert.equal(r.row.deadLetteredAt,null); assert.equal(r.row.operatorRequeueCount,1);
});
test("dead-letter replay rejects expired step-up and missing reason", () => {
  const row={id:"o1",tenantId:"t1",status:"dead_letter",attempts:1,maxAttempts:1};
  const base={actorId:"admin",tenantId:"t1",permissions:["identity.audit_outbox.requeue"],mfaVerified:true,stepUpAt:new Date(1).toISOString(),reason:"valid operational replay",commandId:"c"};
  assert.throws(()=>requeueAuditDeadLetter(row,base,{now:999999}),/OUTBOX_REQUEUE_STEP_UP_REQUIRED/);
  assert.throws(()=>requeueAuditDeadLetter(row,{...base,stepUpAt:new Date(100000).toISOString(),reason:"no"},{now:100000}),/OUTBOX_REQUEUE_REASON_REQUIRED/);
});
test("provider timeout before write safely retries after HEAD miss", async () => {
  const r=await runProviderFailureScenario("timeout-before-write");
  assert.equal(r.status,"COMMITTED"); assert.equal(r.recovery,"SAFE_RETRY_AFTER_HEAD_MISS"); assert.equal(r.putCalls,2); assert.equal(r.objectCount,1);
});
test("provider timeout after write recovers by HEAD without duplicate PUT", async () => {
  const r=await runProviderFailureScenario("timeout-after-write");
  assert.equal(r.status,"RECOVERED"); assert.equal(r.recovery,"HEAD_CONFIRMED_PRIOR_WRITE"); assert.equal(r.putCalls,1); assert.equal(r.objectCount,1);
});
test("provider happy path performs one conditional PUT", async () => {
  const r=await runProviderFailureScenario("none");
  assert.equal(r.status,"COMMITTED"); assert.equal(r.putCalls,1); assert.equal(r.objectCount,1);
});
test("provider harness quarantines conflicting pre-existing object metadata", async () => {
  const r=await runProviderFailureScenario("timeout-before-write",{existingObject:{sha256:"f".repeat(64),bytes:1,versionId:"existing"}});
  assert.equal(r.status,"QUARANTINED"); assert.equal(r.recovery,"METADATA_MISMATCH"); assert.equal(r.objectCount,1);
});
test("provider harness rejects unknown failure scenario", async () => {
  await assert.rejects(()=>runProviderFailureScenario("timeout-during-delete"),/PROVIDER_FAILURE_SCENARIO_UNKNOWN/);
});
test("cleanup request requires eligible orphan, actor and reason", () => {
  assert.throws(()=>requestEvidenceCleanup({id:"i",tenantId:"t1",objectKey:"k",status:"COMMITTED"}, {actorId:"a",reason:"reviewed cleanup request"}),/CLEANUP_INTENT_NOT_ELIGIBLE/);
  const r=requestEvidenceCleanup({id:"i",tenantId:"t1",objectKey:"k",status:"ORPHANED",expectedSha256:"a".repeat(64),expectedBytes:10},{actorId:"requester",reason:"orphaned object after verified failed evidence upload",now:100000});
  assert.equal(r.status,"PENDING");
});
const cleanupRequest=requestEvidenceCleanup({id:"i",tenantId:"t1",objectKey:"tenant/k",status:"ORPHANED",expectedSha256:"b".repeat(64),expectedBytes:10},{actorId:"requester",reason:"orphaned object after verified failed evidence upload",now:100000});
const cleanupAuth={actorId:"approver",tenantId:"t1",permission:"identity.evidence_cleanup.approve",mfaVerified:true,stepUpAt:new Date(100000).toISOString()};
const metadata={sha256:"b".repeat(64),bytes:10,versionId:"v1"};
test("cleanup approval requires independent MFA-authenticated approver", () => {
  assert.throws(()=>approveEvidenceCleanup(cleanupRequest,{...cleanupAuth,actorId:"requester"},{now:100000,providerMetadata:metadata}),/CLEANUP_SEPARATION_OF_DUTIES_REQUIRED/);
  assert.throws(()=>approveEvidenceCleanup(cleanupRequest,cleanupAuth,{now:100000,legalHold:true,providerMetadata:metadata}),/CLEANUP_RETENTION_OR_HOLD_BLOCKED/);
  assert.throws(()=>approveEvidenceCleanup(cleanupRequest,cleanupAuth,{now:100000,providerMetadata:{sha256:"wrong",bytes:10}}),/CLEANUP_PROVIDER_METADATA_NOT_VERIFIED/);
});
test("cleanup approval captures retention and provider metadata recheck", () => {
  const r=approveEvidenceCleanup(cleanupRequest,cleanupAuth,{now:100000,providerMetadata:metadata});
  assert.equal(r.status,"APPROVED"); assert.equal(r.approvedBy,"approver"); assert.equal(r.providerVersionId,"v1");
});
test("cleanup execution requires a third actor and fresh retention checks", () => {
  const approval=approveEvidenceCleanup(cleanupRequest,cleanupAuth,{now:100000,providerMetadata:metadata});
  const execAuth={actorId:"executor",tenantId:"t1",permission:"identity.evidence_cleanup.execute",mfaVerified:true};
  assert.throws(()=>authorizeEvidenceCleanupExecution(approval,{...execAuth,actorId:"approver"},{now:110000,providerMetadata:metadata}),/CLEANUP_EXECUTOR_SEPARATION_REQUIRED/);
  assert.throws(()=>authorizeEvidenceCleanupExecution(approval,execAuth,{now:110000,legalHold:true,providerMetadata:metadata}),/CLEANUP_EXECUTION_RETENTION_OR_COMMIT_BLOCKED/);
  const permit=authorizeEvidenceCleanupExecution(approval,execAuth,{now:110000,providerMetadata:metadata});
  assert.equal(permit.allowed,true); assert.equal(permit.deleteProviderObject,false);
});
test("cleanup approval expires and cannot authorize stale deletion", () => {
  const approval=approveEvidenceCleanup(cleanupRequest,cleanupAuth,{now:100000,providerMetadata:metadata});
  assert.throws(()=>authorizeEvidenceCleanupExecution(approval,{actorId:"executor",tenantId:"t1",permission:"identity.evidence_cleanup.execute",mfaVerified:true},{now:Date.parse(approval.approvalExpiresAt)+1,providerMetadata:metadata}),/CLEANUP_APPROVAL_EXPIRED/);
});
test("cleanup rechecks metadata and blocks committed evidence before execution", () => {
  const approval=approveEvidenceCleanup(cleanupRequest,cleanupAuth,{now:100000,providerMetadata:metadata});
  const auth={actorId:"executor",tenantId:"t1",permission:"identity.evidence_cleanup.execute",mfaVerified:true};
  assert.throws(()=>authorizeEvidenceCleanupExecution(approval,auth,{now:110000,evidenceCommitted:true,providerMetadata:metadata}),/CLEANUP_EXECUTION_RETENTION_OR_COMMIT_BLOCKED/);
  assert.throws(()=>authorizeEvidenceCleanupExecution(approval,auth,{now:110000,providerMetadata:{sha256:"wrong",bytes:10}}),/CLEANUP_EXECUTION_PROVIDER_RECHECK_REQUIRED/);
});
test("operational report stays blocked with no real database or provider observations", () => {
  const r=buildP206OperationalReport();
  assert.equal(r.readiness,"BLOCKED"); assert.equal(r.runtimeAcceptanceStatus,"NOT_RUN");
  assert.equal(r.auditIntegrity.observed,false); assert.equal(r.providerFailureHarness.executedAgainstRealProvider,false);
});
test("integrity snapshot hashing is stable for equivalent JSON objects", () => {
  const a={tenantId:"t1",sequence:1,status:"HEALTHY"};
  assert.equal(hashIntegritySnapshot(a),hashIntegritySnapshot({status:"HEALTHY",sequence:1,tenantId:"t1"}));
});
test("migration defines integrity history, outbox operations, cleanup approvals and forced RLS", () => {
  const sql=fs.readFileSync(new URL("../database/migrations/202611280128-gr7-audit-integrity-and-outbox-operations.sql",import.meta.url),"utf8");
  for(const token of ["evidence_audit_integrity_schedules","evidence_audit_integrity_runs","evidence_audit_integrity_discrepancies","evidence_audit_cleanup_approvals","evidence_audit_cleanup_approval_events","dead_lettered_at","FORCE ROW LEVEL SECURITY"]) assert.ok(sql.includes(token),token);
});
test("append-only integrity and cleanup evidence has immutable triggers", () => {
  const sql=fs.readFileSync(new URL("../database/migrations/202611280128-gr7-audit-integrity-and-outbox-operations.sql",import.meta.url),"utf8");
  assert.equal((sql.match(/BEFORE UPDATE OR DELETE ON/g)||[]).length,3);
});
