import pg from 'pg';
const tenantId=process.env.BOOTSTRAP_TENANT_ID;
const userId=process.env.BOOTSTRAP_TENANT_OWNER_USER_ID;
const databaseUrl=process.env.DATABASE_URL;
if(!databaseUrl||!tenantId||!userId||!/^([0-9a-f-]{36})$/i.test(tenantId)||!/^([0-9a-f-]{36})$/i.test(userId)){
  console.error('Set DATABASE_URL, BOOTSTRAP_TENANT_ID and BOOTSTRAP_TENANT_OWNER_USER_ID (UUIDs).');process.exit(2);
}
const client=new pg.Client({connectionString:databaseUrl});await client.connect();
try{
 await client.query('BEGIN');
 await client.query("SELECT pg_advisory_xact_lock(hashtext('supermarket-saas-tenant-owner-bootstrap'),hashtext($1))",[tenantId]);
 await client.query("SELECT set_config('app.tenant_id',$1,true)",[tenantId]);
 const tenant=await client.query("SELECT id FROM tenant.tenants WHERE id=$1 AND status='active' FOR UPDATE",[tenantId]);
 if(!tenant.rowCount)throw new Error('ACTIVE_TENANT_NOT_FOUND');
 const member=await client.query("SELECT user_id FROM tenant.tenant_memberships WHERE tenant_id=$1 AND user_id=$2 AND status='active' FOR UPDATE",[tenantId,userId]);
 if(!member.rowCount)throw new Error('ACTIVE_TENANT_MEMBERSHIP_NOT_FOUND');
 const existing=await client.query('SELECT 1 FROM tenant.tenant_roles WHERE tenant_id=$1 LIMIT 1',[tenantId]);
 if(existing.rowCount)throw new Error('TENANT_ROLES_ALREADY_CONFIGURED');
 await client.query("INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id) SELECT $1,$2,id FROM identity.roles WHERE code='tenant-owner'",[tenantId,userId]);
 await client.query('COMMIT');console.log(`Tenant owner role assigned to ${userId} for tenant ${tenantId}.`);
}catch(error){await client.query('ROLLBACK');console.error(error instanceof Error?error.message:'TENANT_OWNER_BOOTSTRAP_FAILED');process.exitCode=1;}finally{await client.end();}
