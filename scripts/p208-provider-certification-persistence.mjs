import pg from 'pg';
import { createEvidenceObjectProviderClient, runEvidenceProviderSandboxCertification } from './p208-evidence-provider-certification-lib.mjs';

const { Pool }=pg;
const enabled=process.env.EVIDENCE_PROVIDER_SANDBOX_ENABLED==='true';
if(!enabled)throw new Error('EVIDENCE_PROVIDER_SANDBOX_ENABLED=true is required');
const tenantId=process.env.EVIDENCE_PROVIDER_TENANT_ID;
const providerCode=process.env.EVIDENCE_PROVIDER_CODE;
const baseUrl=process.env.EVIDENCE_PROVIDER_SANDBOX_URL;
const token=process.env.EVIDENCE_PROVIDER_SANDBOX_TOKEN;
const databaseUrl=process.env.DATABASE_URL;
if(!tenantId||!providerCode||!baseUrl||!token||!databaseUrl)throw new Error('P208_SANDBOX_CONFIGURATION_INCOMPLETE');
if(process.env.EVIDENCE_PROVIDER_PRODUCTION_ENABLED==='true')throw new Error('P208_SANDBOX_RUNNER_CANNOT_ENABLE_PRODUCTION');
const client=createEvidenceObjectProviderClient({baseUrl,token,timeoutMs:Number(process.env.EVIDENCE_PROVIDER_TIMEOUT_MS??8000)});
const result=await runEvidenceProviderSandboxCertification(client,{tenantId,providerCode});
const pool=new Pool({connectionString:databaseUrl,max:1,ssl:process.env.DATABASE_SSL==='true'?{rejectUnauthorized:true}:undefined});
try{
  const db=await pool.connect();
  try{
    await db.query('BEGIN');
    await db.query("SELECT set_config('app.tenant_id',$1,true)",[tenantId]);
    const inserted=await db.query(
      `INSERT INTO identity.evidence_audit_provider_certifications
       (tenant_id,provider_code,status,endpoint_origin,certificate_sha256,result_summary,production_enabled,started_at,completed_at)
       VALUES($1,$2,$3,$4,$5,$6::jsonb,false,$7,$8) RETURNING id`,
      [tenantId,providerCode,result.status,client.endpointOrigin,result.certificateSha256,JSON.stringify({checkCount:result.checkCount,passed:result.passed,failed:result.failed,productionEnabled:false}),result.startedAt,result.completedAt]);
    for(const item of result.checks){
      await db.query(
        `INSERT INTO identity.evidence_audit_provider_certification_checks
         (tenant_id,certification_id,check_name,status,error_code,evidence)
         VALUES($1,$2,$3,$4,$5,$6::jsonb)`,
        [tenantId,inserted.rows[0].id,item.name,item.status,item.errorCode??null,JSON.stringify(item.evidence??{})]);
    }
    await db.query('COMMIT');
    console.log(JSON.stringify({certificationId:inserted.rows[0].id,status:result.status,certificateSha256:result.certificateSha256,productionEnabled:false},null,2));
  }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
}finally{await pool.end();}
process.exitCode=result.status==='CERTIFIED'?0:2;
