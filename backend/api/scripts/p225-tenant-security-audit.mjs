import pg from "pg";
import { randomUUID } from "node:crypto";

export function evaluateRlsCoverage(rows) {
  const violations=rows.filter(row=>!row.rls_enabled||!row.rls_forced||Number(row.policy_count)<1).map(row=>({schema:row.schema_name,table:row.table_name,rlsEnabled:Boolean(row.rls_enabled),rlsForced:Boolean(row.rls_forced),policyCount:Number(row.policy_count)}));
  return {tenantTableCount:rows.length,violations,coveredCount:rows.length-violations.length};
}

export async function runTenantSecurityAudit(databaseUrl=process.env.P225_DATABASE_URL) {
  if(!databaseUrl) throw new Error("P225_DATABASE_URL_REQUIRED");
  const url=new URL(databaseUrl);
  if(!/(test|p225|ci)/i.test(url.pathname)) throw new Error("P225_REFUSING_NON_TEST_DATABASE");
  const client=new pg.Client({connectionString:databaseUrl,connectionTimeoutMillis:5000});
  await client.connect();
  let schemaName;
  try {
    const role=await client.query("SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user");
    if(!role.rows[0]||role.rows[0].rolsuper||role.rows[0].rolbypassrls) throw new Error("P225_TEST_ROLE_MUST_NOT_BYPASS_RLS");
    const result=await client.query(`
      SELECT n.nspname AS schema_name,c.relname AS table_name,c.relrowsecurity AS rls_enabled,c.relforcerowsecurity AS rls_forced,
        (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid) AS policy_count
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND n.nspname NOT IN ('pg_catalog','information_schema')
        AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attname='tenant_id' AND a.attnum>0 AND NOT a.attisdropped)
      ORDER BY n.nspname,c.relname`);
    const coverage=evaluateRlsCoverage(result.rows);
    schemaName="p225_"+randomUUID().replace(/-/g,"");
    await client.query(`CREATE SCHEMA "${schemaName}"`);
    await client.query(`CREATE TABLE "${schemaName}".scope_probe(id uuid primary key,tenant_id uuid not null,payload text not null)`);
    await client.query(`ALTER TABLE "${schemaName}".scope_probe ENABLE ROW LEVEL SECURITY`);
    await client.query(`ALTER TABLE "${schemaName}".scope_probe FORCE ROW LEVEL SECURITY`);
    await client.query(`CREATE POLICY tenant_scope ON "${schemaName}".scope_probe USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)`);
    const tenantA=randomUUID(),tenantB=randomUUID();
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)",[tenantA]);
    await client.query(`INSERT INTO "${schemaName}".scope_probe(id,tenant_id,payload) VALUES($1,$2,'tenant-a')`,[randomUUID(),tenantA]);
    await client.query("COMMIT");
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.tenant_id',$1,true)",[tenantB]);
    const isolated=await client.query(`SELECT * FROM "${schemaName}".scope_probe`);
    let crossTenantWriteDenied=false;
    try { await client.query(`INSERT INTO "${schemaName}".scope_probe(id,tenant_id,payload) VALUES($1,$2,'forbidden')`,[randomUUID(),tenantA]); }
    catch { crossTenantWriteDenied=true; }
    await client.query("ROLLBACK");
    const fixturePassed=isolated.rowCount===0&&crossTenantWriteDenied;
    return {phase:"P225",databaseRole:role.rows[0].current_user,superuser:role.rows[0].rolsuper,bypassRls:role.rows[0].rolbypassrls,...coverage,fixture:{tenantAInvisibleToTenantB:isolated.rowCount===0,crossTenantWriteDenied,passed:fixturePassed}};
  } finally {
    if(schemaName) await client.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`).catch(()=>undefined);
    await client.end();
  }
}

if(process.argv[1]&&process.argv[1].endsWith("p225-tenant-security-audit.mjs")){
 runTenantSecurityAudit().then(report=>{const json=JSON.stringify(report,null,2);console.log(json);if(process.env.P225_REPORT_PATH){const fs=require("node:fs");fs.writeFileSync(process.env.P225_REPORT_PATH,json+"\\n",{mode:0o600});}if(process.argv.includes("--strict")&&(report.violations.length||!report.fixture.passed))process.exitCode=1;}).catch(error=>{console.error(error.message);process.exitCode=1;});
}
