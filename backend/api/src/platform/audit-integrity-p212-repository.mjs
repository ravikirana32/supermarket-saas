import { randomUUID } from "node:crypto";
import { assertProviderOperationContext, decideProviderOperation } from "../../../../scripts/p211-provider-operation-guard.mjs";
const cleanCode = x => String(x ?? "").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100);
export function createAuditIntegrityP212Repository({ db, queryTypes = {} } = {}) {
 if (!db?.transaction || !db?.query) throw new Error("AUDIT_P212_DATABASE_REQUIRED");
 const select = queryTypes.SELECT ?? "SELECT";
 const query = (sql, replacements, transaction, type = true) => db.query(sql, { replacements, transaction, ...(type ? { type: select } : {}) });
 async function tenantTransaction(tenantId, fn) {
  if (!tenantId) throw new Error("AUDIT_TENANT_REQUIRED");
  return db.transaction(async transaction => {
   await db.query("SELECT set_config('app.tenant_id',:tenantId,true)", { replacements: { tenantId }, transaction });
   return fn(transaction);
  });
 }
 return Object.freeze({
  async executeProviderOperation(input = {}, operation) {
   const context = assertProviderOperationContext(input);
   if (typeof operation !== "function") throw new Error("P212_PROVIDER_OPERATION_CALLBACK_REQUIRED");
   let failure = null, denial = null, value, operationId = randomUUID();
   const startedAt = Date.now();
   const result = await tenantTransaction(context.tenantId, async transaction => {
    let provider = null, decision = null;
    try {
     const providers = await query("SELECT id,status,endpoint_origin AS \"endpointOrigin\" FROM identity.evidence_audit_provider_registry WHERE tenant_id=:tenantId AND provider_code=:providerCode FOR SHARE",
      { tenantId: context.tenantId, providerCode: context.providerCode }, transaction);
     provider = providers[0] ?? null;
     if (!provider) throw Object.assign(new Error("PROVIDER_NOT_FOUND"), { statusCode: 404 });
     if (input.endpointOrigin && new URL(input.endpointOrigin).origin !== new URL(provider.endpointOrigin).origin)
      throw Object.assign(new Error("P212_PROVIDER_ENDPOINT_MISMATCH"), { statusCode: 409 });
     const controls = await query("SELECT id,status,scope,expires_at AS \"expiresAt\" FROM identity.evidence_audit_p210_emergency_controls WHERE tenant_id=:tenantId AND provider_id=:providerId FOR SHARE",
      { tenantId: context.tenantId, providerId: provider.id }, transaction);
     const activeControl = controls.find(c => c.status === "ACTIVE" && new Date(c.expiresAt).getTime() > Date.now()
      && c.scope?.providerCodes?.includes(context.providerCode) && c.scope?.actions?.includes(context.action));
     const effectiveState = activeControl ? "EMERGENCY_DISABLED" : "ENABLED";
     let grant = null;
     if (context.breakGlassGrantId) {
      const grants = await query("SELECT id,tenant_id AS \"tenantId\",status,expires_at AS \"expiresAt\",actions,scope FROM identity.evidence_audit_p210_breakglass_grants WHERE tenant_id=:tenantId AND id=:id FOR SHARE",
       { tenantId: context.tenantId, id: context.breakGlassGrantId }, transaction);
      if (grants[0]) grant = { ...grants[0], providerCodes: grants[0].scope?.providerCodes ?? [] };
     }
     decision = decideProviderOperation({ registryStatus: provider.status, effectiveState, grant, context });
    } catch (error) {
     denial = error;
     const code = cleanCode(error?.code ?? error?.message ?? "PROVIDER_OPERATION_DENIED");
     let endpointOrigin = null;
     try { if (input.endpointOrigin) endpointOrigin = new URL(input.endpointOrigin).origin; } catch {}
     await query("INSERT INTO identity.evidence_audit_p215_provider_gate_denials(operation_id,tenant_id,provider_code,actor_id,action,endpoint_origin,denial_code,details) VALUES(:operationId,:tenantId,:providerCode,:actorId,:action,:endpointOrigin,:denialCode,CAST(:details AS jsonb))",
      { operationId, tenantId: context.tenantId, providerCode: context.providerCode, actorId: context.actorId, action: context.action,
       endpointOrigin, denialCode: code, details: JSON.stringify({ providerRegistered: Boolean(provider), breakGlassRequested: Boolean(context.breakGlassGrantId) }) }, transaction, false);
     return { denied: true, operationId };
    }
    if (decision.mode === "BREAKGLASS") {
     await query("INSERT INTO identity.evidence_audit_p210_breakglass_events(tenant_id,grant_id,event_type,actor_id,reason,details) VALUES(:tenantId,:grantId,'ACCESS_ASSERTED',:actor,'P212 provider operation boundary assertion',CAST(:details AS jsonb))",
      { tenantId: context.tenantId, grantId: decision.grantId, actor: context.actorId,
       details: JSON.stringify({ providerCode: context.providerCode, action: context.action, operationId, consumer: "P212_ATOMIC_PROVIDER_OPERATION" }) }, transaction, false);
    }
    let outcome = "SUCCEEDED", errorCode = null;
    try { value = await operation({ operationId, tenantId: context.tenantId, providerCode: context.providerCode, actorId: context.actorId, action: context.action }); }
    catch (error) {
     const code = cleanCode(error?.code ?? error?.message ?? "PROVIDER_OPERATION_FAILED");
     if (code.startsWith("PROVIDER_CIRCUIT_")) {
      denial = error;
      await query("INSERT INTO identity.evidence_audit_p215_provider_gate_denials(operation_id,tenant_id,provider_code,actor_id,action,endpoint_origin,denial_code,details) VALUES(:operationId,:tenantId,:providerCode,:actorId,:action,:endpointOrigin,:denialCode,CAST(:details AS jsonb))",
       { operationId, tenantId: context.tenantId, providerCode: context.providerCode, actorId: context.actorId, action: context.action,
        endpointOrigin: provider.endpointOrigin, denialCode: code, details: JSON.stringify({ providerRegistered: true, circuitSuppressed: true }) }, transaction, false);
      return { denied: true, operationId };
     }
     outcome = "FAILED"; errorCode = code; failure = error;
    }
    await query("INSERT INTO identity.evidence_audit_p212_provider_operation_events(operation_id,tenant_id,provider_id,provider_code,actor_id,action,endpoint_origin,outcome,started_at,completed_at,duration_ms,error_code) VALUES(:operationId,:tenantId,:providerId,:providerCode,:actorId,:action,:endpointOrigin,:outcome,to_timestamp(:startedAt/1000.0),now(),:durationMs,:errorCode)",
     { operationId, tenantId: context.tenantId, providerId: provider.id, providerCode: context.providerCode, actorId: context.actorId,
      action: context.action, endpointOrigin: provider.endpointOrigin, outcome, startedAt, durationMs: Math.max(0, Date.now() - startedAt), errorCode }, transaction, false);
    return { decision, operationId };
   });
   if (denial) throw denial;
   if (failure) throw failure;
   return { ...result.decision, operationId: result.operationId, value };
  },
  async listOperationHistory({ tenantId, providerCode, limit = 25 } = {}) {
   const safeLimit = Math.max(1, Math.min(100, Number.isInteger(Number(limit)) ? Number(limit) : 25));
   return tenantTransaction(tenantId, transaction => query(
    "SELECT operation_id AS \"operationId\",provider_code AS \"providerCode\",actor_id AS \"actorId\",action,outcome,started_at AS \"startedAt\",completed_at AS \"completedAt\",duration_ms AS \"durationMs\",error_code AS \"errorCode\" FROM identity.evidence_audit_p212_provider_operation_events WHERE tenant_id=:tenantId AND provider_code=:providerCode UNION ALL SELECT operation_id AS \"operationId\",provider_code AS \"providerCode\",actor_id AS \"actorId\",action,'DENIED'::varchar AS outcome,attempted_at AS \"startedAt\",attempted_at AS \"completedAt\",0::integer AS \"durationMs\",denial_code AS \"errorCode\" FROM identity.evidence_audit_p215_provider_gate_denials WHERE tenant_id=:tenantId AND provider_code=:providerCode ORDER BY \"startedAt\" DESC LIMIT :limit",
    { tenantId, providerCode, limit: safeLimit }, transaction));
  }
 });
}
