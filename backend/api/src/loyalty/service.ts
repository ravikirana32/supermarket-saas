import {QueryTypes, type Transaction} from "sequelize";
import {randomUUID,randomBytes} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});

export type LoyaltyProgramInput={
 name:string;pointsPerUnit:number;spendUnitMinor:string;minimumRedemptionPoints:number;
 maximumRedemptionPoints:number;active:boolean;referralActive:boolean;referralBonusPoints:number;
};

export async function getLoyaltyProgram(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,store_id AS "storeId",name,points_per_unit AS "pointsPerUnit",
   spend_unit_minor::text AS "spendUnitMinor",minimum_redemption_points AS "minimumRedemptionPoints",
   maximum_redemption_points AS "maximumRedemptionPoints",active,referral_active AS "referralActive",referral_bonus_points AS "referralBonusPoints",created_at AS "createdAt",updated_at AS "updatedAt"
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
   (tenant_id,store_id,name,points_per_unit,spend_unit_minor,minimum_redemption_points,maximum_redemption_points,active,referral_active,referral_bonus_points)
   VALUES(:tenantId,:storeId,:name,:pointsPerUnit,:spendUnitMinor,:minimumRedemptionPoints,:maximumRedemptionPoints,:active,:referralActive,:referralBonusPoints)
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET name=EXCLUDED.name,points_per_unit=EXCLUDED.points_per_unit,
    spend_unit_minor=EXCLUDED.spend_unit_minor,minimum_redemption_points=EXCLUDED.minimum_redemption_points,
    maximum_redemption_points=EXCLUDED.maximum_redemption_points,active=EXCLUDED.active,referral_active=EXCLUDED.referral_active,referral_bonus_points=EXCLUDED.referral_bonus_points,updated_at=now()
   RETURNING id,store_id AS "storeId",name,points_per_unit AS "pointsPerUnit",spend_unit_minor::text AS "spendUnitMinor",
    minimum_redemption_points AS "minimumRedemptionPoints",maximum_redemption_points AS "maximumRedemptionPoints",active,referral_active AS "referralActive",referral_bonus_points AS "referralBonusPoints",updated_at AS "updatedAt"`,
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


async function ensureLoyaltyAccountInTransaction(tx:Transaction,tenantId:string,storeId:string,customerId:string){
 await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id)
  VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
  {replacements:{tenantId,storeId,customerId},transaction:tx});
 const rows=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
 return rows[0].id as string;
}
export async function getOrCreateCustomerReferralCode(tenantId:string,userId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const customerId=customers[0].id;
  const programs=await sequelize.query<any>(`SELECT active,referral_active FROM commerce.loyalty_programs
   WHERE tenant_id=:tenantId AND store_id=:storeId`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!programs.length||!programs[0].active||!programs[0].referral_active)throw fail("LOYALTY_REFERRALS_NOT_ACTIVE",409);
  let codes=await sequelize.query<any>(`SELECT id,code,created_at AS "createdAt" FROM commerce.loyalty_referral_codes
   WHERE tenant_id=:tenantId AND store_id=:storeId AND referrer_customer_id=:customerId AND active`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!codes.length){
   for(let attempt=0;attempt<5&&!codes.length;attempt++){
    const code="R"+randomBytes(6).toString("hex").toUpperCase();
    codes=await sequelize.query<any>(`INSERT INTO commerce.loyalty_referral_codes(tenant_id,store_id,referrer_customer_id,code)
     VALUES(:tenantId,:storeId,:customerId,:code)
     ON CONFLICT DO NOTHING RETURNING id,code,created_at AS "createdAt"`,
     {replacements:{tenantId,storeId,customerId,code},type:QueryTypes.SELECT,transaction:tx});
   }
   if(!codes.length)throw fail("REFERRAL_CODE_GENERATION_RETRY",503);
  }
  const counts=await sequelize.query<any>(`SELECT count(*)::int AS invited,
   count(*) FILTER(WHERE status='rewarded')::int AS rewarded
   FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND store_id=:storeId AND referrer_customer_id=:customerId`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  return {code:codes[0].code,createdAt:codes[0].createdAt,invited:Number(counts[0].invited),rewarded:Number(counts[0].rewarded)};
 });
}
export async function applyCustomerReferralCode(tenantId:string,userId:string,storeId:string,code:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const referredCustomerId=customers[0].id;
  const priorOrders=await sequelize.query<any>(`SELECT 1 FROM commerce.orders WHERE tenant_id=:tenantId AND store_id=:storeId
   AND customer_id=:customerId AND status<>'cancelled' LIMIT 1`,
   {replacements:{tenantId,storeId,customerId:referredCustomerId},type:QueryTypes.SELECT,transaction:tx});
  if(priorOrders.length)throw fail("REFERRAL_REQUIRES_NEW_STORE_CUSTOMER",409);
  const rows=await sequelize.query<any>(`SELECT c.id,c.referrer_customer_id AS "referrerCustomerId",c.code
   FROM commerce.loyalty_referral_codes c JOIN commerce.loyalty_programs p
    ON p.tenant_id=c.tenant_id AND p.store_id=c.store_id
   WHERE c.tenant_id=:tenantId AND c.store_id=:storeId AND upper(c.code)=upper(:code)
    AND c.active AND p.active AND p.referral_active FOR UPDATE OF c`,
   {replacements:{tenantId,storeId,code:code.trim()},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("REFERRAL_CODE_INVALID_OR_INACTIVE",404);
  if(rows[0].referrerCustomerId===referredCustomerId)throw fail("SELF_REFERRAL_NOT_ALLOWED",400);
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_referrals
   (tenant_id,store_id,referral_code_id,referrer_customer_id,referred_customer_id)
   VALUES(:tenantId,:storeId,:codeId,:referrerId,:referredId)
   ON CONFLICT(tenant_id,store_id,referred_customer_id) DO NOTHING RETURNING id,status`,
   {replacements:{tenantId,storeId,codeId:rows[0].id,referrerId:rows[0].referrerCustomerId,referredId:referredCustomerId},type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length){
   const existing=await sequelize.query<any>(`SELECT status FROM commerce.loyalty_referrals
    WHERE tenant_id=:tenantId AND store_id=:storeId AND referred_customer_id=:referredId`,
    {replacements:{tenantId,storeId,referredId:referredCustomerId},type:QueryTypes.SELECT,transaction:tx});
   throw fail(existing[0]?.status==="pending"?"REFERRAL_ALREADY_APPLIED":"REFERRAL_ALREADY_PROCESSED",409);
  }
  return {referralId:inserted[0].id,status:inserted[0].status,referrerCode:rows[0].code};
 });
}
export async function accrueLoyaltyForCompletedOrderInTransaction(tx:Transaction,tenantId:string,storeId:string,orderId:string,customerId:string){
 const orders=await sequelize.query<any>(`SELECT status,payment_status FROM commerce.orders
  WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:orderId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,orderId,customerId},type:QueryTypes.SELECT,transaction:tx});
 if(!orders.length||orders[0].status!=="completed"||orders[0].payment_status!=="paid")return {awarded:"0",referralBonus:"0"};
 const programs=await sequelize.query<any>(`SELECT points_per_unit,spend_unit_minor::text AS spend_unit_minor,
  referral_active,referral_bonus_points FROM commerce.loyalty_programs
  WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR SHARE`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length)return {awarded:"0",referralBonus:"0"};
 const totals=await sequelize.query<any>(`SELECT COALESCE(SUM(total_minor),0)::text AS total_minor
  FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:orderId`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 const spend=BigInt(totals[0]?.total_minor??"0"),unit=BigInt(programs[0].spend_unit_minor);
 let award=0n;
 if(unit>0n&&spend>=unit){
  const computed=(spend/unit)*BigInt(programs[0].points_per_unit);
  award=computed>1000000000000n?1000000000000n:computed;
 }
 if(award>0n){
  const accountId=await ensureLoyaltyAccountInTransaction(tx,tenantId,storeId,customerId);
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
   (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
   VALUES(:tenantId,:storeId,:accountId,:customerId,'earn',:points,'commerce_order',:orderId,:key,'Completed paid order reward')
   ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
   {replacements:{tenantId,storeId,accountId,customerId,points:award.toString(),orderId,key:"order-completed:"+orderId},type:QueryTypes.SELECT,transaction:tx});
  if(inserted.length)await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
   lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
   {replacements:{tenantId,accountId,points:award.toString()},transaction:tx});
  else award=0n;
 }
 let referralBonus=0n;
 if(programs[0].referral_active&&Number(programs[0].referral_bonus_points)>0){
  const referrals=await sequelize.query<any>(`SELECT id,referrer_customer_id AS "referrerCustomerId"
   FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND store_id=:storeId
    AND referred_customer_id=:customerId AND status='pending' FOR UPDATE`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  for(const referral of referrals){
   const bonus=BigInt(programs[0].referral_bonus_points);
   const recipients=[{recipient:referral.referrerCustomerId,role:"referrer"},{recipient:customerId,role:"referred"}].sort((a,b)=>a.recipient.localeCompare(b.recipient));
   for(const {recipient,role} of recipients){
    const accountId=await ensureLoyaltyAccountInTransaction(tx,tenantId,storeId,recipient);
    const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
     (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
     VALUES(:tenantId,:storeId,:accountId,:customerId,'referral',:points,'loyalty_referral',:referralId,:key,:note)
     ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
     {replacements:{tenantId,storeId,accountId,customerId:recipient,points:bonus.toString(),referralId:referral.id,
      key:"referral:"+referral.id+":"+role,note:"Qualified customer referral reward"},type:QueryTypes.SELECT,transaction:tx});
    if(inserted.length){
     await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
      lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
      {replacements:{tenantId,accountId,points:bonus.toString()},transaction:tx});
     referralBonus+=bonus;
    }
   }
   await sequelize.query(`UPDATE commerce.loyalty_referrals SET status='rewarded',qualifying_order_id=:orderId,qualified_at=now()
    WHERE tenant_id=:tenantId AND id=:referralId AND status='pending'`,
    {replacements:{tenantId,orderId,referralId:referral.id},transaction:tx});
  }
 }
 return {awarded:award.toString(),referralBonus:referralBonus.toString()};
}
