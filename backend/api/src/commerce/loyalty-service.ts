import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode})};
type LoyaltyProgram={enabled:boolean;earn_points_per_10000_minor:number;point_value_minor:number;min_redeem_points:number;max_redemption_bps:number;expiry_days:number};
const DEFAULT_PROGRAM:LoyaltyProgram={enabled:false,earn_points_per_10000_minor:1,point_value_minor:1,min_redeem_points:100,max_redemption_bps:2000,expiry_days:365};
function tierFor(points:number){return points>=10000?"platinum":points>=5000?"gold":points>=1000?"silver":"bronze";}

export async function getStoreLoyaltyProgram(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,enabled,earn_points_per_10000_minor AS \"earnPointsPer10000Minor\",point_value_minor AS \"pointValueMinor\",min_redeem_points AS \"minRedeemPoints\",max_redemption_bps AS \"maxRedemptionBps\",expiry_days AS \"expiryDays\" FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId",
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0]??{...DEFAULT_PROGRAM,earnPointsPer10000Minor:1,pointValueMinor:1,minRedeemPoints:100,maxRedemptionBps:2000,expiryDays:365};
 });
}

export async function upsertStoreLoyaltyProgram(tenantId:string,storeId:string,actorId:string,input:{
 enabled:boolean;earnPointsPer10000Minor:number;pointValueMinor:number;minRedeemPoints:number;maxRedemptionBps:number;expiryDays:number;
}){
 if(!Number.isInteger(input.earnPointsPer10000Minor)||input.earnPointsPer10000Minor<0||input.earnPointsPer10000Minor>1000||
  !Number.isInteger(input.pointValueMinor)||input.pointValueMinor<1||input.pointValueMinor>10000||
  !Number.isInteger(input.minRedeemPoints)||input.minRedeemPoints<1||
  !Number.isInteger(input.maxRedemptionBps)||input.maxRedemptionBps<1||input.maxRedemptionBps>10000||
  !Number.isInteger(input.expiryDays)||input.expiryDays<1||input.expiryDays>3650)fail("INVALID_LOYALTY_PROGRAM",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO commerce.loyalty_programs
   (tenant_id,store_id,enabled,earn_points_per_10000_minor,point_value_minor,min_redeem_points,max_redemption_bps,expiry_days,updated_by)
   VALUES(:tenantId,:storeId,:enabled,:earn,:value,:minimum,:maxBps,:expiry,:actor)
   ON CONFLICT(tenant_id,store_id) DO UPDATE SET enabled=EXCLUDED.enabled,
    earn_points_per_10000_minor=EXCLUDED.earn_points_per_10000_minor,point_value_minor=EXCLUDED.point_value_minor,
    min_redeem_points=EXCLUDED.min_redeem_points,max_redemption_bps=EXCLUDED.max_redemption_bps,
    expiry_days=EXCLUDED.expiry_days,updated_by=EXCLUDED.updated_by,updated_at=now()
   RETURNING id,enabled,earn_points_per_10000_minor AS "earnPointsPer10000Minor",point_value_minor AS "pointValueMinor",
    min_redeem_points AS "minRedeemPoints",max_redemption_bps AS "maxRedemptionBps",expiry_days AS "expiryDays"`,
   {replacements:{tenantId,storeId,enabled:input.enabled,earn:input.earnPointsPer10000Minor,value:input.pointValueMinor,
    minimum:input.minRedeemPoints,maxBps:input.maxRedemptionBps,expiry:input.expiryDays,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}

export async function getCustomerLoyaltyAccount(tenantId:string,userId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const customers=await sequelize.query<any>("SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId",
   {replacements:{tenantId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!customers.length)fail("CUSTOMER_ACCOUNT_NOT_FOUND",404);
  const rows=await sequelize.query<any>(`SELECT id,balance_points::text AS "balancePoints",
   lifetime_earned_points::text AS "lifetimeEarnedPoints",tier_code AS "tierCode"
   FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId`,
   {replacements:{tenantId,storeId,customerId:customers[0].id},type:QueryTypes.SELECT,transaction:tx});
  const transactions=rows.length?await sequelize.query<any>(`SELECT transaction_type AS type,points_delta::text AS "pointsDelta",
   amount_minor::text AS "amountMinor",note,created_at AS "createdAt"
   FROM commerce.loyalty_transactions WHERE tenant_id=:tenantId AND account_id=:accountId
   ORDER BY created_at DESC LIMIT 50`,
   {replacements:{tenantId,accountId:rows[0].id},type:QueryTypes.SELECT,transaction:tx}):[];
  const program=await sequelize.query<any>("SELECT enabled,point_value_minor AS \"pointValueMinor\",min_redeem_points AS \"minRedeemPoints\",max_redemption_bps AS \"maxRedemptionBps\" FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId",
   {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx});
  return {account:rows[0]??{balancePoints:"0",lifetimeEarnedPoints:"0",tierCode:"bronze"},program:program[0]??{enabled:false},transactions};
 });
}

export async function quoteLoyaltyRedemption(tenantId:string,storeId:string,customerId:string,requestedPoints:number,eligibleSubtotalMinor:string){
 if(!Number.isInteger(requestedPoints)||requestedPoints<0)fail("INVALID_LOYALTY_POINTS",400);
 if(requestedPoints===0)return {points:0,discountMinor:"0",program:null};
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT p.enabled,p.point_value_minor,p.min_redeem_points,
  p.max_redemption_bps,a.balance_points
  FROM commerce.loyalty_programs p LEFT JOIN commerce.loyalty_accounts a
   ON a.tenant_id=p.tenant_id AND a.store_id=p.store_id AND a.customer_id=:customerId
  WHERE p.tenant_id=:tenantId AND p.store_id=:storeId`,
  {replacements:{tenantId,storeId,customerId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length||!rows[0].enabled)fail("LOYALTY_PROGRAM_NOT_ENABLED");
 const p=rows[0];
 if(requestedPoints<Number(p.min_redeem_points))fail("LOYALTY_MINIMUM_REDEMPTION_NOT_MET");
 if(BigInt(p.balance_points??0)<BigInt(requestedPoints))fail("INSUFFICIENT_LOYALTY_POINTS");
 const discount=BigInt(requestedPoints)*BigInt(p.point_value_minor);
 const maximum=BigInt(eligibleSubtotalMinor)*BigInt(p.max_redemption_bps)/10000n;
 if(discount>maximum)fail("LOYALTY_REDEMPTION_LIMIT_EXCEEDED");
 return {points:requestedPoints,discountMinor:discount.toString(),program:p};
}

export async function consumeLoyaltyPointsInTransaction(tenantId:string,tx:any,input:{
 storeId:string;customerId:string;orderId:string;points:number;discountMinor:string;pointValueMinor:number;eligibleSubtotalMinor:string;maxRedemptionBps:number;
}){
 if(input.points<=0)return;
 const programs=await sequelize.query<any>(`SELECT enabled,point_value_minor,min_redeem_points,max_redemption_bps FROM commerce.loyalty_programs
  WHERE tenant_id=:tenantId AND store_id=:storeId FOR SHARE`,
  {replacements:{tenantId,storeId:input.storeId},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length||!programs[0].enabled||Number(programs[0].point_value_minor)!==input.pointValueMinor||
  BigInt(input.points)*BigInt(input.pointValueMinor)!==BigInt(input.discountMinor)||Number(programs[0].min_redeem_points)>input.points||Number(programs[0].max_redemption_bps)!==input.maxRedemptionBps||BigInt(input.discountMinor)>BigInt(input.eligibleSubtotalMinor)*BigInt(input.maxRedemptionBps)/10000n)fail("LOYALTY_PROGRAM_CHANGED_DURING_CHECKOUT",409);
 const accounts=await sequelize.query<any>(`SELECT id,balance_points FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId:input.storeId,customerId:input.customerId},type:QueryTypes.SELECT,transaction:tx});
 if(!accounts.length||BigInt(accounts[0].balance_points)<BigInt(input.points))fail("INSUFFICIENT_LOYALTY_POINTS",409);
 const lots=await sequelize.query<any>(`SELECT id,remaining_points FROM commerce.loyalty_point_lots
  WHERE tenant_id=:tenantId AND account_id=:accountId AND remaining_points>0 AND expires_at>now()
  ORDER BY expires_at,created_at,id FOR UPDATE`,
  {replacements:{tenantId,accountId:accounts[0].id},type:QueryTypes.SELECT,transaction:tx});
 let remaining=input.points;
 for(const lot of lots){if(remaining<=0)break;const take=Math.min(remaining,Number(lot.remaining_points));
  await sequelize.query("UPDATE commerce.loyalty_point_lots SET remaining_points=remaining_points-:take WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:lot.id,take},transaction:tx});remaining-=take;}
 if(remaining>0)fail("LOYALTY_POINT_LOT_BALANCE_MISMATCH",409);
 const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_transactions
  (tenant_id,account_id,store_id,customer_id,order_id,transaction_type,points_delta,amount_minor,idempotency_key,note)
  VALUES(:tenantId,:accountId,:storeId,:customerId,:orderId,'redeem',:points,:amount,:key,'Points redeemed at checkout')
  ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId,accountId:accounts[0].id,storeId:input.storeId,customerId:input.customerId,orderId:input.orderId,
   points:-input.points,amount:input.discountMinor,key:"loyalty:redeem:"+input.orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!inserted.length)fail("LOYALTY_REDEMPTION_ALREADY_RECORDED",409);
 await sequelize.query("UPDATE commerce.loyalty_accounts SET balance_points=balance_points-:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
  {replacements:{tenantId,id:accounts[0].id,points:input.points},transaction:tx});
}

export async function awardLoyaltyPointsForCompletedOrder(tenantId:string,tx:any,orderId:string){
 const rows=await sequelize.query<any>(`SELECT o.id,o.store_id,o.customer_id,o.currency_code,o.subtotal_minor,o.discount_minor,o.status,o.payment_status
  FROM commerce.orders o WHERE o.tenant_id=:tenantId AND o.id=:orderId FOR UPDATE`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length||rows[0].status!=="completed"||rows[0].payment_status!=="paid")return {earnedPoints:0};
 const order=rows[0];
 const programs=await sequelize.query<any>("SELECT enabled,earn_points_per_10000_minor AS earn,expiry_days FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId",
  {replacements:{tenantId,storeId:order.store_id},type:QueryTypes.SELECT,transaction:tx});
 if(!programs.length||!programs[0].enabled||Number(programs[0].earn)<=0)return {earnedPoints:0};
 const eligible=BigInt(order.subtotal_minor)-BigInt(order.discount_minor);
 const points=Number(eligible*BigInt(programs[0].earn)/10000n);
 if(points<=0)return {earnedPoints:0};
 await sequelize.query(`INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id)
  VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING`,
  {replacements:{tenantId,storeId:order.store_id,customerId:order.customer_id},transaction:tx});
 const accounts=await sequelize.query<any>(`SELECT id,balance_points,lifetime_earned_points FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId:order.store_id,customerId:order.customer_id},type:QueryTypes.SELECT,transaction:tx});
 const account=accounts[0];
 const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_transactions
  (tenant_id,account_id,store_id,customer_id,order_id,transaction_type,points_delta,amount_minor,idempotency_key,note)
  VALUES(:tenantId,:accountId,:storeId,:customerId,:orderId,'earn',:points,:amount,:key,'Completed paid order reward')
  ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,
  {replacements:{tenantId,accountId:account.id,storeId:order.store_id,customerId:order.customer_id,orderId,
   points,amount:eligible.toString(),key:"loyalty:earn:"+orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!inserted.length)return {earnedPoints:0};
 const lifetime=Number(account.lifetime_earned_points)+points;
 await sequelize.query(`UPDATE commerce.loyalty_accounts SET balance_points=balance_points+:points,
  lifetime_earned_points=lifetime_earned_points+:points,tier_code=:tier,updated_at=now()
  WHERE tenant_id=:tenantId AND id=:id`,
  {replacements:{tenantId,id:account.id,points,tier:tierFor(lifetime)},transaction:tx});
 await sequelize.query(`INSERT INTO commerce.loyalty_point_lots(tenant_id,account_id,source_transaction_id,original_points,remaining_points,expires_at)
  VALUES(:tenantId,:accountId,:transactionId,:points,:points,now()+make_interval(days=>:days))`,
  {replacements:{tenantId,accountId:account.id,transactionId:inserted[0].id,points,days:Number(programs[0].expiry_days)},transaction:tx});
 return {earnedPoints:points,accountId:account.id};
}

export async function applyLoyaltyRefundAdjustments(tenantId:string,tx:any,orderId:string){
 const orders=await sequelize.query<any>(`SELECT id,store_id,customer_id,loyalty_points_redeemed,loyalty_discount_minor
  FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId FOR UPDATE`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 if(!orders.length)return;
 const order=orders[0];
 const accounts=await sequelize.query<any>(`SELECT id,balance_points FROM commerce.loyalty_accounts
  WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE`,
  {replacements:{tenantId,storeId:order.store_id,customerId:order.customer_id},type:QueryTypes.SELECT,transaction:tx});
 let account=accounts[0];
 if(Number(order.loyalty_points_redeemed)>0){
  if(!account){
   await sequelize.query("INSERT INTO commerce.loyalty_accounts(tenant_id,store_id,customer_id) VALUES(:tenantId,:storeId,:customerId) ON CONFLICT(tenant_id,store_id,customer_id) DO NOTHING",
    {replacements:{tenantId,storeId:order.store_id,customerId:order.customer_id},transaction:tx});
   const created=await sequelize.query<any>("SELECT id,balance_points FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND store_id=:storeId AND customer_id=:customerId FOR UPDATE",
    {replacements:{tenantId,storeId:order.store_id,customerId:order.customer_id},type:QueryTypes.SELECT,transaction:tx});account=created[0];
  }
  const restored=await sequelize.query<any>(`INSERT INTO commerce.loyalty_transactions
   (tenant_id,account_id,store_id,customer_id,order_id,transaction_type,points_delta,amount_minor,idempotency_key,note)
   VALUES(:tenantId,:accountId,:storeId,:customerId,:orderId,'refund_restore',:points,:amount,:key,'Full refund restored redeemed loyalty points')
   ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,
   {replacements:{tenantId,accountId:account.id,storeId:order.store_id,customerId:order.customer_id,orderId,
    points:Number(order.loyalty_points_redeemed),amount:String(order.loyalty_discount_minor),key:"loyalty:refund-restore:"+orderId},type:QueryTypes.SELECT,transaction:tx});
  if(restored.length){
   await sequelize.query("UPDATE commerce.loyalty_accounts SET balance_points=balance_points+:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:account.id,points:Number(order.loyalty_points_redeemed)},transaction:tx});
   const program=await sequelize.query<any>("SELECT expiry_days FROM commerce.loyalty_programs WHERE tenant_id=:tenantId AND store_id=:storeId",
    {replacements:{tenantId,storeId:order.store_id},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query(`INSERT INTO commerce.loyalty_point_lots(tenant_id,account_id,source_transaction_id,original_points,remaining_points,expires_at)
    VALUES(:tenantId,:accountId,:transactionId,:points,:points,now()+make_interval(days=>:days))`,
    {replacements:{tenantId,accountId:account.id,transactionId:restored[0].id,points:Number(order.loyalty_points_redeemed),days:Number(program[0]?.expiry_days??365)},transaction:tx});
  }
 }
 const earned=await sequelize.query<any>(`SELECT id,account_id,points_delta FROM commerce.loyalty_transactions
  WHERE tenant_id=:tenantId AND order_id=:orderId AND transaction_type='earn'`,
  {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 if(earned.length){
  const lots=await sequelize.query<any>(`SELECT id,remaining_points FROM commerce.loyalty_point_lots
   WHERE tenant_id=:tenantId AND source_transaction_id=:sourceId AND remaining_points>0 FOR UPDATE`,
   {replacements:{tenantId,sourceId:earned[0].id},type:QueryTypes.SELECT,transaction:tx});
  const remaining=lots.reduce((sum:number,lot:any)=>sum+Number(lot.remaining_points),0);
  if(remaining>0){
   for(const lot of lots)await sequelize.query("UPDATE commerce.loyalty_point_lots SET remaining_points=0 WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:lot.id},transaction:tx});
   const reversed=await sequelize.query<any>(`INSERT INTO commerce.loyalty_transactions
    (tenant_id,account_id,store_id,customer_id,order_id,transaction_type,points_delta,amount_minor,idempotency_key,note)
    VALUES(:tenantId,:accountId,:storeId,:customerId,:orderId,'refund_reversal',:points,0,:key,'Full refund reversed unspent earned points')
    ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,
    {replacements:{tenantId,accountId:earned[0].account_id,storeId:order.store_id,customerId:order.customer_id,orderId,
     points:-remaining,key:"loyalty:refund-reversal:"+orderId},type:QueryTypes.SELECT,transaction:tx});
   if(reversed.length)await sequelize.query("UPDATE commerce.loyalty_accounts SET balance_points=GREATEST(0,balance_points-:points),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:earned[0].account_id,points:remaining},transaction:tx});
  }
 }
}

export async function expireLoyaltyPoints(batchSize=100){
 const limit=Math.min(Math.max(Math.trunc(batchSize)||100,1),500);
 const tenants=await sequelize.query<any>("SELECT id FROM tenant.tenants WHERE status='active' ORDER BY id",{type:QueryTypes.SELECT});
 let expiredPoints=0;
 for(const tenant of tenants){
  const tenantExpired=await withTenantTransaction(tenant.id,async tx=>{
   let expired=0;
   const lots=await sequelize.query<any>(`SELECT id,account_id,remaining_points FROM commerce.loyalty_point_lots
    WHERE tenant_id=:tenantId AND remaining_points>0 AND expires_at<=now()
    ORDER BY expires_at,id LIMIT :limit FOR UPDATE SKIP LOCKED`,
    {replacements:{tenantId:tenant.id,limit},type:QueryTypes.SELECT,transaction:tx});
   for(const lot of lots){
    const points=Number(lot.remaining_points);
    await sequelize.query("UPDATE commerce.loyalty_point_lots SET remaining_points=0 WHERE tenant_id=:tenantId AND id=:id",
     {replacements:{tenantId:tenant.id,id:lot.id},transaction:tx});
    const account=await sequelize.query<any>("SELECT store_id,customer_id,balance_points FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",
     {replacements:{tenantId:tenant.id,id:lot.account_id},type:QueryTypes.SELECT,transaction:tx});
    if(!account.length)continue;
    const applied=Math.min(points,Number(account[0].balance_points));
    if(applied<=0)continue;
    const inserted=await sequelize.query<any>(`INSERT INTO commerce.loyalty_transactions
     (tenant_id,account_id,store_id,customer_id,transaction_type,points_delta,amount_minor,idempotency_key,note)
     SELECT :tenantId,id,:storeId,:customerId,'expire',:points,0,:key,'Loyalty points expired'
     FROM commerce.loyalty_accounts WHERE tenant_id=:tenantId AND id=:accountId
     ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,
     {replacements:{tenantId:tenant.id,accountId:lot.account_id,storeId:account[0].store_id,customerId:account[0].customer_id,
      points:-applied,key:"loyalty:expire:"+lot.id},type:QueryTypes.SELECT,transaction:tx});
    if(inserted.length)await sequelize.query("UPDATE commerce.loyalty_accounts SET balance_points=balance_points-:points,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
     {replacements:{tenantId:tenant.id,id:lot.account_id,points:applied},transaction:tx});
    expired+=applied;
   }
   return expired;
  });
  expiredPoints+=tenantExpired;
 }
 return {expiredPoints};
}
