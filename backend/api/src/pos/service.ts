import { createHash, randomBytes } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { quotePrice } from "../pricing/service.js";

const sha256=(value:string)=>createHash("sha256").update(value,"utf8").digest("hex");
export const hashTerminalSecret=(value:string)=>sha256(value);

export async function registerTerminal(tenantId:string,input:{
 storeId:string;terminalCode:string;displayName:string;deviceFingerprint:string;actorUserId:string;idleTimeoutMinutes?:number;requireOpenShift?:boolean;
}) {
 const secret=randomBytes(32).toString("base64url");
 const fingerprintHash=sha256(input.deviceFingerprint);
 let rows:any;
 try { rows=await withTenantTransaction(tenantId,async tx=>{
  const existing=await sequelize.query<{id:string}>(
   `SELECT id FROM pos.terminals WHERE tenant_id=:tenantId AND device_fingerprint_hash=:fingerprint AND status IN ('active','suspended') FOR UPDATE`,
   {replacements:{tenantId,fingerprint:fingerprintHash},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length) throw Object.assign(new Error("DEVICE_ALREADY_REGISTERED"),{statusCode:409});
  const created=await sequelize.query<any>(`
   INSERT INTO pos.terminals(tenant_id,store_id,terminal_code,display_name,device_fingerprint_hash,secret_hash,registered_by,idle_timeout_minutes,require_open_shift)
   SELECT :tenantId,s.id,:terminalCode,:displayName,:fingerprint,:secretHash,:actor,:idleTimeoutMinutes,:requireOpenShift
   FROM store.stores s WHERE s.id=:storeId AND s.tenant_id=:tenantId AND s.status='active'
   RETURNING id,store_id,terminal_code,display_name,status,idle_timeout_minutes,require_open_shift,created_at`,
   {replacements:{tenantId,storeId:input.storeId,terminalCode:input.terminalCode,displayName:input.displayName,fingerprint:fingerprintHash,secretHash:hashTerminalSecret(secret),actor:input.actorUserId,idleTimeoutMinutes:input.idleTimeoutMinutes??30,requireOpenShift:input.requireOpenShift??false},
    type:QueryTypes.SELECT,transaction:tx});
  if(!created.length) throw Object.assign(new Error("ACTIVE_STORE_NOT_FOUND"),{statusCode:404});
  await sequelize.query(`INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id)
   VALUES(:tenantId,:terminalId,'registered',:actor)`,
   {replacements:{tenantId,terminalId:created[0].id,actor:input.actorUserId},type:QueryTypes.INSERT,transaction:tx});
  return created[0];
 }); } catch(error:any) {
  if(error?.original?.code==="23505" || error?.name==="SequelizeUniqueConstraintError")
   throw Object.assign(new Error("TERMINAL_CODE_OR_DEVICE_ALREADY_REGISTERED"),{statusCode:409});
  throw error;
 }
 return {terminal:rows,terminalSecret:secret,secretDisplayedOnce:true};
}

export async function listTerminals(tenantId:string,storeId:string) {
 return withTenantTransaction(tenantId,tx=>sequelize.query(`
  SELECT id,terminal_code AS "terminalCode",display_name AS "displayName",status,
   last_seen_at AS "lastSeenAt",created_at AS "createdAt",revoked_at AS "revokedAt",
   idle_timeout_minutes AS "idleTimeoutMinutes",require_open_shift AS "requireOpenShift",
   secret_version AS "secretVersion",secret_rotated_at AS "secretRotatedAt",
   idle_locked_at AS "idleLockedAt",loss_reported_at AS "lossReportedAt",remote_wipe_requested_at AS "remoteWipeRequestedAt"
  FROM pos.terminals WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY terminal_code`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function revokeTerminal(tenantId:string,storeId:string,terminalId:string,actorUserId:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`UPDATE pos.terminals SET status='revoked',revoked_at=now(),updated_at=now()
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:terminalId AND status<>'revoked'
   RETURNING id,store_id,status,revoked_at`,
   {replacements:{tenantId,storeId,terminalId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length) throw Object.assign(new Error("TERMINAL_NOT_FOUND_OR_ALREADY_REVOKED"),{statusCode:404});
  await sequelize.query(`INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id)
   VALUES(:tenantId,:terminalId,'revoked',:actor)`,
   {replacements:{tenantId,terminalId,actor:actorUserId},type:QueryTypes.INSERT,transaction:tx});
  return rows[0];
 });
}
export async function authenticateTerminal(tenantId:string,input:{terminalId:string;secret:string;userId:string}) {
 const outcome=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT t.id,t.store_id,t.terminal_code,t.display_name,t.idle_timeout_minutes,t.idle_locked_at,t.last_seen_at,t.require_open_shift FROM pos.terminals t JOIN store.store_memberships sm ON sm.store_id=t.store_id AND sm.tenant_id=t.tenant_id AND sm.user_id=:userId AND sm.status='active' WHERE t.tenant_id=:tenantId AND t.id=:terminalId AND t.secret_hash=:secretHash AND t.status='active' FOR UPDATE OF t",
   {replacements:{tenantId,terminalId:input.terminalId,secretHash:hashTerminalSecret(input.secret),userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  const terminal=rows[0];
  if(!terminal) throw Object.assign(new Error("POS_TERMINAL_AUTHENTICATION_FAILED"),{statusCode:401});
  const idleMinutes=Number(terminal.idle_timeout_minutes??0);
  const timedOut=idleMinutes>0 && terminal.last_seen_at && new Date(terminal.last_seen_at).getTime()<Date.now()-idleMinutes*60_000;
  if(terminal.idle_locked_at || timedOut){
   if(!terminal.idle_locked_at){
    await sequelize.query("UPDATE pos.terminals SET idle_locked_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:terminalId",
     {replacements:{tenantId,terminalId:input.terminalId},transaction:tx});
    await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id,metadata) VALUES(:tenantId,:terminalId,'idle_locked',:userId,'{\"reason\":\"idle_timeout\"}'::jsonb)",
     {replacements:{tenantId,terminalId:input.terminalId,userId:input.userId},transaction:tx});
   }
   return {idleLocked:true};
  }
  if(terminal.require_open_shift){
   const shifts=await sequelize.query<any>("SELECT id FROM cash.shifts WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND cashier_user_id=:userId AND status='open' LIMIT 1",
    {replacements:{tenantId,terminalId:input.terminalId,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
   if(!shifts.length) throw Object.assign(new Error("POS_OPEN_SHIFT_REQUIRED"),{statusCode:409});
  }
  await sequelize.query("UPDATE pos.terminals SET last_seen_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:terminalId",
   {replacements:{tenantId,terminalId:input.terminalId},type:QueryTypes.UPDATE,transaction:tx});
  await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id) VALUES(:tenantId,:terminalId,'authenticated',:userId)",
   {replacements:{tenantId,terminalId:input.terminalId,userId:input.userId},transaction:tx});
  return {id:terminal.id,storeId:terminal.store_id,terminalCode:terminal.terminal_code,displayName:terminal.display_name};
 });
 if("idleLocked" in outcome) throw Object.assign(new Error("POS_TERMINAL_IDLE_LOCKED"),{statusCode:423});
 return outcome;
}

export async function rotateTerminalSecret(tenantId:string,storeId:string,terminalId:string,actorUserId:string) {
 const secret=randomBytes(32).toString("base64url");
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("UPDATE pos.terminals SET secret_hash=:secretHash,secret_version=secret_version+1,secret_rotated_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:terminalId AND status<>'revoked' RETURNING id,secret_version,secret_rotated_at",
   {replacements:{tenantId,storeId,terminalId,secretHash:hashTerminalSecret(secret)},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length) throw Object.assign(new Error("TERMINAL_NOT_FOUND_OR_REVOKED"),{statusCode:404});
  await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id,metadata) VALUES(:tenantId,:terminalId,'secret_rotated',:actor,'{\"secretDisplayedOnce\":true}'::jsonb)",
   {replacements:{tenantId,terminalId,actor:actorUserId},transaction:tx});
  return {terminalId,terminalSecret:secret,secretVersion:rows[0].secret_version,secretRotatedAt:rows[0].secret_rotated_at,secretDisplayedOnce:true};
 });
}

export async function updateTerminalPolicy(tenantId:string,storeId:string,terminalId:string,input:{actorUserId:string;idleTimeoutMinutes:number;requireOpenShift:boolean}) {
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("UPDATE pos.terminals SET idle_timeout_minutes=:idleTimeoutMinutes,require_open_shift=:requireOpenShift,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:terminalId AND status<>'revoked' RETURNING id,idle_timeout_minutes,require_open_shift",
   {replacements:{tenantId,storeId,terminalId,...input},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length) throw Object.assign(new Error("TERMINAL_NOT_FOUND_OR_REVOKED"),{statusCode:404});
  await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id,metadata) VALUES(:tenantId,:terminalId,'policy_updated',:actor,:metadata::jsonb)",
   {replacements:{tenantId,terminalId,actor:input.actorUserId,metadata:JSON.stringify({idleTimeoutMinutes:input.idleTimeoutMinutes,requireOpenShift:input.requireOpenShift})},transaction:tx});
  return rows[0];
 });
}

export async function setTerminalStatus(tenantId:string,storeId:string,terminalId:string,actorUserId:string,action:"suspend"|"resume") {
 return withTenantTransaction(tenantId,async tx=>{
  const status=action==="suspend"?"suspended":"active";
  const rows=await sequelize.query<any>("UPDATE pos.terminals SET status=:status,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:terminalId AND ((:status='suspended' AND status='active') OR (:status='active' AND status='suspended')) RETURNING id,status",
   {replacements:{tenantId,storeId,terminalId,status},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length) throw Object.assign(new Error("TERMINAL_NOT_FOUND_OR_INVALID_STATE"),{statusCode:409});
  await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id) VALUES(:tenantId,:terminalId,:eventType,:actor)",
   {replacements:{tenantId,terminalId,eventType:action==="suspend"?"suspended":"resumed",actor:actorUserId},transaction:tx});
  return rows[0];
 });
}

export async function reportTerminalLost(tenantId:string,storeId:string,terminalId:string,actorUserId:string,reason:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("UPDATE pos.terminals SET status='revoked',revoked_at=now(),loss_reported_at=now(),remote_wipe_requested_at=now(),idle_locked_at=COALESCE(idle_locked_at,now()),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:terminalId AND status<>'revoked' RETURNING id,status,revoked_at,loss_reported_at,remote_wipe_requested_at",
   {replacements:{tenantId,storeId,terminalId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length) throw Object.assign(new Error("TERMINAL_NOT_FOUND_OR_ALREADY_REVOKED"),{statusCode:404});
  await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id,metadata) VALUES(:tenantId,:terminalId,'lost_device_reported',:actor,:metadata::jsonb)",
   {replacements:{tenantId,terminalId,actor:actorUserId,metadata:JSON.stringify({reason})},transaction:tx});
  return {...rows[0],remoteWipeRequested:true,physicalWipeRequiresManagedDeviceAgent:true};
 });
}

export async function unlockTerminal(tenantId:string,storeId:string,terminalId:string,actorUserId:string) {
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("UPDATE pos.terminals SET idle_locked_at=NULL,last_seen_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:terminalId AND status='active' AND idle_locked_at IS NOT NULL RETURNING id",
   {replacements:{tenantId,storeId,terminalId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length) throw Object.assign(new Error("TERMINAL_NOT_IDLE_LOCKED_OR_INACTIVE"),{statusCode:409});
  await sequelize.query("INSERT INTO pos.terminal_audit_events(tenant_id,terminal_id,event_type,actor_user_id) VALUES(:tenantId,:terminalId,'idle_unlocked',:actor)",
   {replacements:{tenantId,terminalId,actor:actorUserId},transaction:tx});
  return {terminalId,idleUnlocked:true};
 });
}
export async function searchPosCatalogue(tenantId:string,storeId:string,search:string,limit=25) {
 return withTenantTransaction(tenantId,tx=>sequelize.query(`
  SELECT p.id AS "productId",p.name,p.product_type AS "productType",p.tax_code AS "taxCode",
   v.id AS "variantId",v.sku,v.barcode,v.variant_name AS "variantName",v.attributes,
   u.code AS "baseUom"
  FROM catalogue.products p
  JOIN catalogue.tenant_assortments ta ON ta.tenant_id=p.tenant_id AND ta.product_id=p.id AND ta.is_enabled=true
  LEFT JOIN catalogue.store_assortments sa ON sa.tenant_id=p.tenant_id AND sa.product_id=p.id AND sa.store_id=:storeId
  JOIN catalogue.product_variants v ON v.product_id=p.id AND v.tenant_id=p.tenant_id AND v.status='active'
  JOIN catalogue.units_of_measure u ON u.id=p.base_uom_id
  WHERE p.tenant_id=:tenantId AND p.status='active' AND COALESCE(sa.is_enabled,true)=true
   AND (:search='' OR p.name ILIKE :pattern OR v.sku ILIKE :pattern OR v.barcode ILIKE :pattern)
  ORDER BY p.name,v.sku LIMIT :limit`,
  {replacements:{tenantId,storeId,search,pattern:`%${search}%`,limit:Math.min(Math.max(limit,1),100)},
   type:QueryTypes.SELECT,transaction:tx}));
}

export async function quotePosPrice(tenantId:string,storeId:string,input:{variantId:string;quantity:string;asOf?:string}) {
 const stateRows=await withTenantTransaction(tenantId,tx=>sequelize.query<{state_code:string}>(
  `SELECT state_code FROM store.store_addresses WHERE tenant_id=:tenantId AND store_id=:storeId
   AND address_type='registered' ORDER BY created_at ASC LIMIT 1`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
 if(!stateRows.length) throw Object.assign(new Error("STORE_REGISTERED_STATE_NOT_CONFIGURED"),{statusCode:409});
 return quotePrice(tenantId,{...input,channel:"pos",storeId,stateCode:stateRows[0].state_code,supplyInterstate:false});
}
