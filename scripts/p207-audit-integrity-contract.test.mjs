import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  auditDigest, createAuditChainVerifier, normalizeDatabaseAuditRow,
  evaluateAuditEvidenceProviderHandoff, REQUIRED_AUDIT_PROVIDER_CAPABILITIES
} from "./p207-audit-integrity-worker-lib.mjs";

const event = {
  eventId:"11111111-1111-4111-8111-111111111111", tenantId:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  actorId:"22222222-2222-4222-8222-222222222222", action:"EVIDENCE_APPROVED",
  resourceType:"evidence", resourceId:"e-1", occurredAt:"2026-11-28T10:00:00.000Z",
  outcome:"SUCCESS", requestId:null, correlationId:null, details:{decision:"accepted"}
};
function dbRow(sequence, previousHash, priorEvent = event) {
  const eventHash=auditDigest({sequence,previousHash,event:priorEvent});
  return {
    event_id:priorEvent.eventId,tenant_id:priorEvent.tenantId,sequence:String(sequence),
    previous_hash:previousHash,event_hash:eventHash,actor_id:priorEvent.actorId,action:priorEvent.action,
    resource_type:priorEvent.resourceType,resource_id:priorEvent.resourceId,
    occurred_at:new Date(priorEvent.occurredAt),outcome:priorEvent.outcome,
    request_id:priorEvent.requestId,correlation_id:priorEvent.correlationId,details:priorEvent.details
  };
}
test("database row mapping preserves the exact normalized audit event shape",()=>assert.deepEqual(normalizeDatabaseAuditRow(dbRow(1,"GENESIS")),event));
test("streaming verifier accepts a complete single-row chain and matching head",()=>{
 const row=dbRow(1,"GENESIS"),v=createAuditChainVerifier({tenantId:event.tenantId});v.accept(row);
 const r=v.finish({next_sequence:"2",last_hash:row.event_hash});assert.equal(r.status,"HEALTHY");assert.equal(r.rowCount,1);assert.equal(r.discrepancyCount,0);
});
test("streaming verifier carries hash state across independently fetched pages",()=>{
 const a=dbRow(1,"GENESIS"),e2={...event,eventId:"33333333-3333-4333-8333-333333333333",action:"EVIDENCE_REVIEWED",occurredAt:"2026-11-28T10:01:00.000Z"};
 const b=dbRow(2,a.event_hash,e2),v=createAuditChainVerifier({tenantId:event.tenantId});v.accept(a);v.accept(b);
 assert.equal(v.finish({next_sequence:"3",last_hash:b.event_hash}).status,"HEALTHY");
});
test("streaming verifier detects event hash tampering",()=>{
 const row={...dbRow(1,"GENESIS"),event_hash:"f".repeat(64)},v=createAuditChainVerifier({tenantId:event.tenantId});v.accept(row);
 assert.equal(v.finish({next_sequence:"2",last_hash:row.event_hash}).status,"FAILED");
});
test("streaming verifier detects sequence and previous-hash gaps",()=>{
 const row=dbRow(2,"b".repeat(64)),v=createAuditChainVerifier({tenantId:event.tenantId});v.accept(row);
 const reasons=v.finish({next_sequence:"3",last_hash:row.event_hash}).discrepancies.map(x=>x.reasonCode);
 assert.ok(reasons.includes("SEQUENCE_GAP"));assert.ok(reasons.includes("PREVIOUS_HASH_MISMATCH"));
});
test("missing audit head is degraded, never reported healthy",()=>{
 const v=createAuditChainVerifier({tenantId:event.tenantId});assert.equal(v.finish(null).status,"DEGRADED");assert.equal(v.finish(null).firstDiscrepancy.reasonCode,"AUDIT_HEAD_MISSING");
});
test("missing head with corrupt observed events is failed rather than degraded",()=>{
 const v=createAuditChainVerifier({tenantId:event.tenantId});v.accept({...dbRow(1,"GENESIS"),event_hash:"0".repeat(64)});assert.equal(v.finish(null).status,"FAILED");
});
test("head sequence and hash divergence are persisted as discrepancy reasons",()=>{
 const row=dbRow(1,"GENESIS"),v=createAuditChainVerifier({tenantId:event.tenantId});v.accept(row);
 const r=v.finish({next_sequence:"9",last_hash:"0".repeat(64)});
 assert.ok(r.discrepancies.some(x=>x.reasonCode==="HEAD_SEQUENCE_MISMATCH"));assert.ok(r.discrepancies.some(x=>x.reasonCode==="HEAD_HASH_MISMATCH"));
});
test("discrepancy sampling is bounded while total discrepancy count is retained",()=>{
 const v=createAuditChainVerifier({tenantId:event.tenantId,maxDiscrepancies:1});v.accept({...dbRow(3,"wrong"),event_hash:"x"});
 const r=v.finish({next_sequence:"10",last_hash:"another"});assert.equal(r.discrepancies.length,1);assert.ok(r.overflowDiscrepancies>0);
});
test("database row mapping rejects invalid timestamp",()=>assert.throws(()=>normalizeDatabaseAuditRow({...dbRow(1,"GENESIS"),occurred_at:"not-a-date"}),/AUDIT_DATABASE_TIMESTAMP_INVALID/));
test("provider handoff blocks missing required capabilities",()=>{
 const r=evaluateAuditEvidenceProviderHandoff({endpoint:"https://storage.example.com",capabilities:{}});
 assert.equal(r.status,"BLOCKED");assert.ok(r.missingCapabilities.includes("conditionalPut"));assert.equal(r.productionEnabled,false);
});
test("provider handoff rejects non-HTTPS endpoints",()=>{
 const capabilities=Object.fromEntries(REQUIRED_AUDIT_PROVIDER_CAPABILITIES.map(k=>[k,true]));
 const r=evaluateAuditEvidenceProviderHandoff({endpoint:"http://storage.example.com",capabilities});assert.equal(r.endpointSafe,false);assert.equal(r.status,"BLOCKED");
});
test("complete provider declarations still require sandbox evidence",()=>{
 const capabilities=Object.fromEntries(REQUIRED_AUDIT_PROVIDER_CAPABILITIES.map(k=>[k,true]));
 assert.equal(evaluateAuditEvidenceProviderHandoff({endpoint:"https://storage.example.com",capabilities}).status,"CAPABILITIES_DECLARED");
});
test("sandbox provider evidence is digest-bound and never auto-enables production",()=>{
 const capabilities=Object.fromEntries(REQUIRED_AUDIT_PROVIDER_CAPABILITIES.map(k=>[k,true]));
 const r=evaluateAuditEvidenceProviderHandoff({endpoint:"https://storage.example.com",capabilities,sandboxEvidence:{sha256:"a".repeat(64),checksPassed:true},productionApproval:true});
 assert.equal(r.status,"SANDBOX_REVIEW_REQUIRED");assert.equal(r.sandboxEvidence.digestValid,true);assert.equal(r.productionEnabled,false);
});
test("integrity worker claims bounded tenant work using per-tenant RLS and skip-locked lease",()=>{
 const w=fs.readFileSync(new URL("../backend/api/scripts/audit-integrity-p207-worker.mjs",import.meta.url),"utf8");
 for(const x of ["FROM tenant.tenants WHERE status='active'","set_config('app.tenant_id'","FOR UPDATE SKIP LOCKED","BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY","renewLease"])assert.ok(w.includes(x),x);
});
test("worker records immutable run and discrepancy outcomes and releases owned lease",()=>{
 const w=fs.readFileSync(new URL("../backend/api/scripts/audit-integrity-p207-worker.mjs",import.meta.url),"utf8");
 for(const x of ["evidence_audit_integrity_runs","evidence_audit_integrity_discrepancies","lease_owner=$2","WORKER_VERIFICATION_FAILED"])assert.ok(w.includes(x),x);
});
test("operational repository returns aggregate outbox data without message payload",()=>{
 const r=fs.readFileSync(new URL("../backend/api/src/platform/audit-integrity-p207-repository.mjs",import.meta.url),"utf8");
 assert.ok(r.includes("getOutboxSummary"));assert.ok(r.includes("listDeadLetters"));assert.ok(!r.includes("SELECT id,tenant_id,event_id,payload"));
});
test("dead-letter requeue appends audit and updates outbox in one tenant transaction",()=>{
 const r=fs.readFileSync(new URL("../backend/api/src/platform/audit-integrity-p207-repository.mjs",import.meta.url),"utf8");
 for(const x of ["identity.evidence_audit_heads","identity.evidence_audit_events","identity.evidence_audit_delivery_outbox","identity.evidence_audit_outbox_operations","commandId"])assert.ok(r.includes(x),x);
});
test("API endpoints require persisted platform permissions and MFA for replay",()=>{
 const r=fs.readFileSync(new URL("../backend/api/src/platform/audit-integrity-p207-routes.ts",import.meta.url),"utf8");
 for(const x of ["platform.evidence_audit.integrity.read","platform.evidence_audit.outbox.read","platform.evidence_audit.outbox.requeue","requireRecentMfa"])assert.ok(r.includes(x),x);
});
test("server mounts the audit operations router",()=>assert.ok(fs.readFileSync(new URL("../backend/api/src/server.ts",import.meta.url),"utf8").includes("auditIntegrityP207Router")));
test("migration defines forced tenant RLS, append-only history and auto schedules",()=>{
 const s=fs.readFileSync(new URL("../database/migrations/202611280129-gr7-p207-database-backed-audit-worker-and-operations.sql",import.meta.url),"utf8");
 for(const x of ["evidence_audit_integrity_schedules","evidence_audit_integrity_runs","evidence_audit_integrity_discrepancies","evidence_audit_outbox_operations","tenant_audit_integrity_schedule_create","ON CONFLICT(tenant_id) DO NOTHING"])assert.ok(s.includes(x),x);
 assert.equal((s.match(/FORCE ROW LEVEL SECURITY/g)||[]).length,4);assert.equal((s.match(/BEFORE UPDATE OR DELETE ON/g)||[]).length,3);
});
