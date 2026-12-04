import {QueryTypes, type Transaction} from "sequelize";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});

export type LoyaltyProgramInput={
 name:string;pointsPerUnit:number;spendUnitMinor:string;minimumRedemptionPoints:number;
 maximumRedemptionPoints:number;active:boolean;referralActive:boolean;referralBonusPoints:number; referralMaxInvitesPerCustomer:number;referralMaxRewardsPerCustomer:number;referralMinimumOrderMinor:string;
 redemptionValueMinorPerPoint:string;pointsExpireDays:number|null;
};

export async function getLoyaltyProgram(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,store_id AS "storeId",name,points_per_unit AS "pointsPerUnit",
   spend_unit_minor::text AS "spendUnitMinor",minimum_redemption_points AS "minimumRedemptionPoints",
   maximum_redemption_points AS "maximumRedemptionPoints",active,referral_active AS "referralActive",referral_bonus_points AS "referralBonusPoints",referral_max_invites_per_customer AS "referralMaxInvitesPerCustomer",referral_max_rewards_per_customer AS "referralMaxRewardsPerCustomer",referral_minimum_order_minor::text AS "referralMinimumOrderMinor",redemption_value_minor_per_point::text AS "redemptionValueMinorPerPoint",points_expire_days AS "pointsExpireDays",created_at AS "createdAt",updated_at AS "updatedAt"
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
   (tenant_id,store_id,name,points_per_unit,spend_unit_minor,minimum_redemption_points,maximum_redemption_points,active,referral_active,referral_bonus_points,referral_max_invites_per_customer,referral_max_rewards_per_customer,referral_minimum_order_minor,redemption_value_minor_per_point,points_expire_days)
   VALUES(:tenantId,:storeId,:name,:pointsPerUnit,:spendUnitMinor,:minimumRedemptionPoints,:maximumRedemptionPoints,:active,:referralActive,:referralBonusPoints,:referralMaxInvitesPerCustomer,:referralMaxRewardsPerCustomer,:referralMinimumOrderMinor,:redemptionValueMinorPerPoint,:pointsExpireDays)
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET name=EXCLUDED.name,points_per_unit=EXCLUDED.points_per_unit,
    spend_unit_minor=EXCLUDED.spend_unit_minor,minimum_redemption_points=EXCLUDED.minimum_redemption_points,
    maximum_redemption_points=EXCLUDED.maximum_redemption_points,active=EXCLUDED.active,referral_active=EXCLUDED.referral_active,referral_bonus_points=EXCLUDED.referral_bonus_points,referral_max_invites_per_customer=EXCLUDED.referral_max_invites_per_customer,referral_max_rewards_per_customer=EXCLUDED.referral_max_rewards_per_customer,referral_minimum_order_minor=EXCLUDED.referral_minimum_order_minor,redemption_value_minor_per_point=EXCLUDED.redemption_value_minor_per_point,points_expire_days=EXCLUDED.points_expire_days,updated_at=now()
   RETURNING id,store_id AS "storeId",name,points_per_unit AS "pointsPerUnit",spend_unit_minor::text AS "spendUnitMinor",
    minimum_redemption_points AS "minimumRedemptionPoints",maximum_redemption_points AS "maximumRedemptionPoints",active,referral_active AS "referralActive",referral_bonus_points AS "referralBonusPoints",referral_max_invites_per_customer AS "referralMaxInvitesPerCustomer",referral_max_rewards_per_customer AS "referralMaxRewardsPerCustomer",referral_minimum_order_minor::text AS "referralMinimumOrderMinor",redemption_value_minor_per_point::text AS "redemptionValueMinorPerPoint",points_expire_days AS "pointsExpireDays",updated_at AS "updatedAt"`,
   {replacements:{tenantId,storeId,...input},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}

export type LoyaltyCampaignInput={
 name:string;description?:string|null;status:"draft"|"active"|"paused"|"ended";
 audienceSegment:"all"|"new_customer"|"repeat_customer"|"dormant_customer"|"high_value_customer";
 startsAt:string;endsAt:string;minimumOrderMinor:string;minimumLifetimeSpendMinor:string;
 inactivityDays:number;pointsMultiplierBps:number;bonusPoints:string;priority:number;
 maxTotalAwards?:string|null;maxAwardsPerCustomer:number;
};
export async function listLoyaltyCampaigns(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active'`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  return sequelize.query<any>(`SELECT c.id,c.name,c.description,c.status,c.audience_segment AS "audienceSegment",
   c.starts_at AS "startsAt",c.ends_at AS "endsAt",c.minimum_order_minor::text AS "minimumOrderMinor",
   c.minimum_lifetime_spend_minor::text AS "minimumLifetimeSpendMinor",c.inactivity_days AS "inactivityDays",
   c.points_multiplier_bps AS "pointsMultiplierBps",c.bonus_points::text AS "bonusPoints",c.priority,
   c.max_total_awards::text AS "maxTotalAwards",c.max_awards_per_customer AS "maxAwardsPerCustomer",
   count(a.id)::int AS "awardsIssued",COALESCE(sum(a.points_awarded),0)::text AS "pointsIssued",
   COALESCE(sum(a.points_reversed),0)::text AS "pointsReversed",
   COALESCE(sum(a.points_awarded-a.points_reversed),0)::text AS "netPointsIssued"
   FROM commerce.loyalty_campaigns c LEFT JOIN commerce.loyalty_campaign_awards a
    ON a.tenant_id=c.tenant_id AND a.campaign_id=c.id
   WHERE c.tenant_id=:tenantId AND c.store_id=:storeId
   GROUP BY c.id ORDER BY c.priority,c.created_at DESC`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 });
}
export async function upsertLoyaltyCampaign(tenantId:string,storeId:string,actorUserId:string,campaignId:string|null,input:LoyaltyCampaignInput){
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const values={tenantId,storeId,name:input.name.trim(),description:input.description?.trim()||null,
   status:input.status,audienceSegment:input.audienceSegment,startsAt:input.startsAt,endsAt:input.endsAt,
   minimumOrderMinor:input.minimumOrderMinor,minimumLifetimeSpendMinor:input.minimumLifetimeSpendMinor,
   inactivityDays:input.inactivityDays,pointsMultiplierBps:input.pointsMultiplierBps,bonusPoints:input.bonusPoints,
   priority:input.priority,maxTotalAwards:input.maxTotalAwards??null,maxAwardsPerCustomer:input.maxAwardsPerCustomer,
   actorUserId};
  if(campaignId){
   const existing=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_campaigns
    WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:campaignId FOR UPDATE`,
    {replacements:{tenantId,storeId,campaignId},type:QueryTypes.SELECT,transaction:tx});
   if(!existing.length)throw fail("LOYALTY_CAMPAIGN_NOT_FOUND",404);
   const rows=await sequelize.query<any>(`UPDATE commerce.loyalty_campaigns SET
    name=:name,description=:description,status=:status,audience_segment=:audienceSegment,
    starts_at=:startsAt,ends_at=:endsAt,minimum_order_minor=:minimumOrderMinor,
    minimum_lifetime_spend_minor=:minimumLifetimeSpendMinor,inactivity_days=:inactivityDays,
    points_multiplier_bps=:pointsMultiplierBps,bonus_points=:bonusPoints,priority=:priority,
    max_total_awards=:maxTotalAwards,max_awards_per_customer=:maxAwardsPerCustomer,
    updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:campaignId
    RETURNING id,name,status,audience_segment AS "audienceSegment",starts_at AS "startsAt",ends_at AS "endsAt"`,
    {replacements:{...values,campaignId},type:QueryTypes.SELECT,transaction:tx});
   return rows[0];
  }
  const rows=await sequelize.query<any>(`INSERT INTO commerce.loyalty_campaigns
   (tenant_id,store_id,name,description,status,audience_segment,starts_at,ends_at,minimum_order_minor,
    minimum_lifetime_spend_minor,inactivity_days,points_multiplier_bps,bonus_points,priority,max_total_awards,
    max_awards_per_customer,created_by)
   VALUES(:tenantId,:storeId,:name,:description,:status,:audienceSegment,:startsAt,:endsAt,:minimumOrderMinor,
    :minimumLifetimeSpendMinor,:inactivityDays,:pointsMultiplierBps,:bonusPoints,:priority,:maxTotalAwards,
    :maxAwardsPerCustomer,:actorUserId)
   RETURNING id,name,status,audience_segment AS "audienceSegment",starts_at AS "startsAt",ends_at AS "endsAt"`,
   {replacements:values,type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function previewLoyaltyCampaignAudience(tenantId:string,storeId:string,input:Pick<LoyaltyCampaignInput,"audienceSegment"|"minimumLifetimeSpendMinor"|"inactivityDays">){
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active'`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`WITH activity AS(
   SELECT o.customer_id,o.updated_at AS event_at,COALESCE(SUM(ol.total_minor),0)::numeric AS spend
   FROM commerce.orders o LEFT JOIN commerce.order_lines ol
    ON ol.tenant_id=o.tenant_id AND ol.order_id=o.id
   WHERE o.tenant_id=:tenantId AND o.store_id=:storeId AND o.status='completed' AND o.payment_status='paid'
   GROUP BY o.id,o.customer_id,o.updated_at
   UNION ALL
   SELECT c.id,b.posted_at AS event_at,b.total_minor::numeric AS spend
   FROM billing.bills b JOIN commerce.customers c ON c.tenant_id=b.tenant_id
    AND (b.customer_reference=c.id::text OR b.customer_reference=c.user_id::text
     OR lower(b.customer_reference)=lower(c.email) OR b.customer_reference=c.phone)
   WHERE b.tenant_id=:tenantId AND b.store_id=:storeId AND b.status='posted' AND b.paid_minor>=b.total_minor
  ),customer_activity AS(
   SELECT c.id,COUNT(a.customer_id)::int AS order_count,COALESCE(SUM(a.spend),0)::text AS lifetime_spend,
    MAX(a.event_at) AS last_order_at
   FROM commerce.customers c LEFT JOIN activity a ON a.customer_id=c.id
   WHERE c.tenant_id=:tenantId AND c.status='active' GROUP BY c.id
  )
  SELECT COUNT(*)::int AS "eligibleCustomers" FROM customer_activity
  WHERE (:segment='all'
   OR (:segment='new_customer' AND order_count=0)
   OR (:segment='repeat_customer' AND order_count>=2)
   OR (:segment='dormant_customer' AND order_count>0 AND last_order_at<now()-(:inactivityDays||' days')::interval)
   OR (:segment='high_value_customer' AND lifetime_spend::numeric>=:minimumLifetimeSpendMinor::numeric))`,
   {replacements:{tenantId,storeId,segment:input.audienceSegment,inactivityDays:input.inactivityDays,
    minimumLifetimeSpendMinor:input.minimumLifetimeSpendMinor},type:QueryTypes.SELECT,transaction:tx});
  return {storeId,audienceSegment:input.audienceSegment,eligibleCustomers:Number(rows[0]?.eligibleCustomers??0),evaluatedAt:new Date().toISOString()};
 });
}

export async function getCustomerLoyaltyWallet(tenantId:string,userId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' ORDER BY created_at LIMIT 1`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)return {stores:[],totalAvailablePoints:"0",totalLifetimeEarned:"0",totalLifetimeRedeemed:"0",pointsAreStoreSpecific:true,ledger:[]};
  const customerId=customers[0].id;
  const stores=await sequelize.query<any>(`SELECT s.id AS "storeId",s.name AS "storeName",s.currency_code AS "currencyCode",
   p.id AS "programId",p.name AS "programName",p.active AS "programActive",
   p.redemption_value_minor_per_point::text AS "redemptionValueMinorPerPoint",
   p.minimum_redemption_points AS "minimumRedemptionPoints",p.maximum_redemption_points AS "maximumRedemptionPoints",
   a.id AS "accountId",COALESCE(a.points_balance,0)::text AS "ledgerBalancePoints",
   COALESCE(a.campaign_clawback_debt_points,0)::text AS "campaignClawbackDebtPoints",
   COALESCE(a.lifetime_earned,0)::text AS "lifetimeEarned",COALESCE(a.lifetime_redeemed,0)::text AS "lifetimeRedeemed",
   COALESCE(l.available_points,0)::text AS "availablePoints",COALESCE(l.expiring_points,0)::text AS "expiringPoints"
   FROM commerce.loyalty_programs p JOIN store.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
   LEFT JOIN commerce.loyalty_accounts a ON a.tenant_id=p.tenant_id AND a.store_id=p.store_id AND a.customer_id=:customerId
   LEFT JOIN LATERAL(SELECT SUM(remaining_points) FILTER(WHERE expires_at IS NULL OR expires_at>now()) AS available_points,
    SUM(remaining_points) FILTER(WHERE expires_at>now() AND expires_at<=now()+interval '30 days') AS expiring_points
    FROM commerce.loyalty_point_lots WHERE tenant_id=p.tenant_id AND store_id=p.store_id AND customer_id=:customerId AND remaining_points>0) l ON true
   WHERE p.tenant_id=:tenantId AND s.status='active' ORDER BY s.name,s.id`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const ledger=await sequelize.query<any>(`SELECT l.id,l.store_id AS "storeId",s.name AS "storeName",
   l.entry_type AS "entryType",l.points_delta::text AS "pointsDelta",l.reference_type AS "referenceType",
   l.reference_id AS "referenceId",l.note,l.created_at AS "createdAt"
   FROM commerce.loyalty_ledger l JOIN store.stores s ON s.id=l.store_id AND s.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.customer_id=:customerId ORDER BY l.created_at DESC,l.id DESC LIMIT 100`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const sum=(field:string)=>stores.reduce((total:any,row:any)=>total+BigInt(String(row[field]??"0")),0n).toString();
  return {stores,totalAvailablePoints:sum("availablePoints"),totalLifetimeEarned:sum("lifetimeEarned"),
   totalLifetimeRedeemed:sum("lifetimeRedeemed"),pointsAreStoreSpecific:true,
   redemptionNote:"Points remain in their issuing store wallet. Balances are consolidated for visibility only; redemption value and eligibility are governed by each store's programme.",ledger};
 });
}

export async function getCustomerLoyalty(tenantId:string,userId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)return {account:null,balancePoints:0,ledger:[]};
  const customerId=customers[0].id;
  const accounts=await sequelize.query<any>(`SELECT id,points_balance AS "balancePoints",campaign_clawback_debt_points AS "campaignClawbackDebtPoints",lifetime_earned AS "lifetimeEarned",
   lifetime_redeemed AS "lifetimeRedeemed",updated_at AS "updatedAt"
   FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const ledger=await sequelize.query<any>(`SELECT id,entry_type AS "entryType",points_delta AS "pointsDelta",
   reference_type AS "referenceType",reference_id AS "referenceId",note,created_at AS "createdAt"
   FROM commerce.loyalty_ledger WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId
   ORDER BY created_at DESC,id DESC LIMIT 50`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const available=await sequelize.query<any>(`SELECT COALESCE(SUM(remaining_points),0)::text AS points FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId AND remaining_points>0 AND (expires_at IS NULL OR expires_at>now())`,{replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  return {account:accounts[0]??null,balancePoints:String(available[0]?.points??"0"),
   lifetimeEarned:String(accounts[0]?.lifetimeEarned??"0"),lifetimeRedeemed:String(accounts[0]?.lifetimeRedeemed??"0"),ledger};
 });
}
async function createLoyaltyPointLotInTransaction(tx:Transaction,tenantId:string,storeId:string,accountId:string,customerId:string,ledgerId:string,points:string,expireDays:number|null){
 const expiresAt=expireDays===null?null:new Date(Date.now()+expireDays*86400000);
 const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_point_lots
  (tenant_id,store_id,account_id,customer_id,source_ledger_id,original_points,remaining_points,expires_at)
  VALUES(:tenantId,:storeId,:accountId,:customerId,:ledgerId,:points,:points,:expiresAt)
  ON CONFLICT(tenant_id,source_ledger_id) DO NOTHING RETURNING id`,
  {replacements:{tenantId,storeId,accountId,customerId,ledgerId,points,expiresAt},type:QueryTypes.SELECT,transaction:tx});
 if(!inserted.length)return;
 const rows=await sequelize.query<any>(`SELECT campaign_clawback_debt_points::text AS debt FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND id=:accountId FOR UPDATE`,
  {replacements:{tenantId,accountId},type:QueryTypes.SELECT,transaction:tx});
 const debt=BigInt(rows[0]?.debt??"0"),earned=BigInt(points),offset=debt<earned?debt:earned;
 if(offset<=0n)return;
 await sequelize.query(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-:offset
  WHERE tenant_id=:tenantId AND id=:lotId`,
  {replacements:{tenantId,lotId:inserted[0].id,offset:offset.toString()},transaction:tx});
 const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
  (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
  VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:delta,'loyalty_clawback',:ledgerId,:key,
   'Future loyalty earnings offset outstanding campaign award clawback')
  ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId,storeId,accountId,customerId,delta:(-offset).toString(),ledgerId,key:"campaign-clawback-offset:"+ledgerId},type:QueryTypes.SELECT,transaction:tx});
 if(!ledger.length)throw fail("LOYALTY_CLAWBACK_OFFSET_LEDGER_CONFLICT");
 const updated=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance-:offset,
  campaign_clawback_debt_points=campaign_clawback_debt_points-:offset,updated_at=now()
  WHERE tenant_id=:tenantId AND id=:accountId AND campaign_clawback_debt_points>=:offset
   AND points_balance>=:offset RETURNING id`,
  {replacements:{tenantId,accountId,offset:offset.toString()},type:QueryTypes.SELECT,transaction:tx});
 if(!updated.length)throw fail("LOYALTY_CLAWBACK_DEBT_OFFSET_CONFLICT");
}
async function consumeLoyaltyPointLotsInTransaction(tx:Transaction,tenantId:string,accountId:string,points:string,redemptionId?:string){
 let remaining=BigInt(points);
 const lots=await sequelize.query<any>(`SELECT id,remaining_points::text AS remaining_points
  FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND account_id=:accountId
   AND remaining_points>0 AND (expires_at IS NULL OR expires_at>now())
  ORDER BY expires_at ASC NULLS LAST,created_at,id FOR UPDATE`,
  {replacements:{tenantId,accountId},type:QueryTypes.SELECT,transaction:tx});
 const available=lots.reduce((sum:any,lot:any)=>sum+BigInt(lot.remaining_points),0n);
 if(available<remaining)throw fail("LOYALTY_INSUFFICIENT_UNEXPIRED_POINTS",409);
 const allocations:Array<{pointLotId:string;points:string}>=[];
 for(const lot of lots){
  if(remaining<=0n)break;
  const take=BigInt(lot.remaining_points)<remaining?BigInt(lot.remaining_points):remaining;
  await sequelize.query(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-:take
   WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:lot.id,take:take.toString()},transaction:tx});
  if(redemptionId)await sequelize.query(`INSERT INTO commerce.loyalty_redemption_allocations
   (tenant_id,redemption_id,point_lot_id,points_allocated)
   VALUES(:tenantId,:redemptionId,:lotId,:points)
   ON CONFLICT(tenant_id,redemption_id,point_lot_id) DO NOTHING`,
   {replacements:{tenantId,redemptionId,lotId:lot.id,points:take.toString()},transaction:tx});
  allocations.push({pointLotId:lot.id,points:take.toString()});
  remaining-=take;
 }
 if(remaining>0n)throw fail("LOYALTY_POINT_ALLOCATION_INCOMPLETE",409);
 return allocations;
}

export async function adjustCustomerLoyalty(tenantId:string,storeId:string,customerId:string,actorUserId:string,input:{pointsDelta:number;note:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const customer=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND id=:customerId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!customer.length)throw fail("CUSTOMER_NOT_FOUND",404);
  const program=await sequelize.query<any>(`SELECT active,points_expire_days FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId FOR UPDATE`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!program.length||!program[0].active)throw fail("LOYALTY_PROGRAM_NOT_ACTIVE",409);
  await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id)
   VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
   {replacements:{tenantId,storeId,customerId},transaction:tx});
  const accounts=await sequelize.query<any>(`SELECT id,points_balance FROM commerce.loyalty_accounts
   WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  const current=BigInt(String(accounts[0].points_balance)),delta=BigInt(input.pointsDelta);const next=current+delta;
  if(next<0n||next>9223372036854775807n)throw fail("LOYALTY_BALANCE_OUT_OF_RANGE",409);
  if(delta<0n)await consumeLoyaltyPointLotsInTransaction(tx,tenantId,accounts[0].id,(-delta).toString());
  const idempotencyKey="operator-adjustment:"+randomUUID();
  const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
   (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note,actor_user_id)
   VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:delta,'operator',:accountId,:key,:note,:actor)
   RETURNING id,points_delta AS "pointsDelta",created_at AS "createdAt"`,
   {replacements:{tenantId,storeId,accountId:accounts[0].id,customerId,delta:input.pointsDelta,key:idempotencyKey,note:input.note.trim(),actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=:balance,
   lifetime_earned=lifetime_earned+CASE WHEN :delta>0 THEN :delta ELSE 0 END,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:accountId`,
   {replacements:{tenantId,accountId:accounts[0].id,balance:next.toString(),delta:input.pointsDelta},transaction:tx});
  if(delta>0n)await createLoyaltyPointLotInTransaction(tx,tenantId,storeId,accounts[0].id,customerId,ledger[0].id,delta.toString(),program[0].points_expire_days);
  return {ledger:ledger[0],balancePoints:next.toString()};
 });
}


async function ensureLoyaltyAccountInTransaction(tx:Transaction,tenantId:string,storeId:string,customerId:string){
 await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id)
  VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
  {replacements:{tenantId,storeId,customerId},transaction:tx});
 const rows=await sequelize.query<any>(`SELECT id,campaign_clawback_debt_points FROM commerce.loyalty_accounts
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
  const customers=await sequelize.query<any>(`SELECT id,email,phone,user_id AS "userId" FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const referredCustomerId=customers[0].id;
  const priorOrders=await sequelize.query<any>(`SELECT 1 FROM commerce.orders WHERE tenant_id=:tenantId AND store_id=:storeId
   AND customer_id=:customerId AND status<>'cancelled' LIMIT 1`,
   {replacements:{tenantId,storeId,customerId:referredCustomerId},type:QueryTypes.SELECT,transaction:tx});
  if(priorOrders.length)throw fail("REFERRAL_REQUIRES_NEW_STORE_CUSTOMER",409);
  const rows=await sequelize.query<any>(`SELECT c.id,c.referrer_customer_id AS "referrerCustomerId",c.code,r.email AS "referrerEmail",r.phone AS "referrerPhone",r.user_id AS "referrerUserId",p.referral_max_invites_per_customer AS "maxInvites"
   FROM commerce.loyalty_referral_codes c JOIN commerce.loyalty_programs p ON p.tenant_id=c.tenant_id AND p.store_id=c.store_id
   JOIN commerce.customers r ON r.tenant_id=c.tenant_id AND r.id=c.referrer_customer_id
   WHERE c.tenant_id=:tenantId AND c.store_id=:storeId AND upper(c.code)=upper(:code)
    AND c.active AND p.active AND p.referral_active FOR UPDATE OF c`,
   {replacements:{tenantId,storeId,code:code.trim()},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("REFERRAL_CODE_INVALID_OR_INACTIVE",404);
  if(rows[0].referrerCustomerId===referredCustomerId||rows[0].referrerUserId===customers[0].userId)throw fail("SELF_REFERRAL_NOT_ALLOWED",400);
  const normalize=(value:any)=>String(value??"").trim().toLowerCase();
  const sameEmail=normalize(rows[0].referrerEmail)!==""&&normalize(rows[0].referrerEmail)===normalize(customers[0].email);
  const referrerPhone=normalize(rows[0].referrerPhone).replace(/[^0-9]/g,"");
  const referredPhone=normalize(customers[0].phone).replace(/[^0-9]/g,"");
  const samePhone=referrerPhone!==""&&referrerPhone===referredPhone;
  if(sameEmail||samePhone)throw fail("REFERRAL_SHARED_CONTACT_IDENTITY_NOT_ALLOWED",409);
  const inviteCount=await sequelize.query<any>("SELECT count(*)::int AS count FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND store_id=:storeId AND referrer_customer_id=:referrerId",{replacements:{tenantId,storeId,referrerId:rows[0].referrerCustomerId},type:QueryTypes.SELECT,transaction:tx});
  if(Number(inviteCount[0]?.count??0)>=Number(rows[0].maxInvites))throw fail("REFERRAL_INVITE_CAP_REACHED",409);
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
export async function getLoyaltyRedemptionQuote(tenantId:string,storeId:string,customerId:string,points:string){
 if(!/^[1-9][0-9]{0,11}$/.test(points))throw fail("INVALID_LOYALTY_REDEMPTION_POINTS",400);
 return withTenantTransaction(tenantId,async tx=>{
  const programs=await sequelize.query<any>(`SELECT minimum_redemption_points,maximum_redemption_points,
   redemption_value_minor_per_point::text AS value_per_point
   FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR SHARE`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!programs.length)throw fail("LOYALTY_PROGRAM_NOT_ACTIVE",409);
  const accounts=await sequelize.query<any>(`SELECT id,campaign_clawback_debt_points FROM commerce.loyalty_accounts
   WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!accounts.length)throw fail("LOYALTY_ACCOUNT_NOT_FOUND",409);
  if(BigInt(accounts[0].campaign_clawback_debt_points??"0")>0n)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_DEBT_OUTSTANDING",409);
  const available=await sequelize.query<any>(`SELECT COALESCE(SUM(remaining_points),0)::text AS points
   FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND account_id=:accountId
    AND remaining_points>0 AND (expires_at IS NULL OR expires_at>now())`,
   {replacements:{tenantId,accountId:accounts[0].id},type:QueryTypes.SELECT,transaction:tx});
  const count=BigInt(points),balance=BigInt(available[0].points),program=programs[0];
  if(count<BigInt(program.minimum_redemption_points)||count>BigInt(program.maximum_redemption_points))throw fail("LOYALTY_REDEMPTION_LIMIT_INVALID",400);
  if(count>balance)throw fail("LOYALTY_INSUFFICIENT_UNEXPIRED_POINTS",409);
  return {points,availablePoints:balance.toString(),discountMinor:(count*BigInt(program.value_per_point)).toString(),
   redemptionValueMinorPerPoint:String(program.value_per_point)};
 });
}

export async function getPosCustomerLoyalty(tenantId:string,storeId:string,customerId:string,points?:string){
 if(points!==undefined&&!/^[1-9][0-9]{0,11}$/.test(points))throw fail("INVALID_LOYALTY_REDEMPTION_POINTS",400);
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>("SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND id=:customerId AND status='active'",{replacements:{tenantId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_NOT_FOUND",404);
  const programs=await sequelize.query<any>("SELECT minimum_redemption_points AS \"minimumRedemptionPoints\",maximum_redemption_points AS \"maximumRedemptionPoints\",redemption_value_minor_per_point::text AS \"valuePerPoint\" FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId AND active",{replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!programs.length)return {active:false,customerId,availablePoints:"0",ledger:[]};
  const accounts=await sequelize.query<any>("SELECT id,campaign_clawback_debt_points::text AS \"campaignClawbackDebtPoints\",lifetime_earned::text AS \"lifetimeEarned\",lifetime_redeemed::text AS \"lifetimeRedeemed\" FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId",{replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!accounts.length)return {active:true,customerId,availablePoints:"0",campaignClawbackDebtPoints:"0",ledger:[],...programs[0]};
  if(BigInt(accounts[0].campaignClawbackDebtPoints??"0")>0n&&points!==undefined)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_DEBT_OUTSTANDING",409);
  const accountId=accounts[0].id;
  const [available,ledger]=await Promise.all([
   sequelize.query<any>("SELECT COALESCE(SUM(remaining_points),0)::text AS points FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND store_id=:storeId AND account_id=:accountId AND remaining_points>0 AND (expires_at IS NULL OR expires_at>now())",{replacements:{tenantId,storeId,accountId},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>("SELECT entry_type AS \"entryType\",points_delta::text AS \"pointsDelta\",note,created_at AS \"createdAt\" FROM commerce.loyalty_ledger WHERE tenant_id=:tenantId AND store_id=:storeId AND account_id=:accountId ORDER BY created_at DESC,id DESC LIMIT 10",{replacements:{tenantId,storeId,accountId},type:QueryTypes.SELECT,transaction:tx})
  ]);
  const balance=BigInt(available[0]?.points??"0");
  const result:any={active:true,customerId,availablePoints:balance.toString(),campaignClawbackDebtPoints:accounts[0].campaignClawbackDebtPoints??"0",lifetimeEarned:accounts[0].lifetimeEarned,lifetimeRedeemed:accounts[0].lifetimeRedeemed,ledger,...programs[0]};
  if(points!==undefined){const count=BigInt(points),program=programs[0];if(count<BigInt(program.minimumRedemptionPoints)||count>BigInt(program.maximumRedemptionPoints))throw fail("LOYALTY_REDEMPTION_LIMIT_INVALID",400);if(count>balance)throw fail("LOYALTY_INSUFFICIENT_UNEXPIRED_POINTS",409);result.quote={points,discountMinor:(count*BigInt(program.valuePerPoint)).toString(),valuePerPoint:program.valuePerPoint};}
  return result;
 });
}
export async function getCustomerLoyaltyRedemptionQuote(tenantId:string,userId:string,storeId:string,points:string){
 if(!/^[1-9][0-9]{0,11}$/.test(points))throw fail("INVALID_LOYALTY_REDEMPTION_POINTS",400);
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const customerId=customers[0].id;
  const programs=await sequelize.query<any>(`SELECT minimum_redemption_points,maximum_redemption_points,
   redemption_value_minor_per_point::text AS value_per_point FROM commerce.loyalty_programs
   WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR SHARE`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!programs.length)throw fail("LOYALTY_PROGRAM_NOT_ACTIVE",409);
  const accounts=await sequelize.query<any>(`SELECT id,campaign_clawback_debt_points FROM commerce.loyalty_accounts
   WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  if(!accounts.length)throw fail("LOYALTY_ACCOUNT_NOT_FOUND",409);
  if(BigInt(accounts[0].campaign_clawback_debt_points??"0")>0n)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_DEBT_OUTSTANDING",409);
  const available=await sequelize.query<any>(`SELECT COALESCE(SUM(remaining_points),0)::text AS points
   FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND account_id=:accountId
    AND remaining_points>0 AND (expires_at IS NULL OR expires_at>now())`,
   {replacements:{tenantId,accountId:accounts[0].id},type:QueryTypes.SELECT,transaction:tx});
  const count=BigInt(points),balance=BigInt(available[0].points),program=programs[0];
  if(count<BigInt(program.minimum_redemption_points)||count>BigInt(program.maximum_redemption_points))throw fail("LOYALTY_REDEMPTION_LIMIT_INVALID",400);
  if(count>balance)throw fail("LOYALTY_INSUFFICIENT_UNEXPIRED_POINTS",409);
  return {points,availablePoints:balance.toString(),discountMinor:(count*BigInt(program.value_per_point)).toString(),
   redemptionValueMinorPerPoint:String(program.value_per_point)};
 });
}

export async function consumeLoyaltyPointsForOrderInTransaction(tx:Transaction,tenantId:string,storeId:string,customerId:string,orderId:string,points:string,discountMinor:string){
 const programs=await sequelize.query<any>(`SELECT minimum_redemption_points,maximum_redemption_points,
  redemption_value_minor_per_point::text AS value_per_point
  FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR UPDATE`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length)throw fail("LOYALTY_PROGRAM_NOT_ACTIVE",409);
 const count=BigInt(points),value=BigInt(programs[0].value_per_point);
 if(count<BigInt(programs[0].minimum_redemption_points)||count>BigInt(programs[0].maximum_redemption_points)||count*value!==BigInt(discountMinor))
  throw fail("LOYALTY_REDEMPTION_RULE_CHANGED",409);
 const accountRows=await sequelize.query<any>(`SELECT id,campaign_clawback_debt_points FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
 if(!accountRows.length)throw fail("LOYALTY_ACCOUNT_NOT_FOUND",409);
 if(BigInt(accountRows[0].campaign_clawback_debt_points??"0")>0n)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_DEBT_OUTSTANDING",409);
 const redemption=await sequelize.query<any>(`INSERT INTO commerce.loyalty_redemptions
  (tenant_id,store_id,account_id,customer_id,order_id,points_redeemed,discount_minor,idempotency_key)
  VALUES(:tenantId,:storeId,:accountId,:customerId,:orderId,:points,:discount,:key)
  RETURNING id`,
  {replacements:{tenantId,storeId,accountId:accountRows[0].id,customerId,orderId,points,discount:discountMinor,key:"order-redemption:"+orderId},type:QueryTypes.SELECT,transaction:tx});
 const redemptionId=redemption[0].id;
 await consumeLoyaltyPointLotsInTransaction(tx,tenantId,accountRows[0].id,points,redemptionId);
 const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
  (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
  VALUES(:tenantId,:storeId,:accountId,:customerId,'redeem',-:points,'commerce_order',:orderId,:key,'Checkout loyalty points redemption')
  RETURNING id`,
  {replacements:{tenantId,storeId,accountId:accountRows[0].id,customerId,points,orderId,key:"order-redemption-ledger:"+orderId},type:QueryTypes.SELECT,transaction:tx});
 const debited=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance-:points,
  lifetime_redeemed=lifetime_redeemed+:points,updated_at=now()
  WHERE tenant_id=:tenantId AND id=:accountId AND points_balance>=:points RETURNING id`,
  {replacements:{tenantId,accountId:accountRows[0].id,points},type:QueryTypes.SELECT,transaction:tx});
 if(!debited.length)throw fail("LOYALTY_ACCOUNT_BALANCE_CHANGED",409);
 return {redemptionId,ledgerId:ledger[0].id,points,discountMinor};
}


/**
 * POS counterpart to commerce-order redemption. The bill and point debit are
 * committed in the same tenant transaction; a bill can have exactly one
 * loyalty redemption, and retries are protected by the bill idempotency key.
 */
export async function consumeLoyaltyPointsForBillInTransaction(tx:Transaction,tenantId:string,storeId:string,customerId:string,billId:string,points:string,discountMinor:string){
 const programs=await sequelize.query<any>(`SELECT minimum_redemption_points,maximum_redemption_points,
  redemption_value_minor_per_point::text AS value_per_point
  FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR UPDATE`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length)throw fail("LOYALTY_PROGRAM_NOT_ACTIVE",409);
 const count=BigInt(points),value=BigInt(programs[0].value_per_point);
 if(count<BigInt(programs[0].minimum_redemption_points)||count>BigInt(programs[0].maximum_redemption_points)||count*value!==BigInt(discountMinor))
  throw fail("LOYALTY_REDEMPTION_RULE_CHANGED",409);
 const accountRows=await sequelize.query<any>(`SELECT id,campaign_clawback_debt_points FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
 if(!accountRows.length)throw fail("LOYALTY_ACCOUNT_NOT_FOUND",409);
 if(BigInt(accountRows[0].campaign_clawback_debt_points??"0")>0n)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_DEBT_OUTSTANDING",409);
 const redemption=await sequelize.query<any>(`INSERT INTO commerce.loyalty_redemptions
  (tenant_id,store_id,account_id,customer_id,order_id,bill_id,points_redeemed,discount_minor,idempotency_key)
  VALUES(:tenantId,:storeId,:accountId,:customerId,NULL,:billId,:points,:discount,:key)
  RETURNING id`,
  {replacements:{tenantId,storeId,accountId:accountRows[0].id,customerId,billId,points,discount:discountMinor,key:"bill-redemption:"+billId},type:QueryTypes.SELECT,transaction:tx});
 const redemptionId=redemption[0].id;
 await consumeLoyaltyPointLotsInTransaction(tx,tenantId,accountRows[0].id,points,redemptionId);
 const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
  (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
  VALUES(:tenantId,:storeId,:accountId,:customerId,'redeem',-:points,'pos_bill',:billId,:key,'POS checkout loyalty points redemption')
  RETURNING id`,
  {replacements:{tenantId,storeId,accountId:accountRows[0].id,customerId,points,billId,key:"bill-redemption-ledger:"+billId},type:QueryTypes.SELECT,transaction:tx});
 const debited=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance-:points,
  lifetime_redeemed=lifetime_redeemed+:points,updated_at=now()
  WHERE tenant_id=:tenantId AND id=:accountId AND points_balance>=:points RETURNING id`,
  {replacements:{tenantId,accountId:accountRows[0].id,points},type:QueryTypes.SELECT,transaction:tx});
 if(!debited.length)throw fail("LOYALTY_ACCOUNT_BALANCE_CHANGED",409);
 return {redemptionId,ledgerId:ledger[0].id,points,discountMinor};
}

export async function reverseLoyaltyRedemptionInTransaction(tx:Transaction,tenantId:string,orderId:string,reason:string){
 const rows=await sequelize.query<any>(`SELECT id,store_id,account_id,customer_id,points_redeemed::text AS points_redeemed,status
  FROM commerce.loyalty_redemptions WHERE tenant_id=:tenantId AND order_id=:orderId FOR UPDATE`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length||rows[0].status==="reversed"||rows[0].status==="partially_reversed")return {reversed:false};
 const redemption=rows[0],points=String(redemption.points_redeemed);
 const accounts=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND id=:accountId FOR UPDATE`,
  {replacements:{tenantId,accountId:redemption.account_id},type:QueryTypes.SELECT,transaction:tx});
 const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
  (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
  VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:points,'commerce_order',:orderId,:key,:note)
  ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId,storeId:redemption.store_id,accountId:redemption.account_id,customerId:redemption.customer_id,
   points,orderId,key:"redemption-reversal:"+redemption.id,note:reason.trim().slice(0,500)},type:QueryTypes.SELECT,transaction:tx});
 if(!ledger.length)return {reversed:false};
 const allocations=await sequelize.query<any>(`SELECT a.points_allocated::text AS points,l.id AS lot_id,l.expires_at
  FROM commerce.loyalty_redemption_allocations a JOIN commerce.loyalty_point_lots l
   ON l.id=a.point_lot_id AND l.tenant_id=a.tenant_id
  WHERE a.tenant_id=:tenantId AND a.redemption_id=:redemptionId ORDER BY l.id FOR UPDATE OF l`,
  {replacements:{tenantId,redemptionId:redemption.id},type:QueryTypes.SELECT,transaction:tx});
 let expiredRestore=0n;
 for(const allocation of allocations){
  const amount=BigInt(allocation.points);
  if(!allocation.expires_at||new Date(allocation.expires_at).getTime()>Date.now()){
   await sequelize.query(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points+:points
    WHERE tenant_id=:tenantId AND id=:lotId AND remaining_points+:points<=original_points`,
    {replacements:{tenantId,lotId:allocation.lot_id,points:amount.toString()},transaction:tx});
  }else expiredRestore+=amount;
 }
 if(expiredRestore>0n)await createLoyaltyPointLotInTransaction(tx,tenantId,redemption.store_id,redemption.account_id,
  redemption.customer_id,ledger[0].id,expiredRestore.toString(),30);
 await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
  lifetime_redeemed=GREATEST(0,lifetime_redeemed-:points),updated_at=now()
  WHERE tenant_id=:tenantId AND id=:accountId`,
  {replacements:{tenantId,accountId:redemption.account_id,points},transaction:tx});
 await sequelize.query(`UPDATE commerce.loyalty_redemptions SET status='reversed',points_reversed=points_redeemed,discount_minor_reversed=discount_minor,reversed_at=now(),reversal_reason=:reason WHERE tenant_id=:tenantId AND id=:id AND status IN ('applied','partially_reversed')`,
  {replacements:{tenantId,id:redemption.id,reason:reason.trim().slice(0,240)},transaction:tx});
 return {reversed:true,points};
}

export async function reverseLoyaltyRedemptionForConfirmedRefundInTransaction(tx:Transaction,tenantId:string,orderId:string,refundId:string,orderTotalMinor:string,reason:string){
 const rows=await sequelize.query<any>(`SELECT id,store_id,account_id,customer_id,points_redeemed::text AS points_redeemed,points_reversed::text AS points_reversed,discount_minor::text AS discount_minor,discount_minor_reversed::text AS discount_minor_reversed FROM commerce.loyalty_redemptions WHERE tenant_id=:tenantId AND order_id=:orderId FOR UPDATE`,{replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)return {reversed:false,points:"0"};
 const redemption=rows[0];
 if(redemption.status==="reversed")return {reversed:false,points:"0"};
 const duplicate=await sequelize.query<any>(`SELECT points_reversed::text AS points FROM commerce.loyalty_redemption_refund_reversals WHERE tenant_id=:tenantId AND refund_id=:refundId`,{replacements:{tenantId,refundId},type:QueryTypes.SELECT,transaction:tx});
 if(duplicate.length)return {reversed:false,replayed:true,points:duplicate[0].points};
 const sums=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text AS amount FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND status='confirmed'`,{replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 const orderTotal=BigInt(orderTotalMinor),confirmed=BigInt(sums[0]?.amount??"0");
 if(orderTotal<=0n||confirmed<=0n||confirmed>orderTotal)throw fail("CONFIRMED_REFUNDS_EXCEED_ORDER_TOTAL");
 const total=BigInt(redemption.points_redeemed),previous=BigInt(redemption.points_reversed??"0"),target=confirmed===orderTotal?total:(total*confirmed)/orderTotal,delta=target-previous;
 if(delta<0n||target>total)throw fail("LOYALTY_REFUND_REVERSAL_OUT_OF_RANGE");
 const refunds=await sequelize.query<any>(`SELECT amount_minor::text AS amount FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND id=:refundId AND status='confirmed'`,{replacements:{tenantId,orderId,refundId},type:QueryTypes.SELECT,transaction:tx});
 if(!refunds.length)throw fail("LOYALTY_REVERSAL_REQUIRES_CONFIRMED_REFUND");
 const discountTotal=BigInt(redemption.discount_minor),discountTarget=confirmed===orderTotal?discountTotal:(discountTotal*confirmed)/orderTotal,discountDelta=discountTarget-BigInt(redemption.discount_minor_reversed??"0");
 const event=await sequelize.query<any>(`INSERT INTO commerce.loyalty_redemption_refund_reversals(tenant_id,redemption_id,refund_id,refund_amount_minor,cumulative_refund_minor,points_reversed,discount_minor_reversed) VALUES(:tenantId,:redemptionId,:refundId,:amount,:cumulative,:points,:discount) ON CONFLICT(tenant_id,refund_id) DO NOTHING RETURNING id`,{replacements:{tenantId,redemptionId:redemption.id,refundId,amount:refunds[0].amount,cumulative:confirmed.toString(),points:delta.toString(),discount:discountDelta.toString()},type:QueryTypes.SELECT,transaction:tx});
 if(!event.length)return {reversed:false,replayed:true,points:"0"};
 if(delta>0n){
  const account=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:redemption.account_id},type:QueryTypes.SELECT,transaction:tx});
  if(!account.length)throw fail("LOYALTY_ACCOUNT_NOT_FOUND");
  const allocations=await sequelize.query<any>(`SELECT a.points_allocated::text AS points,l.id AS lot_id,l.expires_at FROM commerce.loyalty_redemption_allocations a JOIN commerce.loyalty_point_lots l ON l.id=a.point_lot_id AND l.tenant_id=a.tenant_id WHERE a.tenant_id=:tenantId AND a.redemption_id=:redemptionId ORDER BY l.expires_at ASC NULLS LAST,l.created_at,l.id FOR UPDATE OF l`,{replacements:{tenantId,redemptionId:redemption.id},type:QueryTypes.SELECT,transaction:tx});
  let offset=0n,remaining=delta,expired=0n;
  for(const a of allocations){const count=BigInt(a.points),end=offset+count,startAt=offset>previous?offset:previous,endAt=end<target?end:target,restore=endAt>startAt?endAt-startAt:0n;
   if(restore>0n){if(!a.expires_at||new Date(a.expires_at).getTime()>Date.now()){
    const changed=await sequelize.query<any>(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points+:points WHERE tenant_id=:tenantId AND id=:id AND remaining_points+:points<=original_points RETURNING id`,{replacements:{tenantId,id:a.lot_id,points:restore.toString()},type:QueryTypes.SELECT,transaction:tx});
    if(!changed.length)throw fail("LOYALTY_POINT_LOT_RESTORE_CONFLICT");
   }else expired+=restore;remaining-=restore;}offset=end;}
  if(remaining!==0n)throw fail("LOYALTY_REDEMPTION_ALLOCATION_UNDERFLOW");
  const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger(tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note) VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:points,'commerce_order',:orderId,:key,:note) ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,{replacements:{tenantId,storeId:redemption.store_id,accountId:redemption.account_id,customerId:redemption.customer_id,points:delta.toString(),orderId,key:"redemption-refund-reversal:"+refundId,note:reason.trim().slice(0,500)},type:QueryTypes.SELECT,transaction:tx});
  if(!ledger.length)throw fail("LOYALTY_REFUND_REVERSAL_LEDGER_CONFLICT");
  if(expired>0n)await createLoyaltyPointLotInTransaction(tx,tenantId,redemption.store_id,redemption.account_id,redemption.customer_id,ledger[0].id,expired.toString(),30);
  await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,lifetime_redeemed=GREATEST(0,lifetime_redeemed-:points),updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:redemption.account_id,points:delta.toString()},transaction:tx});
 }
 const status=target===total?"reversed":"partially_reversed";
 await sequelize.query(`UPDATE commerce.loyalty_redemptions SET points_reversed=:target,status=:status,reversed_at=CASE WHEN :status='reversed' THEN now() ELSE reversed_at END,reversal_reason=:reason,discount_minor_reversed=:discount WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:redemption.id,target:target.toString(),status,reason:reason.trim().slice(0,240),discount:discountTarget.toString()},transaction:tx});
 return {reversed:delta>0n,points:delta.toString(),cumulativePoints:target.toString(),status};
}


export async function reverseLoyaltyRedemptionForConfirmedBillRefundInTransaction(tx:Transaction,tenantId:string,billId:string,refundIntentId:string,billTotalMinor:string,reason:string){
 const rows=await sequelize.query<any>(`SELECT id,store_id,account_id,customer_id,points_redeemed::text AS points_redeemed,
  points_reversed::text AS points_reversed,discount_minor::text AS discount_minor,
  discount_minor_reversed::text AS discount_minor_reversed,status
  FROM commerce.loyalty_redemptions WHERE tenant_id=:tenantId AND bill_id=:billId FOR UPDATE`,
  {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)return {reversed:false,points:"0"};
 const redemption=rows[0];
 if(redemption.status==="reversed")return {reversed:false,points:"0"};
 const duplicate=await sequelize.query<any>(`SELECT points_reversed::text AS points
  FROM commerce.loyalty_bill_redemption_refund_reversals
  WHERE tenant_id=:tenantId AND refund_intent_id=:refundIntentId`,
  {replacements:{tenantId,refundIntentId},type:QueryTypes.SELECT,transaction:tx});
 if(duplicate.length)return {reversed:false,replayed:true,points:duplicate[0].points};
 const sums=await sequelize.query<any>(`SELECT COALESCE(SUM(r.amount_minor),0)::text AS amount
  FROM billing.refund_intents r JOIN billing.bill_adjustments a
   ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
  WHERE r.tenant_id=:tenantId AND a.original_bill_id=:billId AND r.status='confirmed'`,
  {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction:tx});
 const total=BigInt(billTotalMinor),confirmed=BigInt(sums[0]?.amount??"0");
 if(total<=0n||confirmed<=0n||confirmed>total)throw fail("CONFIRMED_POS_REFUNDS_EXCEED_BILL_TOTAL");
 const refund=await sequelize.query<any>(`SELECT r.amount_minor::text AS amount
  FROM billing.refund_intents r JOIN billing.bill_adjustments a
   ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
  WHERE r.tenant_id=:tenantId AND r.id=:refundIntentId AND a.original_bill_id=:billId AND r.status='confirmed'`,
  {replacements:{tenantId,refundIntentId,billId},type:QueryTypes.SELECT,transaction:tx});
 if(!refund.length)throw fail("POS_LOYALTY_REVERSAL_REQUIRES_CONFIRMED_REFUND");
 const totalPoints=BigInt(redemption.points_redeemed),previous=BigInt(redemption.points_reversed??"0");
 const target=confirmed===total?totalPoints:(totalPoints*confirmed)/total,delta=target-previous;
 const discountTotal=BigInt(redemption.discount_minor),discountTarget=confirmed===total?discountTotal:(discountTotal*confirmed)/total;
 const discountDelta=discountTarget-BigInt(redemption.discount_minor_reversed??"0");
 if(delta<0n||target>totalPoints||discountDelta<0n||discountTarget>discountTotal)throw fail("POS_LOYALTY_REFUND_REVERSAL_OUT_OF_RANGE");
 const event=await sequelize.query<any>(`INSERT INTO commerce.loyalty_bill_redemption_refund_reversals
  (tenant_id,redemption_id,refund_intent_id,refund_amount_minor,cumulative_refund_minor,points_reversed,discount_minor_reversed)
  VALUES(:tenantId,:redemptionId,:refundIntentId,:amount,:cumulative,:points,:discount)
  ON CONFLICT(tenant_id,refund_intent_id) DO NOTHING RETURNING id`,
  {replacements:{tenantId,redemptionId:redemption.id,refundIntentId,amount:refund[0].amount,
   cumulative:confirmed.toString(),points:delta.toString(),discount:discountDelta.toString()},type:QueryTypes.SELECT,transaction:tx});
 if(!event.length)return {reversed:false,replayed:true,points:"0"};
 if(delta>0n){
  const account=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,
   {replacements:{tenantId,id:redemption.account_id},type:QueryTypes.SELECT,transaction:tx});
  if(!account.length)throw fail("LOYALTY_ACCOUNT_NOT_FOUND");
  const allocations=await sequelize.query<any>(`SELECT a.points_allocated::text AS points,l.id AS lot_id,l.expires_at
   FROM commerce.loyalty_redemption_allocations a JOIN commerce.loyalty_point_lots l
    ON l.id=a.point_lot_id AND l.tenant_id=a.tenant_id
   WHERE a.tenant_id=:tenantId AND a.redemption_id=:redemptionId
   ORDER BY l.expires_at ASC NULLS LAST,l.created_at,l.id FOR UPDATE OF l`,
   {replacements:{tenantId,redemptionId:redemption.id},type:QueryTypes.SELECT,transaction:tx});
  let offset=0n,remaining=delta,expired=0n;
  for(const allocation of allocations){
   const count=BigInt(allocation.points),end=offset+count,startAt=offset>previous?offset:previous;
   const endAt=end<target?end:target,restore=endAt>startAt?endAt-startAt:0n;
   if(restore>0n){
    if(!allocation.expires_at||new Date(allocation.expires_at).getTime()>Date.now()){
     const changed=await sequelize.query<any>(`UPDATE commerce.loyalty_point_lots
      SET remaining_points=remaining_points+:points
      WHERE tenant_id=:tenantId AND id=:id AND remaining_points+:points<=original_points RETURNING id`,
      {replacements:{tenantId,id:allocation.lot_id,points:restore.toString()},type:QueryTypes.SELECT,transaction:tx});
     if(!changed.length)throw fail("LOYALTY_POINT_LOT_RESTORE_CONFLICT");
    }else expired+=restore;
    remaining-=restore;
   }
   offset=end;
  }
  if(remaining!==0n)throw fail("LOYALTY_REDEMPTION_ALLOCATION_UNDERFLOW");
  const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
   (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
   VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:points,'pos_bill',:billId,:key,:note)
   ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
   {replacements:{tenantId,storeId:redemption.store_id,accountId:redemption.account_id,customerId:redemption.customer_id,
    points:delta.toString(),billId,key:"bill-redemption-refund-reversal:"+refundIntentId,note:reason.trim().slice(0,500)},
    type:QueryTypes.SELECT,transaction:tx});
  if(!ledger.length)throw fail("POS_LOYALTY_REFUND_REVERSAL_LEDGER_CONFLICT");
  if(expired>0n)await createLoyaltyPointLotInTransaction(tx,tenantId,redemption.store_id,redemption.account_id,
   redemption.customer_id,ledger[0].id,expired.toString(),30);
  await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
   lifetime_redeemed=GREATEST(0,lifetime_redeemed-:points),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:redemption.account_id,points:delta.toString()},transaction:tx});
 }
 const status=target===totalPoints?"reversed":"partially_reversed";
 await sequelize.query(`UPDATE commerce.loyalty_redemptions SET points_reversed=:target,status=:status,
  reversed_at=CASE WHEN :status='reversed' THEN now() ELSE reversed_at END,
  reversal_reason=:reason,discount_minor_reversed=:discount
  WHERE tenant_id=:tenantId AND id=:id`,
  {replacements:{tenantId,id:redemption.id,target:target.toString(),status,
   reason:reason.trim().slice(0,240),discount:discountTarget.toString()},transaction:tx});
 return {reversed:delta>0n,points:delta.toString(),cumulativePoints:target.toString(),status};
}



export async function reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction(
 tx:Transaction,tenantId:string,storeId:string,sourceType:"commerce_order"|"pos_bill",
 sourceId:string,refundSourceType:"commerce_order_refund"|"pos_refund_intent",refundSourceId:string,
 sourceTotalMinor:string,cumulativeRefundMinor:string
){
 let total=BigInt(sourceTotalMinor),cumulative=BigInt(cumulativeRefundMinor);
 if(sourceType==="commerce_order"){
  const source=await sequelize.query<any>(`SELECT total_minor::text AS total FROM commerce.orders
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:sourceId FOR UPDATE`,
   {replacements:{tenantId,storeId,sourceId},type:QueryTypes.SELECT,transaction:tx});
  if(!source.length)throw fail("LOYALTY_CAMPAIGN_ORDER_NOT_FOUND");
  const confirmed=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text AS total FROM commerce.order_refunds
   WHERE tenant_id=:tenantId AND order_id=:sourceId AND status='confirmed'`,
   {replacements:{tenantId,sourceId},type:QueryTypes.SELECT,transaction:tx});
  const refund=await sequelize.query<any>(`SELECT id FROM commerce.order_refunds
   WHERE tenant_id=:tenantId AND order_id=:sourceId AND id=:refundSourceId AND status='confirmed'`,
   {replacements:{tenantId,sourceId,refundSourceId},type:QueryTypes.SELECT,transaction:tx});
  if(!refund.length)throw fail("LOYALTY_CAMPAIGN_REFUND_NOT_CONFIRMED");
  total=BigInt(source[0].total);cumulative=BigInt(confirmed[0]?.total??"0");
 }else{
  const source=await sequelize.query<any>(`SELECT total_minor::text AS total FROM billing.bills
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:sourceId FOR UPDATE`,
   {replacements:{tenantId,storeId,sourceId},type:QueryTypes.SELECT,transaction:tx});
  if(!source.length)throw fail("LOYALTY_CAMPAIGN_BILL_NOT_FOUND");
  const confirmed=await sequelize.query<any>(`SELECT COALESCE(SUM(r.amount_minor),0)::text AS total
   FROM billing.refund_intents r JOIN billing.bill_adjustments a
    ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND a.original_bill_id=:sourceId AND r.status='confirmed'`,
   {replacements:{tenantId,sourceId},type:QueryTypes.SELECT,transaction:tx});
  const refund=await sequelize.query<any>(`SELECT r.id FROM billing.refund_intents r
   JOIN billing.bill_adjustments a ON a.id=r.adjustment_id AND a.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND a.original_bill_id=:sourceId AND r.id=:refundSourceId AND r.status='confirmed'`,
   {replacements:{tenantId,sourceId,refundSourceId},type:QueryTypes.SELECT,transaction:tx});
  if(!refund.length)throw fail("LOYALTY_CAMPAIGN_REFUND_NOT_CONFIRMED");
  total=BigInt(source[0].total);cumulative=BigInt(confirmed[0]?.total??"0");
 }
 if(total<=0n||cumulative<=0n||cumulative>total)throw fail("LOYALTY_CAMPAIGN_REFUND_AMOUNT_INVALID");
 const awards=await sequelize.query<any>(`SELECT a.id,a.customer_id,a.ledger_id,a.points_awarded::text AS awarded,
  a.points_reversed::text AS reversed,l.id AS lot_id,l.original_points::text AS lot_original,
  l.remaining_points::text AS lot_remaining,l.expires_at AS lot_expires_at
  FROM commerce.loyalty_campaign_awards a
  LEFT JOIN commerce.loyalty_point_lots l ON l.tenant_id=a.tenant_id AND l.source_ledger_id=a.ledger_id
  WHERE a.tenant_id=:tenantId AND a.store_id=:storeId AND a.source_type=:sourceType AND a.source_id=:sourceId
  ORDER BY a.id FOR UPDATE OF a`,
  {replacements:{tenantId,storeId,sourceType,sourceId},type:QueryTypes.SELECT,transaction:tx});
 let reversedTotal=0n,recoveredTotal=0n,debtTotal=0n;
 for(const award of awards){
  const awarded=BigInt(award.awarded),previous=BigInt(award.reversed??"0");
  const target=cumulative===total?awarded:(awarded*cumulative)/total,delta=target-previous;
  if(delta<0n||target>awarded)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_OUT_OF_RANGE");
  const duplicate=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_campaign_award_refund_reversals
   WHERE tenant_id=:tenantId AND refund_source_type=:refundSourceType AND refund_source_id=:refundSourceId AND campaign_award_id=:awardId`,
   {replacements:{tenantId,refundSourceType,refundSourceId,awardId:award.id},type:QueryTypes.SELECT,transaction:tx});
  if(duplicate.length)continue;
  const accounts=await sequelize.query<any>(`SELECT id,campaign_clawback_debt_points FROM commerce.loyalty_accounts
   WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
   {replacements:{tenantId,storeId,customerId:award.customer_id},type:QueryTypes.SELECT,transaction:tx});
  if(!accounts.length)throw fail("LOYALTY_CAMPAIGN_ACCOUNT_NOT_FOUND");
  if(!award.lot_id)throw fail("LOYALTY_CAMPAIGN_AWARD_LOT_NOT_FOUND");
  const currentLot=await sequelize.query<any>(`SELECT original_points::text AS original,remaining_points::text AS remaining,expires_at
   FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND id=:lotId FOR UPDATE`,
   {replacements:{tenantId,lotId:award.lot_id},type:QueryTypes.SELECT,transaction:tx});
  if(!currentLot.length)throw fail("LOYALTY_CAMPAIGN_AWARD_LOT_NOT_FOUND");
  const [expiredRows,offsetRows]=await Promise.all([
   sequelize.query<any>(`SELECT COALESCE(SUM(-points_delta),0)::text AS points FROM commerce.loyalty_ledger
    WHERE tenant_id=:tenantId AND entry_type='expire' AND reference_type='loyalty_point_lot' AND reference_id=:lotId`,
    {replacements:{tenantId,lotId:award.lot_id},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT COALESCE(SUM(-points_delta),0)::text AS points FROM commerce.loyalty_ledger
    WHERE tenant_id=:tenantId AND entry_type='adjustment' AND reference_type='loyalty_clawback' AND reference_id=:ledgerId`,
    {replacements:{tenantId,ledgerId:award.ledger_id},type:QueryTypes.SELECT,transaction:tx})
  ]);
  const original=BigInt(currentLot[0].original),remaining=BigInt(currentLot[0].remaining);
  const expiredLedger=BigInt(expiredRows[0]?.points??"0"),previouslyOffset=BigInt(offsetRows[0]?.points??"0");
  const priorReversals=await sequelize.query<any>(`SELECT
   COALESCE(SUM(points_offset_applied),0)::text AS offset_applied,
   COALESCE(SUM(points_recovered_from_lot),0)::text AS recovered_from_lot,
   COALESCE(SUM(points_debt_created),0)::text AS debt_created,
   COALESCE(SUM(points_expired_waived),0)::text AS expired_waived
   FROM commerce.loyalty_campaign_award_refund_reversals
   WHERE tenant_id=:tenantId AND campaign_award_id=:awardId`,
   {replacements:{tenantId,awardId:award.id},type:QueryTypes.SELECT,transaction:tx});
  const priorOffsetApplied=BigInt(priorReversals[0]?.offset_applied??"0");
  const priorRecoveredFromLot=BigInt(priorReversals[0]?.recovered_from_lot??"0");
  const priorDebt=BigInt(priorReversals[0]?.debt_created??"0");
  const priorExpiredWaived=BigInt(priorReversals[0]?.expired_waived??"0");
  const lotExpired=Boolean(currentLot[0].expires_at&&new Date(currentLot[0].expires_at).getTime()<=Date.now());
  const expired=expiredLedger+(lotExpired?remaining:0n),available=lotExpired?0n:remaining;
  const spentTotal=original-available-expired-previouslyOffset;
  const spent=spentTotal-priorRecoveredFromLot-priorDebt;
  const expiredRemaining=expired-priorExpiredWaived,offsetRemaining=previouslyOffset-priorOffsetApplied;
  if(spent<0n||expiredRemaining<0n||offsetRemaining<0n||expired<0n||previouslyOffset<0n)
   throw fail("LOYALTY_CAMPAIGN_AWARD_LOT_ACCOUNTING_INVALID");
  const alreadyOffset=offsetRemaining<delta?offsetRemaining:delta;
  const toRecover=delta-alreadyOffset,recoveredNow=available<toRecover?available:toRecover;
  const unrecovered=toRecover-recoveredNow,debt=spent<unrecovered?spent:unrecovered;
  const expiredWaived=unrecovered-debt;
  if(expiredWaived>expiredRemaining)throw fail("LOYALTY_CAMPAIGN_AWARD_EXPIRY_ACCOUNTING_INVALID");
  const recovered=alreadyOffset+recoveredNow;
  if(recoveredNow>0n){
   const lot=await sequelize.query<any>(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-:points
    WHERE tenant_id=:tenantId AND id=:lotId AND remaining_points>=:points RETURNING id`,
    {replacements:{tenantId,lotId:award.lot_id,points:recoveredNow.toString()},type:QueryTypes.SELECT,transaction:tx});
   if(!lot.length)throw fail("LOYALTY_CAMPAIGN_LOT_CLAWBACK_CONFLICT");
   const entry=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
    (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
    VALUES(:tenantId,:storeId,:accountId,:customerId,'adjustment',:delta,'loyalty_campaign_refund',:sourceId,:key,
     'Campaign award clawback after confirmed refund')
    ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
    {replacements:{tenantId,storeId,accountId:accounts[0].id,customerId:award.customer_id,delta:(-recoveredNow).toString(),
     sourceId,key:"campaign-award-clawback:"+award.id+":"+refundSourceType+":"+refundSourceId},
     type:QueryTypes.SELECT,transaction:tx});
   if(!entry.length)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_LEDGER_CONFLICT");
  }
  const updated=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance-:recoveredNow,
   campaign_clawback_debt_points=campaign_clawback_debt_points+:debt,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:accountId AND points_balance>=:recoveredNow RETURNING id`,
   {replacements:{tenantId,accountId:accounts[0].id,recoveredNow:recoveredNow.toString(),debt:debt.toString()},
    type:QueryTypes.SELECT,transaction:tx});
  if(!updated.length)throw fail("LOYALTY_CAMPAIGN_ACCOUNT_BALANCE_CONFLICT");
  await sequelize.query(`UPDATE commerce.loyalty_campaign_awards SET points_reversed=:target WHERE tenant_id=:tenantId AND id=:awardId`,
   {replacements:{tenantId,awardId:award.id,target:target.toString()},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.loyalty_campaign_award_refund_reversals
   (tenant_id,store_id,campaign_award_id,refund_source_type,refund_source_id,source_total_minor,cumulative_refund_minor,
    points_reversed,points_recovered,points_offset_applied,points_recovered_from_lot,points_debt_created,points_expired_waived)
   VALUES(:tenantId,:storeId,:awardId,:refundSourceType,:refundSourceId,:total,:cumulative,:delta,:recovered,:offsetApplied,:recoveredFromLot,:debt,:expiredWaived)`,
   {replacements:{tenantId,storeId,awardId:award.id,refundSourceType,refundSourceId,total:total.toString(),
    cumulative:cumulative.toString(),delta:delta.toString(),recovered:recovered.toString(),
    offsetApplied:alreadyOffset.toString(),recoveredFromLot:recoveredNow.toString(),
    debt:debt.toString(),expiredWaived:expiredWaived.toString()},transaction:tx});
  reversedTotal+=delta;recoveredTotal+=recovered;debtTotal+=debt;
 }
 return {awardsReversed:awards.length,pointsReversed:reversedTotal.toString(),pointsRecovered:recoveredTotal.toString(),pointsDebtCreated:debtTotal.toString()};
}

export async function expireLoyaltyPointsBatch(batchSize=100){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||100,1),500);
 const tenants=await sequelize.query<any>(`SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id`,
  {type:QueryTypes.SELECT});
 let expired=0;
 for(const tenant of tenants){
  expired+=await withTenantTransaction(tenant.id,async tx=>{
   const accounts=await sequelize.query<any>(`SELECT DISTINCT account_id AS id
    FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND remaining_points>0 AND expires_at<=now()
    ORDER BY account_id LIMIT :limit`,
    {replacements:{tenantId:tenant.id,limit},type:QueryTypes.SELECT,transaction:tx});
   let count=0,remainingBudget=limit;
   for(const account of accounts){
    if(remainingBudget<=0)break;
    const locked=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts
     WHERE tenant_id=:tenantId AND id=:accountId FOR UPDATE SKIP LOCKED`,
     {replacements:{tenantId:tenant.id,accountId:account.id},type:QueryTypes.SELECT,transaction:tx});
    if(!locked.length)continue;
    const lots=await sequelize.query<any>(`SELECT id,store_id,account_id,customer_id,remaining_points::text AS points
     FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND account_id=:accountId
      AND remaining_points>0 AND expires_at<=now()
     ORDER BY expires_at,id LIMIT :limit FOR UPDATE SKIP LOCKED`,
     {replacements:{tenantId:tenant.id,accountId:account.id,limit:remainingBudget},type:QueryTypes.SELECT,transaction:tx});
    for(const lot of lots){
     const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
      (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
      VALUES(:tenantId,:storeId,:accountId,:customerId,'expire',-:points,'loyalty_point_lot',:lotId,:key,'Expired unused loyalty points')
      ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
      {replacements:{tenantId:tenant.id,storeId:lot.store_id,accountId:lot.account_id,customerId:lot.customer_id,
       points:lot.points,lotId:lot.id,key:"expire-point-lot:"+lot.id},type:QueryTypes.SELECT,transaction:tx});
     if(inserted.length){
      await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=GREATEST(0,points_balance-:points),updated_at=now()
       WHERE tenant_id=:tenantId AND id=:accountId`,
       {replacements:{tenantId:tenant.id,accountId:lot.account_id,points:lot.points},transaction:tx});
      count++;
     }
     await sequelize.query(`UPDATE commerce.loyalty_point_lots SET remaining_points=0
      WHERE tenant_id=:tenantId AND id=:id`,
      {replacements:{tenantId:tenant.id,id:lot.id},transaction:tx});
     remainingBudget--;
    }
   }
   return count;
  });
 }
 return {expired};
}


async function applyLoyaltyCampaignAwardsInTransaction(tx:Transaction,tenantId:string,storeId:string,customerId:string,
 sourceType:"commerce_order"|"pos_bill",sourceId:string,spendMinor:bigint,baseAward:bigint,expireDays:number|null){
 if(spendMinor<=0n)return 0n;
 const activity=await sequelize.query<any>(`WITH activity AS(
  SELECT o.id,o.updated_at AS event_at,COALESCE(SUM(ol.total_minor),0)::numeric AS spend
  FROM commerce.orders o LEFT JOIN commerce.order_lines ol ON ol.tenant_id=o.tenant_id AND ol.order_id=o.id
  WHERE o.tenant_id=:tenantId AND o.store_id=:storeId AND o.customer_id=:customerId
   AND o.status='completed' AND o.payment_status='paid'
   AND (:sourceType<>'commerce_order' OR o.id<>:sourceId)
  GROUP BY o.id,o.updated_at
  UNION ALL
  SELECT b.id,b.created_at AS event_at,b.total_minor::numeric AS spend
  FROM billing.bills b JOIN commerce.customers c ON c.tenant_id=b.tenant_id
   AND (b.customer_reference=c.id::text OR b.customer_reference=c.user_id::text
    OR lower(b.customer_reference)=lower(c.email) OR b.customer_reference=c.phone)
  WHERE b.tenant_id=:tenantId AND b.store_id=:storeId AND c.id=:customerId
   AND b.status='posted' AND b.paid_minor>=b.total_minor
   AND (:sourceType<>'pos_bill' OR b.id<>:sourceId)
 )
 SELECT COUNT(*)::int AS order_count,COALESCE(SUM(spend),0)::text AS lifetime_spend,MAX(event_at) AS last_order_at
 FROM activity`,
  {replacements:{tenantId,storeId,customerId,sourceType,sourceId},type:QueryTypes.SELECT,transaction:tx});
 const orderCount=Number(activity[0]?.order_count??0),lifetimeSpend=BigInt(activity[0]?.lifetime_spend??"0");
 const lastOrder=activity[0]?.last_order_at?new Date(activity[0].last_order_at).getTime():0;
 const campaigns=await sequelize.query<any>(`SELECT c.*,
  (SELECT count(*) FROM commerce.loyalty_campaign_awards a
   WHERE a.tenant_id=c.tenant_id AND a.campaign_id=c.id) AS total_awards,
  (SELECT count(*) FROM commerce.loyalty_campaign_awards a
   WHERE a.tenant_id=c.tenant_id AND a.campaign_id=c.id AND a.customer_id=:customerId) AS customer_awards
  FROM commerce.loyalty_campaigns c
  WHERE c.tenant_id=:tenantId AND c.store_id=:storeId AND c.status='active'
   AND c.starts_at<=now() AND c.ends_at>now() AND c.minimum_order_minor<=:spend
  ORDER BY c.priority,c.created_at,c.id FOR UPDATE`,
  {replacements:{tenantId,storeId,customerId,spend:spendMinor.toString()},type:QueryTypes.SELECT,transaction:tx});
 let total=0n;
 const accountId=await ensureLoyaltyAccountInTransaction(tx,tenantId,storeId,customerId);
 for(const campaign of campaigns){
  if(campaign.max_total_awards!==null&&BigInt(campaign.total_awards)>=BigInt(campaign.max_total_awards))continue;
  if(Number(campaign.customer_awards)>=Number(campaign.max_awards_per_customer))continue;
  const segment=campaign.audience_segment;
  if(segment==="new_customer"&&orderCount>0)continue;
  if(segment==="repeat_customer"&&orderCount<2)continue;
  if(segment==="dormant_customer"&&(orderCount===0||!lastOrder||lastOrder>Date.now()-Number(campaign.inactivity_days)*86400000))continue;
  if(segment==="high_value_customer"&&lifetimeSpend<BigInt(campaign.minimum_lifetime_spend_minor))continue;
  const multiplier=BigInt(campaign.points_multiplier_bps),bonus=BigInt(campaign.bonus_points);
  const points=(baseAward*multiplier)/10000n+bonus;
  if(points<=0n)continue;
  const capped=points>1000000000000n?1000000000000n:points;
  const key="loyalty-campaign:"+campaign.id+":"+sourceType+":"+sourceId;
  const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
   (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
   VALUES(:tenantId,:storeId,:accountId,:customerId,'earn',:points,:sourceType,:sourceId,:key,:note)
   ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
   {replacements:{tenantId,storeId,accountId,customerId,points:capped.toString(),sourceType,sourceId,key,
    note:"Loyalty campaign: "+String(campaign.name).slice(0,100)},type:QueryTypes.SELECT,transaction:tx});
  if(!ledger.length)continue;
  const recorded=await sequelize.query<any>(`INSERT INTO commerce.loyalty_campaign_awards
   (tenant_id,store_id,campaign_id,customer_id,ledger_id,source_type,source_id,points_awarded)
   VALUES(:tenantId,:storeId,:campaignId,:customerId,:ledgerId,:sourceType,:sourceId,:points)
   ON CONFLICT(tenant_id,campaign_id,source_type,source_id) DO NOTHING RETURNING id`,
   {replacements:{tenantId,storeId,campaignId:campaign.id,customerId,ledgerId:ledger[0].id,sourceType,sourceId,points:capped.toString()},type:QueryTypes.SELECT,transaction:tx});
  if(!recorded.length)continue;
  await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
   lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
   {replacements:{tenantId,accountId,points:capped.toString()},transaction:tx});
  await createLoyaltyPointLotInTransaction(tx,tenantId,storeId,accountId,customerId,ledger[0].id,capped.toString(),expireDays);
  total+=capped;
 }
 return total;
}

export async function accrueLoyaltyForCompletedOrderInTransaction(tx:Transaction,tenantId:string,storeId:string,orderId:string,customerId:string){
 const orders=await sequelize.query<any>(`SELECT status,payment_status FROM commerce.orders
  WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:orderId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId,orderId,customerId},type:QueryTypes.SELECT,transaction:tx});
 if(!orders.length||orders[0].status!=="completed"||orders[0].payment_status!=="paid")return {awarded:"0",referralBonus:"0"};
 const programs=await sequelize.query<any>(`SELECT points_per_unit,spend_unit_minor::text AS spend_unit_minor,
  referral_active,referral_bonus_points,referral_max_rewards_per_customer,referral_minimum_order_minor::text AS referral_minimum_order_minor,points_expire_days FROM commerce.loyalty_programs
  WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR SHARE`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length)return {awarded:"0",referralBonus:"0"};
 const totals=await sequelize.query<any>(`SELECT COALESCE(SUM(total_minor),0)::text AS total_minor
  FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:orderId`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 const spend=BigInt(totals[0]?.total_minor??"0"),unit=BigInt(programs[0].spend_unit_minor);
 let award=0n;
 if(unit>0n&&spend>=unit){const computed=(spend/unit)*BigInt(programs[0].points_per_unit);award=computed>1000000000000n?1000000000000n:computed;}
 const accountId=await ensureLoyaltyAccountInTransaction(tx,tenantId,storeId,customerId);
 if(award>0n){
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
   (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
   VALUES(:tenantId,:storeId,:accountId,:customerId,'earn',:points,'commerce_order',:orderId,:key,'Completed paid order reward')
   ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
   {replacements:{tenantId,storeId,accountId,customerId,points:award.toString(),orderId,key:"order-completed:"+orderId},type:QueryTypes.SELECT,transaction:tx});
  if(inserted.length){
   await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
    lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
    {replacements:{tenantId,accountId,points:award.toString()},transaction:tx});
   await createLoyaltyPointLotInTransaction(tx,tenantId,storeId,accountId,customerId,inserted[0].id,award.toString(),programs[0].points_expire_days);
  }
 }
 let referralBonus=0n;
 if(programs[0].referral_active&&spend>=BigInt(programs[0].referral_minimum_order_minor??"0")){
  const referrals=await sequelize.query<any>(`SELECT id,referrer_customer_id AS "referrerCustomerId"
   FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND store_id=:storeId
    AND referred_customer_id=:customerId AND status='pending' FOR UPDATE`,
   {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx});
  for(const referral of referrals){
   const rewardedCount=await sequelize.query<any>(`SELECT count(*)::int AS count FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND store_id=:storeId AND referrer_customer_id=:referrerId AND status IN ('rewarded','partially_reversed')`,{replacements:{tenantId,storeId,referrerId:referral.referrerCustomerId},type:QueryTypes.SELECT,transaction:tx});
   if(Number(rewardedCount[0]?.count??0)>=Number(programs[0].referral_max_rewards_per_customer)){
    await sequelize.query(`UPDATE commerce.loyalty_referrals SET status='rejected',rejection_reason='referrer_reward_cap_reached' WHERE tenant_id=:tenantId AND id=:referralId AND status='pending'`,{replacements:{tenantId,referralId:referral.id},transaction:tx});
    continue;
   }
   const bonus=BigInt(programs[0].referral_bonus_points);
   for(const recipient of [customerId,String(referral.referrerCustomerId)].sort()){
    const recipientAccount=await ensureLoyaltyAccountInTransaction(tx,tenantId,storeId,recipient);
    const key="referral-reward:"+referral.id+":"+recipient;
    const reward=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
     (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
     VALUES(:tenantId,:storeId,:accountId,:customerId,'referral',:points,'commerce_order',:orderId,:key,'Qualified referral reward')
     ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
     {replacements:{tenantId,storeId,accountId:recipientAccount,customerId:recipient,points:bonus.toString(),orderId,key},type:QueryTypes.SELECT,transaction:tx});
    if(reward.length){
     await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
      lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
      {replacements:{tenantId,accountId:recipientAccount,points:bonus.toString()},transaction:tx});
     await createLoyaltyPointLotInTransaction(tx,tenantId,storeId,recipientAccount,recipient,reward[0].id,bonus.toString(),programs[0].points_expire_days);
     const lots=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND source_ledger_id=:ledgerId`,{replacements:{tenantId,ledgerId:reward[0].id},type:QueryTypes.SELECT,transaction:tx});
     if(!lots.length)throw fail("REFERRAL_REWARD_POINT_LOT_NOT_FOUND");
     await sequelize.query(`INSERT INTO commerce.loyalty_referral_rewards(tenant_id,store_id,referral_id,recipient_customer_id,ledger_id,point_lot_id,points_awarded) VALUES(:tenantId,:storeId,:referralId,:recipient,:ledgerId,:lotId,:points) ON CONFLICT(tenant_id,referral_id,recipient_customer_id) DO NOTHING`,{replacements:{tenantId,storeId,referralId:referral.id,recipient,ledgerId:reward[0].id,lotId:lots[0].id,points:bonus.toString()},transaction:tx});
     referralBonus+=bonus;
    }
   }
   await sequelize.query(`UPDATE commerce.loyalty_referrals SET status='rewarded',qualifying_order_id=:orderId,qualified_at=now()
    WHERE tenant_id=:tenantId AND id=:referralId AND status='pending'`,
    {replacements:{tenantId,orderId,referralId:referral.id},transaction:tx});
  }
 }
 await applyLoyaltyCampaignAwardsInTransaction(tx,tenantId,storeId,customerId,"commerce_order",orderId,spend,award,programs[0].points_expire_days);
 return {awarded:award.toString(),referralBonus:referralBonus.toString()};
}

/**
 * POS loyalty accrual is awarded only after the bill is fully paid and posted.
 * The bill, customer account, ledger entry and expiry lot share the posting
 * transaction, making callback retries harmless.
 */
export async function accrueLoyaltyForPostedPosBillInTransaction(tx:Transaction,tenantId:string,storeId:string,billId:string,customerReference?:string|null){
 if(!customerReference?.trim())return {awarded:"0"};
 const bills=await sequelize.query<any>(`SELECT status,paid_minor::text AS paid_minor,total_minor::text AS total_minor
  FROM billing.bills WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:billId FOR UPDATE`,
  {replacements:{tenantId,storeId,billId},type:QueryTypes.SELECT,transaction:tx});
 if(!bills.length||bills[0].status!=="posted"||BigInt(bills[0].paid_minor)<BigInt(bills[0].total_minor))return {awarded:"0"};
 const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers
  WHERE tenant_id=:tenantId AND status='active'
   AND (id::text=:reference OR user_id::text=:reference OR lower(email)=lower(:reference) OR phone=:reference)
  ORDER BY CASE WHEN id::text=:reference THEN 0 ELSE 1 END LIMIT 1 FOR SHARE`,
  {replacements:{tenantId,reference:customerReference.trim()},type:QueryTypes.SELECT,transaction:tx});
 if(!customers.length)return {awarded:"0"};
 const customerId=String(customers[0].id);
 const programs=await sequelize.query<any>(`SELECT points_per_unit,spend_unit_minor::text AS spend_unit_minor,points_expire_days
  FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId AND active FOR SHARE`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length)return {awarded:"0"};
 const totals=await sequelize.query<any>(`SELECT COALESCE(SUM(total_minor),0)::text AS total_minor
  FROM billing.bill_lines WHERE tenant_id=:tenantId AND bill_id=:billId`,
  {replacements:{tenantId,billId},type:QueryTypes.SELECT,transaction:tx});
 const spend=BigInt(totals[0]?.total_minor??"0"),unit=BigInt(programs[0].spend_unit_minor);
 const computed=unit>0n&&spend>=unit?(spend/unit)*BigInt(programs[0].points_per_unit):0n,award=computed>1000000000000n?1000000000000n:computed;
 const accountId=await ensureLoyaltyAccountInTransaction(tx,tenantId,storeId,customerId);
 const inserted=award>0n?await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger
  (tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note)
  VALUES(:tenantId,:storeId,:accountId,:customerId,'earn',:points,'pos_bill',:billId,:key,'Paid POS bill reward')
  ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId,storeId,accountId,customerId,points:award.toString(),billId,key:"pos-bill-completed:"+billId},type:QueryTypes.SELECT,transaction:tx}):[];
 if(award>0n&&inserted.length){
 await sequelize.query(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,
  lifetime_earned=lifetime_earned+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId`,
  {replacements:{tenantId,accountId,points:award.toString()},transaction:tx});
 await createLoyaltyPointLotInTransaction(tx,tenantId,storeId,accountId,customerId,inserted[0].id,award.toString(),programs[0].points_expire_days);
 }
 const campaignBonus=await applyLoyaltyCampaignAwardsInTransaction(tx,tenantId,storeId,customerId,"pos_bill",billId,spend,award,programs[0].points_expire_days);
 return {awarded:award.toString(),campaignBonus:campaignBonus.toString(),customerId};
}

/**
 * Store-scoped loyalty campaign analytics. This is an operational read model:
 * all totals are derived from the immutable ledger and redemption/referral records.
 * It deliberately exposes aggregates only, never customer-level PII.
 */
export async function getLoyaltyCampaignAnalytics(tenantId:string,storeId:string,from:string,to:string){
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores
   WHERE tenant_id=:tenantId AND id=:storeId AND status='active'`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const [ledger,redemptions,referrals,expiry,campaigns]=await Promise.all([
   sequelize.query<any>(`SELECT entry_type AS "entryType",COALESCE(SUM(points_delta) FILTER(WHERE points_delta>0),0)::text AS "pointsIssued",
    COALESCE(SUM(-points_delta) FILTER(WHERE points_delta<0),0)::text AS "pointsDebited",
    count(*)::int AS entries
    FROM commerce.loyalty_ledger WHERE tenant_id=:tenantId AND store_id=:storeId
     AND created_at>=CAST(:from AS timestamptz) AND created_at<CAST(:to AS timestamptz)
    GROUP BY entry_type ORDER BY entry_type`,
    {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT count(*)::int AS count,
    COALESCE(SUM(points_redeemed),0)::text AS "pointsRedeemed",
    COALESCE(SUM(discount_minor),0)::text AS "discountMinor",
    COALESCE(SUM(points_reversed),0)::text AS "pointsReversed",
    COALESCE(SUM(discount_minor_reversed),0)::text AS "discountMinorReversed",
    count(*) FILTER(WHERE status='partially_reversed')::int AS "partiallyReversed",
    count(*) FILTER(WHERE status='reversed')::int AS "fullyReversed"
    FROM commerce.loyalty_redemptions WHERE tenant_id=:tenantId AND store_id=:storeId
     AND created_at>=CAST(:from AS timestamptz) AND created_at<CAST(:to AS timestamptz)`,
    {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT count(*)::int AS invited,
    count(*) FILTER(WHERE status='rewarded')::int AS rewarded,
    count(*) FILTER(WHERE status='pending')::int AS pending,
    count(*) FILTER(WHERE status='rejected')::int AS rejected,
    count(*) FILTER(WHERE status='partially_reversed')::int AS "partiallyReversed",
    count(*) FILTER(WHERE status='reversed')::int AS "fullyReversed",
    (SELECT COALESCE(SUM(points_awarded),0)::text FROM commerce.loyalty_referral_rewards rr WHERE rr.tenant_id=:tenantId AND rr.store_id=:storeId AND rr.created_at>=CAST(:from AS timestamptz) AND rr.created_at<CAST(:to AS timestamptz)) AS "pointsAwarded",
    (SELECT COALESCE(SUM(points_reversed),0)::text FROM commerce.loyalty_referral_rewards rr WHERE rr.tenant_id=:tenantId AND rr.store_id=:storeId AND rr.created_at>=CAST(:from AS timestamptz) AND rr.created_at<CAST(:to AS timestamptz)) AS "pointsReversed"
    FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND store_id=:storeId
     AND created_at>=CAST(:from AS timestamptz) AND created_at<CAST(:to AS timestamptz)`,
    {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT count(*) FILTER(WHERE entry_type='expire')::int AS "expiryEntries",
    COALESCE(SUM(-points_delta) FILTER(WHERE entry_type='expire'),0)::text AS "expiredPoints"
    FROM commerce.loyalty_ledger WHERE tenant_id=:tenantId AND store_id=:storeId
     AND created_at>=CAST(:from AS timestamptz) AND created_at<CAST(:to AS timestamptz)`,
    {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`SELECT count(*)::int AS awards,
    COALESCE(SUM(points_awarded),0)::text AS "pointsIssued",
    COALESCE(SUM(points_reversed),0)::text AS "pointsReversed",
    COALESCE(SUM(points_awarded-points_reversed),0)::text AS "netPointsIssued",
    count(DISTINCT customer_id)::int AS "customersReached",
    (SELECT count(*)::int FROM commerce.loyalty_campaign_award_refund_reversals r
     WHERE r.tenant_id=:tenantId AND r.store_id=:storeId
      AND r.created_at>=CAST(:from AS timestamptz) AND r.created_at<CAST(:to AS timestamptz)) AS "refundReversals",
    (SELECT COALESCE(SUM(points_recovered),0)::text FROM commerce.loyalty_campaign_award_refund_reversals r
     WHERE r.tenant_id=:tenantId AND r.store_id=:storeId
      AND r.created_at>=CAST(:from AS timestamptz) AND r.created_at<CAST(:to AS timestamptz)) AS "pointsRecovered",
    (SELECT COALESCE(SUM(points_debt_created),0)::text FROM commerce.loyalty_campaign_award_refund_reversals r
     WHERE r.tenant_id=:tenantId AND r.store_id=:storeId
      AND r.created_at>=CAST(:from AS timestamptz) AND r.created_at<CAST(:to AS timestamptz)) AS "clawbackDebtCreated",
    (SELECT COALESCE(SUM(points_expired_waived),0)::text FROM commerce.loyalty_campaign_award_refund_reversals r
     WHERE r.tenant_id=:tenantId AND r.store_id=:storeId
      AND r.created_at>=CAST(:from AS timestamptz) AND r.created_at<CAST(:to AS timestamptz)) AS "pointsExpiredWaived"
    FROM commerce.loyalty_campaign_awards WHERE tenant_id=:tenantId AND store_id=:storeId
     AND created_at>=CAST(:from AS timestamptz) AND created_at<CAST(:to AS timestamptz)`,
    {replacements:{tenantId,storeId,from,to},type:QueryTypes.SELECT,transaction:tx})
  ]);
  return {storeId,period:{from,to},ledgerByType:ledger,redemptions:redemptions[0],referrals:referrals[0],expiry:expiry[0],campaigns:campaigns[0]};
 });
}

export async function reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction(tx:Transaction,tenantId:string,orderId:string,refundId:string,orderTotalMinor:string,cumulativeRefundMinor:string){
 const total=BigInt(orderTotalMinor),cumulative=BigInt(cumulativeRefundMinor);
 if(total<=0n||cumulative<=0n||cumulative>total)throw fail("REFERRAL_REFUND_AMOUNT_INVALID");
 const confirmed=await sequelize.query<any>(`SELECT id FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND id=:refundId AND status='confirmed'`,{replacements:{tenantId,orderId,refundId},type:QueryTypes.SELECT,transaction:tx});
 if(!confirmed.length)throw fail("REFERRAL_REVERSAL_REQUIRES_CONFIRMED_REFUND");
 const referrals=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND qualifying_order_id=:orderId AND status IN ('rewarded','partially_reversed') ORDER BY id FOR UPDATE`,{replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 let reversed=0n,recovered=0n,debt=0n;
 for(const referral of referrals){
  const rewards=await sequelize.query<any>(`SELECT id,recipient_customer_id AS customer_id,point_lot_id,points_awarded::text AS awarded,points_reversed::text AS previously_reversed FROM commerce.loyalty_referral_rewards WHERE tenant_id=:tenantId AND referral_id=:referralId ORDER BY recipient_customer_id FOR UPDATE`,{replacements:{tenantId,referralId:referral.id},type:QueryTypes.SELECT,transaction:tx});
  let allReversed=true;
  for(const reward of rewards){
   const awarded=BigInt(reward.awarded),previous=BigInt(reward.previously_reversed??"0"),target=cumulative===total?awarded:(awarded*cumulative)/total,delta=target-previous;
   if(delta<0n||target>awarded)throw fail("REFERRAL_REWARD_REVERSAL_OUT_OF_RANGE");
   if(delta===0n){if(target<awarded)allReversed=false;continue;}
   const duplicate=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_referral_reward_refund_reversals WHERE tenant_id=:tenantId AND refund_id=:refundId AND referral_reward_id=:rewardId`,{replacements:{tenantId,refundId,rewardId:reward.id},type:QueryTypes.SELECT,transaction:tx});
   if(duplicate.length)continue;
   const accounts=await sequelize.query<any>(`SELECT id FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND customer_id=:customerId AND store_id=(SELECT store_id FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND id=:referralId) FOR UPDATE`,{replacements:{tenantId,customerId:reward.customer_id,referralId:referral.id},type:QueryTypes.SELECT,transaction:tx});
   if(!accounts.length)throw fail("REFERRAL_REWARD_ACCOUNT_NOT_FOUND");
   const lots=await sequelize.query<any>(`SELECT remaining_points::text AS remaining FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND id=:lotId FOR UPDATE`,{replacements:{tenantId,lotId:reward.point_lot_id},type:QueryTypes.SELECT,transaction:tx});
   if(!lots.length)throw fail("REFERRAL_REWARD_LOT_NOT_FOUND");
   const available=BigInt(lots[0].remaining),take=available<delta?available:delta,unrecovered=delta-take;
   if(take>0n){
    const changed=await sequelize.query<any>(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-:points WHERE tenant_id=:tenantId AND id=:lotId AND remaining_points>=:points RETURNING id`,{replacements:{tenantId,lotId:reward.point_lot_id,points:take.toString()},type:QueryTypes.SELECT,transaction:tx});
    if(!changed.length)throw fail("REFERRAL_REWARD_LOT_CONFLICT");
    const ledger=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger(tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note) SELECT :tenantId,store_id,:accountId,:customerId,'adjustment',:delta,'commerce_order_refund',:orderId,:key,'Referral reward clawback after confirmed refund' FROM commerce.loyalty_referrals WHERE tenant_id=:tenantId AND id=:referralId ON CONFLICT(tenant_id,store_id,idempotency_key) DO NOTHING RETURNING id`,{replacements:{tenantId,accountId:accounts[0].id,customerId:reward.customer_id,delta:(-take).toString(),orderId,key:"referral-clawback:"+reward.id+":"+refundId,referralId:referral.id},type:QueryTypes.SELECT,transaction:tx});
    if(!ledger.length)throw fail("REFERRAL_REWARD_CLAWBACK_LEDGER_CONFLICT");
   }
   const changedAccount=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance-:take,campaign_clawback_debt_points=campaign_clawback_debt_points+:debt,updated_at=now() WHERE tenant_id=:tenantId AND id=:accountId AND points_balance>=:take RETURNING id`,{replacements:{tenantId,accountId:accounts[0].id,take:take.toString(),debt:unrecovered.toString()},type:QueryTypes.SELECT,transaction:tx});
   if(!changedAccount.length)throw fail("REFERRAL_REWARD_BALANCE_CONFLICT");
   await sequelize.query(`UPDATE commerce.loyalty_referral_rewards SET points_reversed=:target WHERE tenant_id=:tenantId AND id=:rewardId`,{replacements:{tenantId,rewardId:reward.id,target:target.toString()},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.loyalty_referral_reward_refund_reversals(tenant_id,referral_reward_id,refund_id,points_reversed,points_recovered,points_debt_created) VALUES(:tenantId,:rewardId,:refundId,:points,:recovered,:debt)`,{replacements:{tenantId,rewardId:reward.id,refundId,points:delta.toString(),recovered:take.toString(),debt:unrecovered.toString()},transaction:tx});
   reversed+=delta;recovered+=take;debt+=unrecovered;if(target<awarded)allReversed=false;
  }
  if(rewards.length)await sequelize.query(`UPDATE commerce.loyalty_referrals SET status=:status WHERE tenant_id=:tenantId AND id=:referralId`,{replacements:{tenantId,referralId:referral.id,status:allReversed?"reversed":"partially_reversed"},transaction:tx});
 }
 return {pointsReversed:reversed.toString(),pointsRecovered:recovered.toString(),pointsDebtCreated:debt.toString()};
}
export async function getCustomerRetentionAnalytics(tenantId:string,storeId:string,from:string,to:string){
 return withTenantTransaction(tenantId,async tx=>{
  const stores=await sequelize.query<any>(`SELECT id FROM store.stores WHERE tenant_id=:tenantId AND id=:storeId AND status='active'`,
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!stores.length)throw fail("ACTIVE_STORE_NOT_FOUND",404);
  const replacements={tenantId,storeId,from,to};
  const [summary,cohorts,segments]=await Promise.all([
   sequelize.query<any>(`WITH customer_rollup AS (
    SELECT customer_id,count(*)::int AS order_count,min(placed_at) AS first_order,max(placed_at) AS last_order,
     COALESCE(sum(total_minor),0)::numeric AS spend_minor
    FROM commerce.orders WHERE tenant_id=:tenantId AND store_id=:storeId AND status='completed'
     AND payment_status='paid' AND placed_at<CAST(:to AS timestamptz) GROUP BY customer_id
   )
   SELECT count(*)::int AS "newCustomers",
    count(*) FILTER(WHERE order_count>=2)::int AS "repeatCustomers",
    CASE WHEN count(*)=0 THEN 0 ELSE round(10000.0*count(*) FILTER(WHERE order_count>=2)/count(*))::int END AS "repeatRateBps",
    COALESCE(sum(order_count),0)::int AS "completedOrders",
    COALESCE(sum(spend_minor),0)::text AS "cohortRevenueMinor",
    COALESCE(sum(spend_minor) FILTER(WHERE order_count>=2),0)::text AS "repeatCustomerRevenueMinor",
    COALESCE(avg(order_count),0)::numeric(12,2)::text AS "ordersPerCustomer"
   FROM customer_rollup WHERE first_order>=CAST(:from AS timestamptz) AND first_order<CAST(:to AS timestamptz)`,
   {replacements,type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`WITH completed_orders AS (
    SELECT customer_id,placed_at,total_minor FROM commerce.orders
    WHERE tenant_id=:tenantId AND store_id=:storeId AND status='completed' AND payment_status='paid'
     AND placed_at<CAST(:to AS timestamptz)
   ),first_orders AS (
    SELECT customer_id,min(placed_at) AS first_order FROM completed_orders GROUP BY customer_id
   ),cohort_activity AS (
    SELECT date_trunc('month',f.first_order) AS cohort_month,
     date_trunc('month',o.placed_at) AS activity_month,count(DISTINCT o.customer_id)::int AS active_customers,
     count(*)::int AS order_count,COALESCE(sum(o.total_minor),0)::text AS revenue_minor
    FROM completed_orders o JOIN first_orders f ON f.customer_id=o.customer_id
    WHERE f.first_order>=CAST(:from AS timestamptz) AND f.first_order<CAST(:to AS timestamptz)
     AND o.placed_at>=f.first_order
    GROUP BY 1,2
   )
   SELECT to_char(cohort_month,'YYYY-MM') AS "cohortMonth",
    ((extract(year FROM activity_month)-extract(year FROM cohort_month))*12+
      extract(month FROM activity_month)-extract(month FROM cohort_month))::int AS "monthOffset",
    active_customers AS "activeCustomers",order_count AS "orders",revenue_minor AS "revenueMinor"
   FROM cohort_activity ORDER BY cohort_month,activity_month`,
   {replacements,type:QueryTypes.SELECT,transaction:tx}),
   sequelize.query<any>(`WITH customer_rollup AS (
    SELECT customer_id,count(*)::int AS order_count,max(placed_at) AS last_order,
     COALESCE(sum(total_minor),0)::numeric AS spend_minor
    FROM commerce.orders WHERE tenant_id=:tenantId AND store_id=:storeId AND status='completed'
     AND payment_status='paid' AND placed_at<CAST(:to AS timestamptz) GROUP BY customer_id
   ),classified AS (
    SELECT CASE
     WHEN last_order>=CAST(:to AS timestamptz)-interval '30 days' AND order_count>=3 THEN 'champions'
     WHEN last_order>=CAST(:to AS timestamptz)-interval '30 days' AND order_count>=2 THEN 'loyal'
     WHEN last_order>=CAST(:to AS timestamptz)-interval '30 days' THEN 'new_or_recent'
     WHEN last_order>=CAST(:to AS timestamptz)-interval '90 days' AND order_count>=2 THEN 'at_risk'
     ELSE 'lapsed' END AS segment,order_count,spend_minor FROM customer_rollup
   )
   SELECT segment,count(*)::int AS customers,COALESCE(sum(order_count),0)::int AS "completedOrders",
    COALESCE(sum(spend_minor),0)::text AS "revenueMinor"
   FROM classified GROUP BY segment ORDER BY segment`,
   {replacements,type:QueryTypes.SELECT,transaction:tx})
  ]);
  return {storeId,period:{from,to},summary:summary[0]??{},cohorts,segments,
   definitions:{cohort:"month of first completed, paid ecommerce order within the selected period",repeat:"at least two completed, paid orders by period end",segments:"recency/frequency buckets from completed, paid ecommerce orders; no customer-identifying fields returned"}};
 });
}

export async function transferCustomerLoyaltyPoints(tenantId:string,userId:string,input:{sourceStoreId:string;targetStoreId:string;points:string;idempotencyKey:string}){
 if(input.sourceStoreId===input.targetStoreId||!/^([1-9][0-9]{0,11})$/.test(input.points)||input.idempotencyKey.trim().length<12)throw fail("INVALID_LOYALTY_TRANSFER",400);
 const fingerprint=createHash("sha256").update(JSON.stringify({sourceStoreId:input.sourceStoreId,targetStoreId:input.targetStoreId,points:input.points,userId})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:loyalty-transfer:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,customer_id AS "customerId",source_store_id AS "sourceStoreId",target_store_id AS "targetStoreId",points::text,request_fingerprint AS fingerprint,created_at AS "createdAt"
   FROM commerce.loyalty_point_transfers WHERE tenant_id=:tenantId AND idempotency_key=:key`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)throw fail("LOYALTY_TRANSFER_IDEMPOTENCY_CONFLICT",409);return {...prior[0],replayed:true};}
  const customers=await sequelize.query<any>(`SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' ORDER BY created_at LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)throw fail("ACTIVE_CUSTOMER_PROFILE_REQUIRED",404);
  const customerId=customers[0].id;
  const programs=await sequelize.query<any>(`SELECT p.store_id,p.id,p.active,p.redemption_value_minor_per_point::text AS value_minor,s.currency_code
   FROM commerce.loyalty_programs p JOIN store.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
   WHERE p.tenant_id=:tenantId AND p.store_id IN (:sourceStoreId,:targetStoreId) AND s.status='active'
   ORDER BY p.store_id FOR SHARE OF p,s`,
   {replacements:{tenantId,sourceStoreId:input.sourceStoreId,targetStoreId:input.targetStoreId},type:QueryTypes.SELECT,transaction:tx});
  const source=programs.find((p:any)=>p.store_id===input.sourceStoreId),target=programs.find((p:any)=>p.store_id===input.targetStoreId);
  if(!source||!target||!source.active||!target.active)throw fail("ACTIVE_SOURCE_AND_TARGET_LOYALTY_PROGRAMS_REQUIRED",409);
  if(String(source.currency_code).trim()!==String(target.currency_code).trim()||String(source.value_minor)!==String(target.value_minor))throw fail("LOYALTY_PROGRAM_REDEMPTION_VALUE_MISMATCH",409);
  for(const storeId of [input.sourceStoreId,input.targetStoreId])await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id) VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
   {replacements:{tenantId,storeId,customerId},transaction:tx});
  const accounts=await sequelize.query<any>(`SELECT id,store_id,points_balance::text AS points_balance,campaign_clawback_debt_points::text AS debt
   FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND customer_id=:customerId AND store_id IN (:sourceStoreId,:targetStoreId)
   ORDER BY store_id FOR UPDATE`,
   {replacements:{tenantId,customerId,sourceStoreId:input.sourceStoreId,targetStoreId:input.targetStoreId},type:QueryTypes.SELECT,transaction:tx});
  const sourceAccount=accounts.find((x:any)=>x.store_id===input.sourceStoreId),targetAccount=accounts.find((x:any)=>x.store_id===input.targetStoreId);
  if(!sourceAccount||!targetAccount)throw fail("LOYALTY_ACCOUNT_NOT_FOUND",404);
  if(BigInt(sourceAccount.debt)>0n||BigInt(targetAccount.debt)>0n)throw fail("LOYALTY_CAMPAIGN_CLAWBACK_DEBT_MUST_BE_CLEARED",409);
  if(BigInt(sourceAccount.points_balance)<BigInt(input.points))throw fail("INSUFFICIENT_LOYALTY_POINTS",409);
  const lots=await sequelize.query<any>(`SELECT id,remaining_points::text AS remaining_points,expires_at
   FROM commerce.loyalty_point_lots WHERE tenant_id=:tenantId AND store_id=:storeId AND account_id=:accountId
    AND customer_id=:customerId AND remaining_points>0 AND (expires_at IS NULL OR expires_at>now())
   ORDER BY expires_at ASC NULLS LAST,created_at,id FOR UPDATE`,
   {replacements:{tenantId,storeId:input.sourceStoreId,accountId:sourceAccount.id,customerId},type:QueryTypes.SELECT,transaction:tx});
  const available=lots.reduce((sum:bigint,lot:any)=>sum+BigInt(lot.remaining_points),0n),points=BigInt(input.points);
  if(available<points)throw fail("INSUFFICIENT_UNEXPIRED_LOYALTY_POINTS",409);
  const transferRows=await sequelize.query<any>(`INSERT INTO commerce.loyalty_point_transfers(tenant_id,customer_id,source_store_id,target_store_id,points,redemption_value_minor_per_point,idempotency_key,request_fingerprint,created_by)
   VALUES(:tenantId,:customerId,:sourceStoreId,:targetStoreId,:points,:value,:key,:fingerprint,:userId)
   RETURNING id,customer_id AS "customerId",source_store_id AS "sourceStoreId",target_store_id AS "targetStoreId",points::text,created_at AS "createdAt"`,
   {replacements:{tenantId,customerId,sourceStoreId:input.sourceStoreId,targetStoreId:input.targetStoreId,points:input.points,value:source.value_minor,key:input.idempotencyKey,fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  const transfer=transferRows[0];let remaining=points,sequence=0;
  for(const lot of lots){
   if(remaining===0n)break;
   const take=BigInt(lot.remaining_points)<remaining?BigInt(lot.remaining_points):remaining;
   const changed=await sequelize.query<any>(`UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-:take
    WHERE tenant_id=:tenantId AND id=:lotId AND remaining_points>=:take RETURNING id`,
    {replacements:{tenantId,lotId:lot.id,take:take.toString()},type:QueryTypes.SELECT,transaction:tx});
   if(!changed.length)throw fail("LOYALTY_TRANSFER_LOT_CHANGED",409);
   const out=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger(tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note,actor_user_id)
    VALUES(:tenantId,:storeId,:accountId,:customerId,'transfer_out',:delta,'loyalty_transfer',:transferId,:key,'Cross-store points transfer out',:userId) RETURNING id`,
    {replacements:{tenantId,storeId:input.sourceStoreId,accountId:sourceAccount.id,customerId,delta:(-take).toString(),transferId:transfer.id,key:`loyalty-transfer:${transfer.id}:out:${sequence}`,userId},type:QueryTypes.SELECT,transaction:tx});
   const into=await sequelize.query<any>(`INSERT INTO commerce.loyalty_ledger(tenant_id,store_id,account_id,customer_id,entry_type,points_delta,reference_type,reference_id,idempotency_key,note,actor_user_id)
    VALUES(:tenantId,:storeId,:accountId,:customerId,'transfer_in',:delta,'loyalty_transfer',:transferId,:key,'Cross-store points transfer in',:userId) RETURNING id`,
    {replacements:{tenantId,storeId:input.targetStoreId,accountId:targetAccount.id,customerId,delta:take.toString(),transferId:transfer.id,key:`loyalty-transfer:${transfer.id}:in:${sequence}`,userId},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`INSERT INTO commerce.loyalty_point_lots(tenant_id,store_id,account_id,customer_id,source_ledger_id,original_points,remaining_points,expires_at)
    VALUES(:tenantId,:storeId,:accountId,:customerId,:ledgerId,:points,:points,:expiresAt)`,
    {replacements:{tenantId,storeId:input.targetStoreId,accountId:targetAccount.id,customerId,ledgerId:into[0].id,points:take.toString(),expiresAt:lot.expires_at},transaction:tx});
   remaining-=take;sequence++;
  }
  if(remaining!==0n)throw fail("LOYALTY_TRANSFER_ALLOCATION_INCOMPLETE",409);
  const debit=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance-:points,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:accountId AND points_balance>=:points RETURNING points_balance::text`,
   {replacements:{tenantId,accountId:sourceAccount.id,points:input.points},type:QueryTypes.SELECT,transaction:tx});
  const credit=await sequelize.query<any>(`UPDATE commerce.loyalty_accounts SET points_balance=points_balance+:points,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:accountId RETURNING points_balance::text`,
   {replacements:{tenantId,accountId:targetAccount.id,points:input.points},type:QueryTypes.SELECT,transaction:tx});
  if(!debit.length||!credit.length)throw fail("LOYALTY_TRANSFER_ACCOUNT_UPDATE_FAILED",409);
  return {...transfer,sourceBalancePoints:debit[0].points_balance,targetBalancePoints:credit[0].points_balance,replayed:false,sourceLotsConsumed:sequence};
 });
}
