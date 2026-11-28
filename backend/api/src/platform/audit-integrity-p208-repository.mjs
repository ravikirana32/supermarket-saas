export function createAuditIntegrityP208Repository({db,queryTypes={}}={}){
  if(!db?.transaction||!db?.query)throw new Error('AUDIT_P208_DATABASE_REQUIRED');
  const select=queryTypes.SELECT??'SELECT';
  const cleanLimit=x=>Math.max(1,Math.min(100,Number.isInteger(Number(x))?Number(x):25));
  const scoped=(tenantId,fn)=>{
    if(!tenantId)throw new Error('AUDIT_TENANT_REQUIRED');
    return db.transaction(async transaction=>{
      await db.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId},transaction});
      return fn(transaction);
    });
  };
  return Object.freeze({
    async listProviderCertifications({tenantId,limit=25}={}){
      return scoped(tenantId,transaction=>db.query(
        `SELECT id,provider_code AS "providerCode",status,endpoint_origin AS "endpointOrigin",
                certificate_sha256 AS "certificateSha256",result_summary AS "resultSummary",
                production_enabled AS "productionEnabled",started_at AS "startedAt",completed_at AS "completedAt"
           FROM identity.evidence_audit_provider_certifications
          WHERE tenant_id=:tenantId ORDER BY completed_at DESC LIMIT :limit`,
        {replacements:{tenantId,limit:cleanLimit(limit)},type:select,transaction}));
    },
    async listWorkerHeartbeats({tenantId,staleAfterSeconds=90}={}){
      return scoped(tenantId,transaction=>db.query(
        `SELECT worker_id AS "workerId",heartbeat_at AS "heartbeatAt",state,
                last_run_id AS "lastRunId",last_error_code AS "lastErrorCode",
                (heartbeat_at>=now()-make_interval(secs=>:staleAfterSeconds)) AS "isFresh"
           FROM identity.evidence_audit_worker_heartbeats
          WHERE tenant_id=:tenantId ORDER BY heartbeat_at DESC`,
        {replacements:{tenantId,staleAfterSeconds:Math.max(15,Math.min(3600,Number(staleAfterSeconds)||90))},type:select,transaction}));
    }
  });
}
