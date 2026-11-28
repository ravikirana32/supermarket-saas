const clean = x => String(x ?? "").slice(0,100);
export function createProviderOperationalReadinessP219Repository({db,queryTypes={}}={}){
 if(!db?.transaction||!db?.query)throw new Error("P219_DATABASE_REQUIRED");
 const select=queryTypes.SELECT??"SELECT",q=(sql,replacements,t)=>db.query(sql,{replacements,transaction:t,type:select});
 async function tx(tenantId,fn){if(!tenantId)throw new Error("P219_TENANT_REQUIRED");return db.transaction(async t=>{await db.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId},transaction:t});return fn(t);});}
 return Object.freeze({async getReadiness({tenantId,providerCode}={}){
  return tx(tenantId,async t=>{
   const providers=await q("SELECT p.id,p.provider_code AS \\"providerCode\\",p.status AS \\"registryStatus\\",p.endpoint_origin AS \\"endpointOrigin\\",c.status AS \\"certificationStatus\\",c.completed_at AS \\"certifiedAt\\",c.production_enabled AS \\"productionEnabled\\" FROM identity.evidence_audit_provider_registry p LEFT JOIN identity.evidence_audit_provider_certifications c ON c.tenant_id=p.tenant_id AND c.id=p.certification_id WHERE p.tenant_id=:tenantId AND p.provider_code=:providerCode",{tenantId,providerCode},t);
   if(!providers.length)return{providerCode,status:"BLOCKED",productionReady:false,productionEnabled:false,issues:["PROVIDER_NOT_REGISTERED"],nextActions:["Complete provider registration and certification"]};
   const provider=providers[0];
   const heartbeats=await q("SELECT worker_id AS \\"workerId\\",state,heartbeat_at AS \\"heartbeatAt\\",last_error_code AS \\"lastErrorCode\\" FROM identity.evidence_audit_worker_heartbeats WHERE tenant_id=:tenantId AND (worker_id ILIKE '%provider%' OR worker_id ILIKE '%refund%' OR worker_id ILIKE '%payment%') ORDER BY heartbeat_at DESC LIMIT 50",{tenantId},t);
   const circuitRows=await q("SELECT state,failure_count AS \\"failureCount\\",open_until AS \\"openUntil\\",last_error_code AS \\"lastErrorCode\\",updated_at AS \\"updatedAt\\" FROM identity.evidence_audit_p217_provider_circuit_state WHERE tenant_id=:tenantId AND provider_id=:providerId",{tenantId,providerId:provider.id},t);
   const incidents=await q("SELECT severity,COUNT(*)::integer AS count FROM identity.evidence_audit_provider_incidents WHERE tenant_id=:tenantId AND status IN ('OPEN','ACKNOWLEDGED','MITIGATING') GROUP BY severity",{tenantId},t);
   const operations=await q("SELECT COUNT(*)::integer AS total,COUNT(*) FILTER(WHERE outcome='SUCCEEDED')::integer AS succeeded,COUNT(*) FILTER(WHERE outcome='FAILED')::integer AS failed,COUNT(*) FILTER(WHERE outcome='DENIED')::integer AS denied,MAX(started_at) AS \\"lastOperationAt\\" FROM (SELECT outcome,started_at FROM identity.evidence_audit_p212_provider_operation_events WHERE tenant_id=:tenantId AND provider_code=:providerCode AND started_at>now()-interval '24 hours' UNION ALL SELECT 'DENIED'::varchar AS outcome,attempted_at AS started_at FROM identity.evidence_audit_p215_provider_gate_denials WHERE tenant_id=:tenantId AND provider_code=:providerCode AND attempted_at>now()-interval '24 hours') x",{tenantId,providerCode},t);
   const circuit=circuitRows[0]??null,ops=operations[0]??{total:0,succeeded:0,failed:0,denied:0};
   const now=Date.now(),stale=heartbeats.filter(h=>now-new Date(h.heartbeatAt).getTime()>300000||["DEGRADED","STOPPING"].includes(h.state));
   const incidentCount=incidents.reduce((n,x)=>n+Number(x.count),0),critical=incidents.filter(x=>["HIGH","CRITICAL"].includes(x.severity)).reduce((n,x)=>n+Number(x.count),0);
   const issues=[],nextActions=[];
   if(provider.registryStatus!=="ACTIVE"){issues.push("PROVIDER_NOT_ACTIVE");nextActions.push("Resolve provider registry lifecycle state");}
   if(provider.certificationStatus!=="CERTIFIED"){issues.push("PROVIDER_SANDBOX_NOT_CERTIFIED");nextActions.push("Complete and approve provider sandbox certification");}
   if(provider.productionEnabled!==false){issues.push("PRODUCTION_ENABLEMENT_POLICY_VIOLATION");}
   if(!circuit){issues.push("PROVIDER_CIRCUIT_NOT_INITIALIZED");nextActions.push("Run a governed sandbox operation to initialize circuit state");}
   else if(circuit.state==="OPEN"){issues.push("PROVIDER_CIRCUIT_OPEN");nextActions.push("Investigate provider failures and wait for controlled half-open probe");}
   if(!heartbeats.length||stale.length){issues.push("PROVIDER_WORKER_HEARTBEAT_STALE");nextActions.push("Restore provider/refund/payment worker heartbeat");}
   if(critical){issues.push("OPEN_HIGH_OR_CRITICAL_PROVIDER_INCIDENTS");nextActions.push("Mitigate high/critical provider incidents");}
   if(Number(ops.failed)>0){issues.push("RECENT_PROVIDER_OPERATION_FAILURES");nextActions.push("Review failed operation history and provider transport errors");}
   const blocked=issues.some(x=>["PROVIDER_NOT_ACTIVE","PROVIDER_SANDBOX_NOT_CERTIFIED","PROVIDER_CIRCUIT_OPEN","PRODUCTION_ENABLEMENT_POLICY_VIOLATION"].includes(x));
   const status=blocked?"BLOCKED":issues.length?"DEGRADED":"SANDBOX_READY";
   return{providerCode,providerId:provider.id,registryStatus:provider.registryStatus,endpointOrigin:provider.endpointOrigin,certification:{status:provider.certificationStatus,completedAt:provider.certifiedAt,productionEnabled:provider.productionEnabled},circuit:circuit?{state:circuit.state,failureCount:Number(circuit.failureCount),openUntil:circuit.openUntil,lastErrorCode:circuit.lastErrorCode,updatedAt:circuit.updatedAt}:{state:"NOT_INITIALIZED"},workers:{count:heartbeats.length,staleCount:stale.length,latest:heartbeats[0]??null},incidents:{open:incidentCount,highOrCritical:critical,bySeverity:incidents},operations24h:{total:Number(ops.total),succeeded:Number(ops.succeeded),failed:Number(ops.failed),denied:Number(ops.denied),lastOperationAt:ops.lastOperationAt??null},status,productionReady:false,productionEnabled:false,issues,nextActions};
  });
 }});
}
