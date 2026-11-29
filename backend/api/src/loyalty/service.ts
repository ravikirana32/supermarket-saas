import {QueryTypes, type Transaction} from "sequelize";
import {randomUUID} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});

export type LoyaltyProgramInput={
 name:string;pointsPerUnit:number;spendUnitMinor:string;minimumRedemptionPoints:number;
 maximumRedemptionPoints:number;active:boolean;
};

export async function getLoyaltyProgram(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,store_id AS "storeId",name,points_per_unit AS "pointsPerUnit",
   spend_unit_minor::text AS "spendUnitMinor",minimum_redemption_points AS "minimumRedemptionPoints",
   maximum_redemption_points AS "maximumRedemptionPoints",active,created_at AS "createdAt",updated_at AS "updatedAt"
   FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??null;
 });
}
export async function upsertLoyaltyProgram(tenantId:string,storeId:string,input:LoyaltyProgramInput){
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.loyalty_programs
   (tenant_id,store_id,name,points_per_unit,spend_unit_minor,minimum_redemption_points,maximum_redemption_points,active)
   VALUES(:tenantId,:storeId,:name,:pointsPerUnit,:spendUnitMinor,:minimumRedemptionPoints,:maximumRedemptionPoints,:active)
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET name=EXCLUDED.name,points_per_unit=EXCLUDED.points_per_unit,
    spend_unit_minor=EXCLUDED.spend_unit_minor,minimum_redemption_points=EXCLUDED.minimum_redemption_points,
    maximum_redemption_points=EXCLUDED.maximum_redemption_points,active=EXCLUDED.active,updated_at=now()
   RETURNING id,store_id AS "storeId",name,points_per_unit AS "pointsPerUnit",spend_unit_minor::text AS "spendUnitMinor",
    minimum_redemption_points AS "minimumRedemptionPoints",maximum_redemption_points AS "maximumRedemptionPoints",active,updated_at AS "updatedAt"`,
   {replacements:{tenantId,storeId,...input},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function getCustomerLoyalty(tenantId:string,userId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)return {account:null,balancePoints:0,ledger:[]};
  const customerId=customers[0].id;
  const accounts=await sequelize.query<any>(`SELECT id,points_balance AS "balancePoints",lifetime_earned AS "lifetimeEarned",
   lifetime_redeemed AS "lifetimeRedeemed",updated_at AS "updatedAt"
   FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const ledger=await sequelize.query<any>(`SELECT id,entry_type AS "entryType",points_delta AS "pointsDelta",
   reference_type AS "referenceType",reference_id AS "referenceId",note,created_at AS "createdAt"
   FROM commerce.loyalty_ledger WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId
   ORDER BY created_at DESC,id DESC LIMIT 50`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  return {account:accounts[0]??null,balancePoints:String(accounts[0]?.balancePoints??"0"),
   lifetimeEarned:String(accounts[0]?.lifetimeEarned??"0"),lifetimeRedeemed:String(accounts[0]?.lifetimeRedeemed??"0"),ledger};
 });
}
export async function adjustCustomerLoyalty(tenantId:string,storeId:string,customerId:string,actorUserId:string,input:{pointsDelta:number;note:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND id=:customerId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)throw fail("CUSTOMER_NOT_FOUND",404);
  const program=await sequelize.query<any>(`SELECT active FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId FOR UPDATE`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!program.length||!program[0].active)throw fail("LOYALTY_PROGRAM_NOT_ACTIVE",409);
  await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id)
   VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
   {replacements:{tenantId,storeId,customerId},transaction:tx});
  const accounts=await sequelize.query<any>(`SELECT id,points_balance FROM commerce.loyalty_accounts
   WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const next=BigInt(String(accounts[0].points_balance))+BigInt(input.pointsDelta);
  if(next<0n||next>9223372036854775807n)throw fail("LOYALTY_BALANCE_OUT_OF_RANGE",409);
  const idempotencyKey="operator-adjustment:"+randomUUID();
  const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
   (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note,actor_user_id)
   VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:delta,'operator',:accountId,:key,:note,:actor)
   RETURNING id,points_delta AS "pointsDelta",created_at AS "createdAt"`,
   {replacements:{tenantId,storeId,accountId:accounts[0].id,customerId,delta:input.pointsDelta,key:idempotencyKey,note:input.note.trim(),actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=:balance,
   lifetime_earned=lifetime_earned+CASE WHEN :delta>0 THEN :delta ELSE 0 END,
   lifetime_redeemed=lifetime_redeemed+CASE WHEN :delta<0 THEN -:delta ELSE 0 END,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:accountId`,
   {replacements:{tenantId,accountId:accounts[0].id,balance:next.toString(),delta:input.pointsDelta},transaction:tx});
  return {ledger:ledger[0],balancePoints:next.toString()};
 });
}

export async function accrueLoyaltyForCompletedOrderInTransaction(tx:Transaction,tenantId:string,storeId:string,orderId:string,customerId:string){
 const orders=await sequelize.query<any>(`SELECT status,payment_status FROM commerce.orders
  WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:orderId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,orderId,customerId},type:QueryTypes.SELECT,transaction:tx});
 if(!orders.length||orders[0].status!=="completed"||orders[0].payment_status!=="paid")return {awarded:0};
 const programs=await sequelize.query<any>(`SELECT points_per_unit,spend_unit_minor::text AS spend_unit_minor,
  maximum_redemption_points FROM commerce.loyalty_programs
  WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR SHARE`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length)return {awarded:0};
 const totals=await sequelize.query<any>(`SELECT COALESCE(SUM(total_minor),0)::text AS total_minor
  FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:orderId`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 const spend=BigInt(totals[0]?.total_minor??"0"),unit=BigInt(programs[0].spend_unit_minor);
 if(unit<=0n||spend<unit)return {awarded:0};
 const computed=(spend/unit)*BigInt(programs[0].points_per_unit);
 const award=computed>1000000000000n?1000000000000n:computed;
 if(award<=0n)return {awarded:0};
 await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id)
  VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
  {replacements:{tenantId,storeId,customerId},transaction:tx});
 const accounts=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
 const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
  (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
  VALUES(:tenantId,:storeId,:accountId,:customerId,'earn',:points,'commerce_order',:orderId,:key,'Completed paid order reward')
  ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId,storeId,accountId:accounts[0].id,customerId,points:award.toString(),orderId,key:"order-completed:"+orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!inserted.length)return {awarded:0};
 await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
  lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
  {replacements:{tenantId,accountId:accounts[0].id,points:award.toString()},transaction:tx});
 return {awarded:award.toString()};
}
