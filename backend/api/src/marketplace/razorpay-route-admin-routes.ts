import {Router} from "express";
import {z} from "zod";
import {requireAuth,requireRecentMfa} from "../auth/middleware.js";
import {requirePlatformPermission} from "../platform/authorization.js";
import {configureRouteAccount,executeMarketplaceParentRefund,recoverMarketplaceDisputeSellerTransfers,requestMarketplaceSellerReserveRelease,approveMarketplaceSellerReserveRelease,reconcileMarketplaceSellerReserveRelease,rejectMarketplaceSellerReserveRelease} from "./razorpay-route-service.js";
import {reconcileMarketplaceRazorpayOrder} from "./razorpay-reconciliation-service.js";
import {runMarketplaceSagaRecovery} from "./service.js";
import {listLegacySagaReviewCandidates,recordLegacySagaReview} from "./legacy-saga-review-service.js";
import {sequelize} from "../db/index.js";
import {QueryTypes} from "sequelize";

export const marketplaceRouteAdminRouter=Router();
marketplaceRouteAdminRouter.use(requireAuth);

marketplaceRouteAdminRouter.get("/platform/marketplace/fx-settlement-reconciliation",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({settlementCurrencyCode:z.string().trim().length(3).default("INR"),localCurrencyCode:z.string().trim().length(3).optional(),status:z.enum(["balanced","balanced_pending_transfer","transfer_pending","transfer_failed","transfer_reversed","variance","missing_fx"]).optional(),tenantId:z.string().uuid().optional(),storeId:z.string().uuid().optional(),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(100000).default(0)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const replacements={settlement:p.data.settlementCurrencyCode.toUpperCase(),local:p.data.localCurrencyCode?.toUpperCase()??null,status:p.data.status??null,tenant:p.data.tenantId??null,store:p.data.storeId??null,limit:p.data.limit,offset:p.data.offset};
   const where="e.settlement_currency_code=:settlement AND (:local IS NULL OR e.local_currency_code=:local) AND (:status IS NULL OR e.status=:status) AND (:tenant IS NULL OR e.tenant_id=:tenant) AND (:store IS NULL OR e.store_id=:store)";
   const rows=await sequelize.query<any>("SELECT e.id,e.parent_order_id AS \"parentOrderId\",p.order_number AS \"parentOrderNumber\",e.parent_child_id AS \"parentChildId\",e.tenant_id AS \"tenantId\",e.store_id AS \"storeId\",c.store_name AS \"storeName\",e.provider_payment_id AS \"providerPaymentId\",e.provider_payment_amount_minor::text AS \"providerPaymentAmountMinor\",e.provider_payment_currency_code AS \"providerPaymentCurrencyCode\",e.local_currency_code AS \"localCurrencyCode\",e.settlement_currency_code AS \"settlementCurrencyCode\",e.local_gross_amount_minor::text AS \"localGrossMinor\",e.settlement_gross_amount_minor::text AS \"settlementGrossMinor\",e.calculated_settlement_amount_minor::text AS \"calculatedSettlementMinor\",e.fx_variance_minor::text AS \"fxVarianceMinor\",e.payment_total_variance_minor::text AS \"paymentTotalVarianceMinor\",e.allocation_variance_minor::text AS \"allocationVarianceMinor\",e.commission_amount_minor::text AS \"commissionMinor\",e.recovery_offset_minor::text AS \"recoveryOffsetMinor\",e.reserve_amount_minor::text AS \"reserveAmountMinor\",e.expected_transfer_amount_minor::text AS \"expectedTransferMinor\",e.actual_transfer_amount_minor::text AS \"actualTransferMinor\",e.actual_transfer_variance_minor::text AS \"actualTransferVarianceMinor\",e.provider_transfer_id AS \"providerTransferId\",e.provider_transfer_status AS \"providerTransferStatus\",e.fx_rate::text AS \"fxRate\",e.fx_source AS \"fxSource\",e.status,e.updated_at AS \"updatedAt\",COUNT(*) OVER()::int AS \"totalCount\" FROM marketplace.parent_payment_fx_reconciliations e JOIN marketplace.parent_orders p ON p.id=e.parent_order_id AND p.user_id=e.user_id JOIN marketplace.parent_order_children c ON c.id=e.parent_child_id AND c.user_id=e.user_id WHERE "+where+" ORDER BY CASE e.status WHEN 'variance' THEN 0 WHEN 'missing_fx' THEN 1 WHEN 'transfer_failed' THEN 2 WHEN 'transfer_reversed' THEN 3 WHEN 'transfer_pending' THEN 4 WHEN 'balanced_pending_transfer' THEN 5 ELSE 6 END,e.updated_at DESC LIMIT :limit OFFSET :offset",
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   const summary=await sequelize.query<any>("SELECT status,count(*)::int AS \"count\",COALESCE(sum(abs(fx_variance_minor)),0)::text AS \"fxVarianceMinor\",COALESCE(sum(abs(payment_total_variance_minor)),0)::text AS \"paymentVarianceMinor\",COALESCE(sum(abs(allocation_variance_minor)),0)::text AS \"allocationVarianceMinor\",COALESCE(sum(abs(actual_transfer_variance_minor)),0)::text AS \"transferVarianceMinor\" FROM marketplace.parent_payment_fx_reconciliations e WHERE "+where+" GROUP BY status ORDER BY status",
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   const total=Number(rows[0]?.totalCount??0);
   return {items:rows.map(({totalCount,...row})=>row),summary,page:{limit:p.data.limit,offset:p.data.offset,total,hasMore:p.data.offset+p.data.limit<total}};
  });
  return res.json({data});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/fx-provider-health",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({windowHours:z.coerce.number().int().min(1).max(720).default(168),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const replacements={windowHours:p.data.windowHours,limit:p.data.limit};
   const summary=await sequelize.query<any>(`WITH recent AS (
    SELECT base_currency_code AS "baseCurrencyCode",quote_currency_code AS "quoteCurrencyCode",provider_source AS "providerSource",
     status,latency_ms AS "latencyMs",quote_as_of AS "quoteAsOf",failure_code AS "failureCode",observed_at AS "observedAt",
     row_number() OVER(PARTITION BY base_currency_code,quote_currency_code ORDER BY observed_at DESC,id DESC) AS latest_rank
    FROM marketplace.fx_provider_observations
    WHERE observed_at>=now()-make_interval(hours=>:windowHours)
   )
   SELECT "baseCurrencyCode","quoteCurrencyCode","providerSource",count(*)::int AS "attemptCount",
    count(*) FILTER(WHERE status='success')::int AS "successCount",count(*) FILTER(WHERE status='failure')::int AS "failureCount",
    round(100.0*count(*) FILTER(WHERE status='success')/NULLIF(count(*),0),2) AS "successRatePercent",
    round(avg("latencyMs") FILTER(WHERE status='success'))::int AS "averageLatencyMs",
    max("latencyMs") FILTER(WHERE status='success') AS "maxLatencyMs",
    max("observedAt") FILTER(WHERE status='success') AS "lastSuccessAt",
    max("observedAt") FILTER(WHERE status='failure') AS "lastFailureAt",
    max("quoteAsOf") FILTER(WHERE status='success') AS "latestQuoteAsOf",
    max(status) FILTER(WHERE latest_rank=1) AS "latestStatus",
    max("failureCode") FILTER(WHERE latest_rank=1) AS "latestFailureCode"
   FROM recent GROUP BY "baseCurrencyCode","quoteCurrencyCode","providerSource" ORDER BY max("observedAt") DESC`,
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   const events=await sequelize.query<any>(`SELECT base_currency_code AS "baseCurrencyCode",quote_currency_code AS "quoteCurrencyCode",
    provider_source AS "providerSource",status,latency_ms AS "latencyMs",quote_as_of AS "quoteAsOf",failure_code AS "failureCode",observed_at AS "observedAt"
    FROM marketplace.fx_provider_observations WHERE observed_at>=now()-make_interval(hours=>:windowHours)
    ORDER BY observed_at DESC,id DESC LIMIT :limit`,
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   return {windowHours:p.data.windowHours,summary,events};
  });
  return res.json({data});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/commission-ledger",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({settlementCurrencyCode:z.string().trim().length(3).default("INR"),localCurrencyCode:z.string().trim().length(3).optional(),tenantId:z.string().uuid().optional(),storeId:z.string().uuid().optional(),from:z.string().datetime().optional(),to:z.string().datetime().optional(),search:z.string().trim().max(120).optional(),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(100000).default(0)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const settlement=p.data.settlementCurrencyCode.toUpperCase(),local=p.data.localCurrencyCode?.toUpperCase()??null,pattern=p.data.search?("%"+p.data.search+"%"):null;
   const filters="e.settlement_currency_code=:settlement AND (:local IS NULL OR e.local_currency_code=:local) AND (:tenant IS NULL OR e.tenant_id=:tenant) AND (:store IS NULL OR e.store_id=:store) AND (:fromDate IS NULL OR e.created_at>=:fromDate) AND (:toDate IS NULL OR e.created_at<=:toDate) AND (:pattern IS NULL OR p.order_number ILIKE :pattern OR c.store_name ILIKE :pattern OR e.provider_payment_id ILIKE :pattern)";
   const replacements={settlement,local,tenant:p.data.tenantId??null,store:p.data.storeId??null,fromDate:p.data.from??null,toDate:p.data.to??null,pattern,limit:p.data.limit,offset:p.data.offset};
   const rows=await sequelize.query<any>("SELECT e.id,e.parent_order_id AS \"parentOrderId\",p.order_number AS \"parentOrderNumber\",e.parent_child_id AS \"parentChildId\",e.tenant_id AS \"tenantId\",e.store_id AS \"storeId\",c.store_name AS \"storeName\",e.provider_code AS \"providerCode\",e.provider_payment_id AS \"providerPaymentId\",e.local_currency_code AS \"localCurrencyCode\",e.settlement_currency_code AS \"settlementCurrencyCode\",e.local_gross_amount_minor::text AS \"localGrossMinor\",e.settlement_gross_amount_minor::text AS \"settlementGrossMinor\",e.commission_settlement_amount_minor::text AS \"commissionSettlementMinor\",e.commission_local_amount_minor::text AS \"commissionLocalMinor\",e.recovery_offset_minor::text AS \"recoveryOffsetMinor\",e.reserve_amount_minor::text AS \"reserveAmountMinor\",e.seller_transfer_amount_minor::text AS \"sellerTransferMinor\",e.fx_rate::text AS \"fxRate\",e.fx_source AS \"fxSource\",e.created_at AS \"createdAt\",COUNT(*) OVER()::int AS \"totalCount\" FROM marketplace.platform_commission_entries e JOIN marketplace.parent_orders p ON p.id=e.parent_order_id AND p.user_id=e.user_id JOIN marketplace.parent_order_children c ON c.id=e.parent_child_id AND c.user_id=e.user_id WHERE "+filters+" ORDER BY e.created_at DESC,e.id LIMIT :limit OFFSET :offset",
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   const bySettlement=await sequelize.query<any>("SELECT settlement_currency_code AS \"currencyCode\",count(*)::int AS \"entryCount\",COALESCE(sum(settlement_gross_amount_minor),0)::text AS \"grossMinor\",COALESCE(sum(commission_settlement_amount_minor),0)::text AS \"commissionMinor\",COALESCE(sum(recovery_offset_minor),0)::text AS \"recoveryOffsetMinor\",COALESCE(sum(reserve_amount_minor),0)::text AS \"reserveMinor\",COALESCE(sum(seller_transfer_amount_minor),0)::text AS \"sellerTransferMinor\" FROM marketplace.platform_commission_entries e WHERE "+filters.replaceAll("p.order_number ILIKE :pattern OR c.store_name ILIKE :pattern OR ","")+" GROUP BY settlement_currency_code ORDER BY settlement_currency_code",
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   const byLocal=await sequelize.query<any>("SELECT local_currency_code AS \"currencyCode\",count(*)::int AS \"entryCount\",COALESCE(sum(commission_local_amount_minor),0)::text AS \"commissionMinor\" FROM marketplace.platform_commission_entries e WHERE e.settlement_currency_code=:settlement AND (:local IS NULL OR e.local_currency_code=:local) AND (:tenant IS NULL OR e.tenant_id=:tenant) AND (:store IS NULL OR e.store_id=:store) AND (:fromDate IS NULL OR e.created_at>=:fromDate) AND (:toDate IS NULL OR e.created_at<=:toDate) GROUP BY local_currency_code ORDER BY local_currency_code",
    {replacements,type:QueryTypes.SELECT,transaction:tx});
   const total=Number(rows[0]?.totalCount??0);
   return {items:rows.map(({totalCount,...row})=>row),summaryBySettlement:bySettlement,summaryByLocal:byLocal,page:{limit:p.data.limit,offset:p.data.offset,total,hasMore:p.data.offset+p.data.limit<total}};
  });
  return res.json({data});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserve-policy",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({currencyCode:z.string().trim().length(3).default("INR")}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const rows=await sequelize.query<any>("SELECT currency_code AS \"currencyCode\",enabled,reserve_bps AS \"reserveBps\",hold_days AS \"holdDays\",policy_version AS \"policyVersion\",updated_at AS \"updatedAt\",updated_by AS \"updatedBy\" FROM marketplace.platform_seller_reserve_policies WHERE currency_code=:currency",{replacements:{currency:p.data.currencyCode.toUpperCase()},type:QueryTypes.SELECT,transaction:tx});
   return rows[0]??{currencyCode:p.data.currencyCode.toUpperCase(),enabled:false,reserveBps:0,holdDays:30,policyVersion:0,updatedAt:null,updatedBy:null};
  });
  return res.json({data});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.put("/platform/marketplace/seller-reserve-policy",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{
  const p=z.object({currencyCode:z.string().trim().length(3),enabled:z.boolean(),reserveBps:z.number().int().min(0).max(5000),holdDays:z.number().int().min(1).max(365)}).strict().refine(v=>!v.enabled||v.reserveBps>0,{message:"Enabled reserve policy requires a positive rate"}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const currency=p.data.currencyCode.toUpperCase();
   await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"marketplace-seller-reserve-policy:"+currency},transaction:tx});
   const prior=await sequelize.query<any>("SELECT currency_code AS \"currencyCode\",enabled,reserve_bps AS \"reserveBps\",hold_days AS \"holdDays\",policy_version AS \"policyVersion\" FROM marketplace.platform_seller_reserve_policies WHERE currency_code=:currency FOR UPDATE",{replacements:{currency},type:QueryTypes.SELECT,transaction:tx});
   const version=Number(prior[0]?.policyVersion??0)+1;
   const rows=await sequelize.query<any>("INSERT INTO marketplace.platform_seller_reserve_policies(currency_code,enabled,reserve_bps,hold_days,policy_version,updated_by,updated_at) VALUES(:currency,:enabled,:reserveBps,:holdDays,:version,:actor,now()) ON CONFLICT(currency_code) DO UPDATE SET enabled=EXCLUDED.enabled,reserve_bps=EXCLUDED.reserve_bps,hold_days=EXCLUDED.hold_days,policy_version=EXCLUDED.policy_version,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING currency_code AS \"currencyCode\",enabled,reserve_bps AS \"reserveBps\",hold_days AS \"holdDays\",policy_version AS \"policyVersion\",updated_at AS \"updatedAt\",updated_by AS \"updatedBy\"",
    {replacements:{currency,enabled:p.data.enabled,reserveBps:p.data.enabled?p.data.reserveBps:0,holdDays:p.data.holdDays,version,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx});
   await sequelize.query("INSERT INTO marketplace.platform_seller_reserve_policy_events(currency_code,actor_user_id,event_key,event_type,previous_policy,new_policy) VALUES(:currency,:actor,:eventKey,'policy_updated',CAST(:previous AS jsonb),CAST(:next AS jsonb))",
    {replacements:{currency,actor:req.auth!.userId,eventKey:"seller-reserve-policy:"+currency+":"+version,previous:JSON.stringify(prior[0]??null),next:JSON.stringify(rows[0])},transaction:tx});
   return rows[0];
  });
  return res.json({data});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserves",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["all","reserved","held","released"]).default("all"),currencyCode:z.string().trim().length(3).default("INR"),search:z.string().trim().max(120).optional(),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(100000).default(0)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const pattern=p.data.search?("%"+p.data.search+"%"):null,currency=p.data.currencyCode.toUpperCase();
   const rows=await sequelize.query<any>("SELECT r.id,r.parent_order_id AS \"parentOrderId\",p.order_number AS \"parentOrderNumber\",r.user_id AS \"userId\",r.tenant_id AS \"tenantId\",r.store_id AS \"storeId\",c.store_name AS \"storeName\",r.currency_code AS \"currencyCode\",r.gross_amount_minor::text AS \"grossAmountMinor\",r.commission_amount_minor::text AS \"commissionAmountMinor\",r.recovery_offset_minor::text AS \"recoveryOffsetMinor\",r.reserve_bps AS \"reserveBps\",r.reserve_amount_minor::text AS \"reserveAmountMinor\",r.released_amount_minor::text AS \"releasedAmountMinor\",r.pending_release_amount_minor::text AS \"pendingReleaseAmountMinor\",(r.reserve_amount_minor-r.released_amount_minor-r.pending_release_amount_minor)::text AS \"availableReleaseAmountMinor\",r.payout_amount_minor::text AS \"payoutAmountMinor\",r.policy_version AS \"policyVersion\",r.hold_days AS \"holdDays\",r.hold_until AS \"holdUntil\",r.status,r.created_at AS \"createdAt\",r.released_at AS \"releasedAt\",r.release_reason AS \"releaseReason\",rel.id AS \"releaseRequestId\",rel.status AS \"releaseStatus\",rel.provider_transfer_id AS \"releaseProviderTransferId\",rel.failure_code AS \"releaseFailureCode\",rel.amount_minor::text AS \"releaseAmountMinor\",rel.reserve_amount_minor::text AS \"releaseReserveAmountMinor\",rel.recovery_offset_minor::text AS \"releaseRecoveryOffsetMinor\",hold_j.id AS \"holdJournalId\",release_j.id AS \"releaseJournalId\",(r.status='held' AND r.hold_until<=now() AND r.reserve_amount_minor>r.released_amount_minor+r.pending_release_amount_minor) AS \"releaseEligible\",COUNT(*) OVER()::int AS \"totalCount\" FROM marketplace.parent_payment_seller_reserves r JOIN marketplace.parent_orders p ON p.id=r.parent_order_id AND p.user_id=r.user_id LEFT JOIN marketplace.parent_order_children c ON c.id=r.parent_child_id AND c.user_id=r.user_id LEFT JOIN LATERAL (SELECT x.* FROM marketplace.parent_payment_seller_reserve_releases x WHERE x.reserve_id=r.id ORDER BY x.created_at DESC LIMIT 1) rel ON true LEFT JOIN platform.ledger_journals hold_j ON hold_j.source_type='marketplace_seller_reserve_hold' AND hold_j.source_id=r.id AND hold_j.tenant_id=r.tenant_id LEFT JOIN platform.ledger_journals release_j ON release_j.source_type='marketplace_seller_reserve_release' AND release_j.source_id=rel.id AND release_j.tenant_id=r.tenant_id WHERE r.currency_code=:currency AND (:status='all' OR r.status=:status) AND (:pattern IS NULL OR p.order_number ILIKE :pattern OR r.store_id::text ILIKE :pattern OR c.store_name ILIKE :pattern) ORDER BY r.created_at DESC,r.id LIMIT :limit OFFSET :offset",
    {replacements:{currency,status:p.data.status,pattern,limit:p.data.limit,offset:p.data.offset},type:QueryTypes.SELECT,transaction:tx});
   const summary=await sequelize.query<any>("SELECT count(*)::int total,count(*) FILTER(WHERE status='reserved')::int \"reservedCount\",count(*) FILTER(WHERE status='held')::int \"heldCount\",count(*) FILTER(WHERE status='released')::int \"releasedCount\",COALESCE(sum(reserve_amount_minor) FILTER(WHERE status='reserved'),0)::text \"reservedMinor\",COALESCE(sum(reserve_amount_minor-released_amount_minor) FILTER(WHERE status='held'),0)::text \"heldMinor\",COALESCE(sum(released_amount_minor),0)::text \"releasedMinor\",COALESCE(sum(pending_release_amount_minor),0)::text \"pendingReleaseMinor\",COALESCE(sum(reserve_amount_minor-released_amount_minor-pending_release_amount_minor) FILTER(WHERE status='held'),0)::text \"availableReleaseMinor\",(SELECT count(*)::int FROM marketplace.seller_reserve_journal_exceptions e JOIN marketplace.parent_payment_seller_reserves er ON er.id=e.reserve_id AND er.tenant_id=e.tenant_id WHERE er.currency_code=:currency) AS \"accountingExceptionCount\" FROM marketplace.parent_payment_seller_reserves WHERE currency_code=:currency",{replacements:{currency},type:QueryTypes.SELECT,transaction:tx});
   const accountingExceptions=await sequelize.query<any>(`SELECT e.id,e.tenant_id AS "tenantId",e.reserve_id AS "reserveId",e.release_request_id AS "releaseRequestId",e.exception_code AS "exceptionCode",e.detail,e.created_at AS "createdAt",p.order_number AS "parentOrderNumber",r.store_id AS "storeId",c.store_name AS "storeName",r.currency_code AS "currencyCode",r.reserve_amount_minor::text AS "reserveAmountMinor",r.released_amount_minor::text AS "releasedAmountMinor"
    FROM marketplace.seller_reserve_journal_exceptions e
    JOIN marketplace.parent_payment_seller_reserves r ON r.id=e.reserve_id AND r.tenant_id=e.tenant_id
    JOIN marketplace.parent_orders p ON p.id=r.parent_order_id AND p.user_id=r.user_id
    LEFT JOIN marketplace.parent_order_children c ON c.id=r.parent_child_id AND c.user_id=r.user_id
    WHERE r.currency_code=:currency ORDER BY e.created_at DESC,e.id LIMIT 100`,
    {replacements:{currency},type:QueryTypes.SELECT,transaction:tx});
   const total=Number(rows[0]?.totalCount??0);
   return {items:rows.map(({totalCount,...row})=>row),summary:summary[0],accountingExceptions,page:{limit:p.data.limit,offset:p.data.offset,total,hasMore:p.data.offset+p.data.limit<total}};
  });
  return res.json({data});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.post("/platform/marketplace/seller-reserves/:reserveId/release-requests",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.reserveId),p=z.object({reason:z.string().trim().min(20).max(1000),releaseAmountMinor:z.string().regex(/^[1-9][0-9]{0,17}$/).optional(),idempotencyKey:z.string().trim().min(8).max(180).optional()}).strict().safeParse(req.body);if(!id.success||!p.success||p.success&&p.data.releaseAmountMinor&&!p.data.idempotencyKey)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.status(201).json({data:await requestMarketplaceSellerReserveRelease(req.auth!.userId,id.data,p.data.reason,p.data.releaseAmountMinor,p.data.idempotencyKey)});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/seller-reserve-releases/:releaseId/reject",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.releaseId),p=z.object({reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await rejectMarketplaceSellerReserveRelease(req.auth!.userId,id.data,p.data.reason)});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/seller-reserve-releases/:releaseId/approve",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.releaseId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.status(202).json({data:await approveMarketplaceSellerReserveRelease(req.auth!.userId,id.data)});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/seller-reserve-releases/:releaseId/reconcile",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.releaseId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await reconcileMarketplaceSellerReserveRelease(req.auth!.userId,id.data)});}catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/orders",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["all","preparing","placed","failed"]).default("all"),
   search:z.string().trim().max(120).optional(),limit:z.coerce.number().int().min(1).max(100).default(25),
   offset:z.coerce.number().int().min(0).max(100000).default(0)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const replacements={status:p.data.status,search:p.data.search??null,
    pattern:p.data.search?`%${p.data.search}%`:null,limit:p.data.limit,offset:p.data.offset};
   const rows=await sequelize.query<any>(`SELECT p.id,p.order_number AS "orderNumber",p.user_id AS "userId",
    p.status,p.payment_method AS "paymentMethod",p.fulfilment_method AS "fulfilmentMethod",
    p.currency_code AS "currencyCode",p.total_minor::text AS "totalMinor",p.child_count AS "childCount",
    p.failure_code AS "failureCode",p.compensation_required AS "compensationRequired",
    p.placed_at AS "placedAt",p.created_at AS "createdAt",p.updated_at AS "updatedAt",
    COALESCE(ch.items,'[]'::jsonb) AS children,COALESCE(st.items,'[]'::jsonb) AS "sagaSteps",
    COALESCE(ev.items,'[]'::jsonb) AS "recentEvents",COUNT(*) OVER()::int AS "totalCount"
   FROM marketplace.parent_orders p
   LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('tenantSlug',c.tenant_slug,'storeName',c.store_name,
    'tenantId',c.tenant_id,'storeId',c.store_id,'orderId',c.order_id,'amountMinor',c.amount_minor::text,
    'currencyCode',c.currency_code,'sequenceNumber',c.sequence_number) ORDER BY c.sequence_number) items
    FROM marketplace.parent_order_children c WHERE c.parent_order_id=p.id AND c.user_id=p.user_id) ch ON true
   LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('sequenceNumber',s.sequence_number,'tenantSlug',s.tenant_slug,
    'storeName',s.store_name,'status',s.status,'attempts',s.attempts,'orderId',s.order_id,
    'nextAttemptAt',s.next_attempt_at,'leaseExpiresAt',s.lease_expires_at,'lastError',s.last_error)
    ORDER BY s.sequence_number) items FROM marketplace.parent_order_saga_steps s
    WHERE s.parent_order_id=p.id AND s.user_id=p.user_id) st ON true
   LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('eventType',e.event_type,'metadata',e.metadata,
    'occurredAt',e.occurred_at) ORDER BY e.occurred_at DESC) items FROM
    (SELECT event_type,metadata,occurred_at FROM marketplace.parent_order_events
     WHERE parent_order_id=p.id AND user_id=p.user_id ORDER BY occurred_at DESC LIMIT 12)e) ev ON true
   WHERE (:status='all' OR p.status=:status)
    AND (:search IS NULL OR p.order_number ILIKE :pattern OR p.id::text ILIKE :pattern OR p.user_id::text ILIKE :pattern
     OR EXISTS(SELECT 1 FROM marketplace.parent_order_children c WHERE c.parent_order_id=p.id
      AND c.user_id=p.user_id AND (c.tenant_slug ILIKE :pattern OR c.store_name ILIKE :pattern OR c.order_id::text ILIKE :pattern)))
   ORDER BY p.created_at DESC,p.id DESC LIMIT :limit OFFSET :offset`,
   {replacements,type:QueryTypes.SELECT,transaction:tx});
   const total=Number(rows[0]?.totalCount??0);
   const summary=await sequelize.query<any>(`SELECT count(*)::int total,
    count(*) FILTER(WHERE status='preparing')::int preparing,
    count(*) FILTER(WHERE status='placed')::int placed,
    count(*) FILTER(WHERE status='failed')::int failed,
    count(*) FILTER(WHERE compensation_required)::int "compensationRequired"
    FROM marketplace.parent_orders`,{type:QueryTypes.SELECT,transaction:tx});
   return {items:rows.map(({totalCount,...row})=>row),page:{limit:p.data.limit,offset:p.data.offset,
    total,hasMore:p.data.offset+p.data.limit<total},summary:summary[0]};
  });
  return res.json({data});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/dispute-recoveries",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["all","creating","outcome_unknown","pending","confirmed","seller_receivable","attention_required","resolved"]).default("all"),
   search:z.string().trim().max(120).optional(),limit:z.coerce.number().int().min(1).max(100).default(50),offset:z.coerce.number().int().min(0).max(100000).default(0)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const pattern=p.data.search?("%"+p.data.search+"%"):null;
   const rows=await sequelize.query<any>(`SELECT r.id,r.parent_dispute_id AS "parentDisputeId",r.parent_order_id AS "parentOrderId",
    p.order_number AS "parentOrderNumber",r.user_id AS "userId",r.tenant_id AS "tenantId",r.store_id AS "storeId",
    c.store_name AS "storeName",d.provider_code AS "providerCode",d.provider_dispute_id AS "providerDisputeId",
    r.dispute_amount_minor::text AS "disputeAmountMinor",r.reversal_amount_minor::text AS "reversalAmountMinor",
    r.shortfall_amount_minor::text AS "shortfallAmountMinor",r.reserved_amount_minor::text AS "reservedAmountMinor",
    r.currency_code AS "currencyCode",r.status,r.provider_reversal_id AS "providerReversalId",r.failure_code AS "failureCode",
    r.created_at AS "createdAt",r.updated_at AS "updatedAt",COALESCE(res.items,'[]'::jsonb) AS reservations,
    COUNT(*) OVER()::int AS "totalCount"
   FROM marketplace.parent_order_dispute_recoveries r
   JOIN marketplace.parent_order_disputes d ON d.id=r.parent_dispute_id
   JOIN marketplace.parent_orders p ON p.id=r.parent_order_id AND p.user_id=r.user_id
   LEFT JOIN marketplace.parent_order_children c ON c.id=r.parent_child_id AND c.parent_order_id=r.parent_order_id AND c.user_id=r.user_id
   LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('id',v.id,'attemptId',v.parent_payment_attempt_id,'amountMinor',v.amount_minor::text,
    'status',v.status,'attemptStatus',a.status,'createdAt',v.created_at) ORDER BY v.created_at DESC) items
    FROM marketplace.parent_order_dispute_recovery_reservations v JOIN marketplace.parent_payment_attempts a
     ON a.id=v.parent_payment_attempt_id AND a.user_id=v.user_id WHERE v.recovery_id=r.id AND v.user_id=r.user_id) res ON true
   WHERE (:status='all' OR r.status=:status) AND (:pattern IS NULL OR p.order_number ILIKE :pattern
    OR r.parent_order_id::text ILIKE :pattern OR r.tenant_id::text ILIKE :pattern OR d.provider_dispute_id ILIKE :pattern OR c.store_name ILIKE :pattern)
   ORDER BY r.updated_at DESC,r.id LIMIT :limit OFFSET :offset`,
   {replacements:{status:p.data.status,pattern,limit:p.data.limit,offset:p.data.offset},type:QueryTypes.SELECT,transaction:tx});
   const summary=await sequelize.query<any>(`SELECT count(*)::int total,
    count(*) FILTER(WHERE status='seller_receivable')::int "sellerReceivable",
    count(*) FILTER(WHERE status='outcome_unknown')::int "outcomeUnknown",
    count(*) FILTER(WHERE status='pending')::int pending,
    count(*) FILTER(WHERE status='attention_required')::int "attentionRequired",
    COALESCE(sum(shortfall_amount_minor),0)::text "shortfallMinor",
    COALESCE(sum(reserved_amount_minor),0)::text "reservedMinor"
    FROM marketplace.parent_order_dispute_recoveries`,{type:QueryTypes.SELECT,transaction:tx});
   const total=Number(rows[0]?.totalCount??0);
   return {items:rows.map(({totalCount,...row})=>row),page:{limit:p.data.limit,offset:p.data.offset,total,hasMore:p.data.offset+p.data.limit<total},summary:summary[0]};
  });
  return res.json({data});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.get("/platform/marketplace/dispute-recoveries/:recoveryId/events",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.recoveryId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const rows=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   return sequelize.query<any>(`SELECT e.id,e.event_type AS "eventType",e.metadata,e.created_at AS "createdAt"
    FROM marketplace.parent_order_dispute_recovery_events e JOIN marketplace.parent_order_dispute_recoveries r ON r.id=e.recovery_id
    WHERE e.recovery_id=:id ORDER BY e.created_at,e.id`,{replacements:{id:id.data},type:QueryTypes.SELECT,transaction:tx});});
  return res.json({data:rows});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/dispute-recoveries/:recoveryId/recover",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.recoveryId),p=z.object({userId:z.string().uuid()}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const rows=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   return sequelize.query<any>("SELECT parent_dispute_id AS \"parentDisputeId\" FROM marketplace.parent_order_dispute_recoveries WHERE id=:id",{replacements:{id:id.data},type:QueryTypes.SELECT,transaction:tx});});
  if(!rows.length)return res.status(404).json({error:"MARKETPLACE_DISPUTE_RECOVERY_NOT_FOUND"});
  return res.json({data:await recoverMarketplaceDisputeSellerTransfers(p.data.userId,rows[0].parentDisputeId)});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/dispute-recovery-reservations/:reservationId/reconcile",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.reservationId),p=z.object({userId:z.string().uuid()}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const rows=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   return sequelize.query<any>(`SELECT parent_order_id AS "parentOrderId" FROM marketplace.parent_order_dispute_recovery_reservations WHERE id=:id`,
    {replacements:{id:id.data},type:QueryTypes.SELECT,transaction:tx});});
  if(!rows.length)return res.status(404).json({error:"MARKETPLACE_DISPUTE_RECOVERY_RESERVATION_NOT_FOUND"});
  return res.json({data:await reconcileMarketplaceRazorpayOrder(p.data.userId,rows[0].parentOrderId,req.auth!.userId)});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.get("/platform/marketplace/route-accounts",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{const p=z.string().uuid().safeParse(req.query.tenantId);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});const rows=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.tenant_id',:t,true)",{replacements:{t:p.data},transaction:tx});return sequelize.query('SELECT tenant_id AS "tenantId",store_id AS "storeId",linked_account_id AS "linkedAccountId",commission_bps AS "commissionBps",enabled,updated_at AS "updatedAt" FROM marketplace.razorpay_route_accounts WHERE tenant_id=:t ORDER BY store_id',{replacements:{t:p.data},type:QueryTypes.SELECT,transaction:tx});});return res.json({data:rows});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.put("/platform/marketplace/route-accounts",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const p=z.object({tenantId:z.string().uuid(),storeId:z.string().uuid(),linkedAccountId:z.string().regex(/^acc_[A-Za-z0-9]+$/),commissionBps:z.number().int().min(0).max(10000),enabled:z.boolean()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await configureRouteAccount({...p.data,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/orders/:parentOrderId/refund-cases/:refundCaseId/execute",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),caseId=z.string().uuid().safeParse(req.params.refundCaseId),p=z.object({userId:z.string().uuid()}).strict().safeParse(req.body);if(!id.success||!caseId.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.status(202).json({data:await executeMarketplaceParentRefund(p.data.userId,id.data,caseId.data,req.auth!.userId)});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/orders/:parentOrderId/razorpay/reconcile",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),p=z.object({userId:z.string().uuid()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await reconcileMarketplaceRazorpayOrder(p.data.userId,id.data,req.auth!.userId)});}catch(e){return next(e);}
});


marketplaceRouteAdminRouter.get("/platform/marketplace/sagas/legacy-review",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({userId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listLegacySagaReviewCandidates(p.data.userId,p.data.limit)});
 }catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/sagas/:parentOrderId/legacy-review",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.parentOrderId);
  const p=z.object({userId:z.string().uuid(),action:z.enum(["close_no_child_orders","escalate"]),
   note:z.string().trim().min(20).max(1000),idempotencyKey:z.string().trim().min(12).max(120),
   attestsNoChildOrders:z.boolean().optional().default(false)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(202).json({data:await recordLegacySagaReview({...p.data,parentOrderId:id.data,actorId:req.auth!.userId})});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.post("/platform/marketplace/sagas/reconcile",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const p=z.object({limit:z.number().int().min(1).max(100).default(25)}).strict().safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await runMarketplaceSagaRecovery(p.data.limit)});}catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserve-journal-integrity",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{
  const p=z.object({currencyCode:z.string().trim().length(3).default("INR"),tenantId:z.string().uuid().optional(),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await sequelize.transaction(async tx=>{
   await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
   const rows=await sequelize.query<any>(`SELECT r.id AS "reserveId",r.tenant_id AS "tenantId",r.store_id AS "storeId",r.currency_code AS "currencyCode",
    r.status AS "reserveStatus",r.reserve_amount_minor::text AS "reserveAmountMinor",r.released_amount_minor::text AS "releasedAmountMinor",
    h.id AS "holdJournalId",COALESCE(h.debits,'0') AS "holdDebitsMinor",COALESCE(h.credits,'0') AS "holdCreditsMinor",
    COALESCE(rel.expected_count,0)::int AS "confirmedReleaseCount",COALESCE(rel.missing_count,0)::int AS "missingReleaseJournalCount",
    COALESCE(rel.unbalanced_count,0)::int AS "unbalancedReleaseJournalCount",
    COALESCE(rc.expected_count,0)::int AS "expectedReclassCount",COALESCE(rc.missing_count,0)::int AS "missingReclassCount",
    COALESCE(rc.unbalanced_count,0)::int AS "unbalancedReclassCount",
    ARRAY_REMOVE(ARRAY[
     CASE WHEN h.id IS NULL THEN 'HOLD_JOURNAL_MISSING' END,
     CASE WHEN h.id IS NOT NULL AND h.debits<>h.credits THEN 'HOLD_JOURNAL_UNBALANCED' END,
     CASE WHEN COALESCE(rel.missing_count,0)>0 THEN 'RELEASE_JOURNAL_MISSING' END,
     CASE WHEN COALESCE(rel.unbalanced_count,0)>0 THEN 'RELEASE_JOURNAL_UNBALANCED' END,
     CASE WHEN COALESCE(rc.missing_count,0)>0 THEN 'CASH_CLEARING_RECLASS_MISSING' END,
     CASE WHEN COALESCE(rc.unbalanced_count,0)>0 THEN 'CASH_CLEARING_RECLASS_UNBALANCED' END
    ],NULL) AS "issueCodes"
   FROM marketplace.parent_payment_seller_reserves r
   LEFT JOIN LATERAL(
    SELECT j.id,COALESCE(sum(l.debit_minor),0)::text AS debits,COALESCE(sum(l.credit_minor),0)::text AS credits
    FROM platform.ledger_journals j LEFT JOIN platform.ledger_journal_lines l ON l.journal_id=j.id
    WHERE j.source_type='marketplace_seller_reserve_hold' AND j.source_id=r.id AND j.tenant_id=r.tenant_id
    GROUP BY j.id ORDER BY j.created_at DESC,j.id LIMIT 1
   ) h ON true
   LEFT JOIN LATERAL(
    SELECT count(*)::int AS expected_count,
     count(*) FILTER(WHERE j.id IS NULL)::int AS missing_count,
     count(*) FILTER(WHERE j.id IS NOT NULL AND COALESCE(t.debits,0)<>COALESCE(t.credits,0))::int AS unbalanced_count
    FROM marketplace.parent_payment_seller_reserve_releases x
    LEFT JOIN platform.ledger_journals j ON j.source_type='marketplace_seller_reserve_release' AND j.source_id=x.id AND j.tenant_id=x.tenant_id
    LEFT JOIN LATERAL(SELECT COALESCE(sum(l.debit_minor),0) AS debits,COALESCE(sum(l.credit_minor),0) AS credits FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id) t ON true
    WHERE x.reserve_id=r.id AND x.tenant_id=r.tenant_id AND x.status='confirmed'
   ) rel ON true
   LEFT JOIN LATERAL(
    SELECT count(*) FILTER(WHERE legacy.id IS NOT NULL)::int AS expected_count,
     count(*) FILTER(WHERE legacy.id IS NOT NULL AND reclass.id IS NULL)::int AS missing_count,
     count(*) FILTER(WHERE reclass.id IS NOT NULL AND COALESCE(t.debits,0)<>COALESCE(t.credits,0))::int AS unbalanced_count
    FROM marketplace.parent_payment_seller_reserve_releases x
    JOIN platform.ledger_journals original_j ON original_j.source_type='marketplace_seller_reserve_release' AND original_j.source_id=x.id AND original_j.tenant_id=x.tenant_id
    JOIN platform.ledger_journal_lines legacy ON legacy.journal_id=original_j.id AND legacy.account_code='1010-PAYMENT-CLEARING' AND legacy.credit_minor=x.amount_minor
    LEFT JOIN platform.ledger_journals reclass ON reclass.source_type='marketplace_seller_reserve_cash_clearing_reclass' AND reclass.source_id=x.id AND reclass.tenant_id=x.tenant_id
    LEFT JOIN LATERAL(SELECT COALESCE(sum(l.debit_minor),0) AS debits,COALESCE(sum(l.credit_minor),0) AS credits FROM platform.ledger_journal_lines l WHERE l.journal_id=reclass.id) t ON true
    WHERE x.reserve_id=r.id AND x.tenant_id=r.tenant_id AND x.status='confirmed' AND x.amount_minor>0
   ) rc ON true
   WHERE r.status IN ('held','released') AND r.currency_code=:currency AND (:tenant IS NULL OR r.tenant_id=:tenant)
    AND (h.id IS NULL OR h.debits<>h.credits OR COALESCE(rel.missing_count,0)>0 OR COALESCE(rel.unbalanced_count,0)>0 OR COALESCE(rc.missing_count,0)>0 OR COALESCE(rc.unbalanced_count,0)>0)
   ORDER BY r.created_at DESC,r.id LIMIT :limit`,
   {replacements:{currency:p.data.currencyCode.toUpperCase(),tenant:p.data.tenantId??null,limit:p.data.limit},type:QueryTypes.SELECT,transaction:tx});
   return {items:rows,issueCount:rows.length,limit:p.data.limit,scope:{currencyCode:p.data.currencyCode.toUpperCase(),tenantId:p.data.tenantId??null}};
  });
  return res.json({data});
 }catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserve-exception-resolutions",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{const p=z.object({tenantId:z.string().uuid().optional(),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const data=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});return sequelize.query<any>(`SELECT e.id AS "exceptionId",e.tenant_id AS "tenantId",e.reserve_id AS "reserveId",e.release_request_id AS "releaseRequestId",e.exception_code AS "exceptionCode",e.detail,q.id AS "requestId",q.action,q.rationale,q.evidence_reference AS "evidenceReference",q.correction_journal_id AS "correctionJournalId",d.decision,d.reviewer_note AS "reviewerNote",d.reviewed_by AS "reviewedBy" FROM marketplace.seller_reserve_journal_exceptions e LEFT JOIN LATERAL(SELECT * FROM marketplace.seller_reserve_exception_resolution_requests x WHERE x.exception_id=e.id AND x.tenant_id=e.tenant_id ORDER BY x.created_at DESC LIMIT 1) q ON true LEFT JOIN LATERAL(SELECT * FROM marketplace.seller_reserve_exception_resolution_decisions y WHERE y.request_id=q.id AND y.tenant_id=q.tenant_id ORDER BY y.created_at DESC LIMIT 1) d ON true WHERE (:tenant IS NULL OR e.tenant_id=:tenant) ORDER BY e.created_at DESC LIMIT :limit`,{replacements:{tenant:p.data.tenantId??null,limit:p.data.limit},type:QueryTypes.SELECT,transaction:tx});});return res.json({data});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/seller-reserve-exception-resolutions",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const p=z.object({exceptionId:z.string().uuid(),action:z.enum(["corrected","accepted_with_rationale","escalated"]),rationale:z.string().trim().min(20).max(1000),evidenceReference:z.string().trim().min(4).max(240),correctionJournalId:z.string().uuid().optional(),idempotencyKey:z.string().trim().min(12).max(120)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});if((p.data.action==="corrected")!==Boolean(p.data.correctionJournalId))return res.status(400).json({error:"CORRECTION_JOURNAL_REQUIRED_ONLY_FOR_CORRECTED_ACTION"});
 const data=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});const e=await sequelize.query<any>("SELECT tenant_id AS tenant,release_request_id AS release FROM marketplace.seller_reserve_journal_exceptions WHERE id=:id FOR UPDATE",{replacements:{id:p.data.exceptionId},type:QueryTypes.SELECT,transaction:tx});if(!e.length)throw Object.assign(new Error("SELLER_RESERVE_EXCEPTION_NOT_FOUND"),{status:404});
 const latest=await sequelize.query<any>(`SELECT q.id,q.idempotency_key AS key,d.decision FROM marketplace.seller_reserve_exception_resolution_requests q LEFT JOIN marketplace.seller_reserve_exception_resolution_decisions d ON d.request_id=q.id AND d.tenant_id=q.tenant_id WHERE q.exception_id=:exception AND q.tenant_id=:tenant ORDER BY q.created_at DESC,q.id DESC LIMIT 1`,{replacements:{exception:p.data.exceptionId,tenant:e[0].tenant},type:QueryTypes.SELECT,transaction:tx});
 if(latest.length&&latest[0].key!==p.data.idempotencyKey&&(!latest[0].decision||latest[0].decision==="approved"))throw Object.assign(new Error("SELLER_RESERVE_EXCEPTION_HAS_PENDING_OR_APPROVED_DISPOSITION"),{status:409});
 if(p.data.correctionJournalId){const j=await sequelize.query<any>(`SELECT COALESCE(sum(l.debit_minor),0)::text AS debits,COALESCE(sum(l.credit_minor),0)::text AS credits FROM platform.ledger_journals j LEFT JOIN platform.ledger_journal_lines l ON l.journal_id=j.id WHERE j.id=:id AND j.tenant_id=:tenant AND j.source_type='marketplace_seller_reserve_cash_clearing_reclass' AND j.source_id=:release GROUP BY j.id`,{replacements:{id:p.data.correctionJournalId,tenant:e[0].tenant,release:e[0].release},type:QueryTypes.SELECT,transaction:tx});if(!j.length||j[0].debits!==j[0].credits)throw Object.assign(new Error("CORRECTION_JOURNAL_INVALID"),{status:409});}
 const ins=await sequelize.query<any>(`INSERT INTO marketplace.seller_reserve_exception_resolution_requests(exception_id,tenant_id,action,rationale,evidence_reference,correction_journal_id,idempotency_key,proposed_by) VALUES(:exception,:tenant,:action,:rationale,:evidence,:journal,:key,:actor) ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,{replacements:{exception:p.data.exceptionId,tenant:e[0].tenant,action:p.data.action,rationale:p.data.rationale,evidence:p.data.evidenceReference,journal:p.data.correctionJournalId??null,key:p.data.idempotencyKey,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx});if(ins.length)return {id:ins[0].id,replayed:false};const old=await sequelize.query<any>("SELECT id,exception_id AS exception,action,rationale,evidence_reference AS evidence,correction_journal_id AS journal FROM marketplace.seller_reserve_exception_resolution_requests WHERE tenant_id=:tenant AND idempotency_key=:key",{replacements:{tenant:e[0].tenant,key:p.data.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});if(!old.length||old[0].exception!==p.data.exceptionId||old[0].action!==p.data.action||old[0].rationale!==p.data.rationale||old[0].evidence!==p.data.evidenceReference||String(old[0].journal??"")!==String(p.data.correctionJournalId??""))throw Object.assign(new Error("SELLER_RESERVE_RESOLUTION_IDEMPOTENCY_CONFLICT"),{status:409});return {id:old[0].id,replayed:true};});return res.status(202).json({data});}catch(e){return next(e);}
});
marketplaceRouteAdminRouter.post("/platform/marketplace/seller-reserve-exception-resolutions/:requestId/decision",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),reviewerNote:z.string().trim().min(10).max(1000)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});const data=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});const q=await sequelize.query<any>("SELECT tenant_id AS tenant,proposed_by AS proposer,action,correction_journal_id AS journal,exception_id AS exception FROM marketplace.seller_reserve_exception_resolution_requests WHERE id=:id FOR UPDATE",{replacements:{id:id.data},type:QueryTypes.SELECT,transaction:tx});if(!q.length)throw Object.assign(new Error("SELLER_RESERVE_RESOLUTION_REQUEST_NOT_FOUND"),{status:404});if(q[0].proposer===req.auth!.userId)throw Object.assign(new Error("SELLER_RESERVE_RESOLUTION_SELF_APPROVAL_FORBIDDEN"),{status:403});if(p.data.decision==="approved"&&q[0].action==="corrected"){const journal=await sequelize.query<any>(`SELECT COALESCE(sum(l.debit_minor) FILTER(WHERE l.account_code='1010-PAYMENT-CLEARING'),0)::text AS legacy_debit,COALESCE(sum(l.credit_minor) FILTER(WHERE l.account_code='1020-MARKETPLACE-SELLER-CASH-CLEARING'),0)::text AS marketplace_credit,COALESCE(sum(l.debit_minor),0)::text AS debits,COALESCE(sum(l.credit_minor),0)::text AS credits,COALESCE(sum(l.debit_minor) FILTER(WHERE l.account_code NOT IN ('1010-PAYMENT-CLEARING')),0)::text AS other_debits,COALESCE(sum(l.credit_minor) FILTER(WHERE l.account_code NOT IN ('1020-MARKETPLACE-SELLER-CASH-CLEARING')),0)::text AS other_credits,x.amount_minor::text AS amount FROM platform.ledger_journals j JOIN marketplace.seller_reserve_journal_exceptions e ON e.id=:exception AND e.tenant_id=j.tenant_id AND e.release_request_id=j.source_id JOIN marketplace.parent_payment_seller_reserve_releases x ON x.id=e.release_request_id AND x.tenant_id=e.tenant_id AND x.status='confirmed' LEFT JOIN platform.ledger_journal_lines l ON l.journal_id=j.id WHERE j.id=:journal AND j.tenant_id=:tenant AND j.source_type='marketplace_seller_reserve_cash_clearing_reclass' GROUP BY j.id,x.amount_minor`,{replacements:{exception:q[0].exception,journal:q[0].journal,tenant:q[0].tenant},type:QueryTypes.SELECT,transaction:tx});if(!journal.length||journal[0].debits!==journal[0].credits||journal[0].legacy_debit!==journal[0].amount||journal[0].marketplace_credit!==journal[0].amount||journal[0].other_debits!=="0"||journal[0].other_credits!=="0")throw Object.assign(new Error("CORRECTION_JOURNAL_INVALID_AT_REVIEW_TIME"),{status:409});}const d=await sequelize.query<any>("INSERT INTO marketplace.seller_reserve_exception_resolution_decisions(request_id,tenant_id,decision,reviewer_note,reviewed_by) VALUES(:id,:tenant,:decision,:note,:actor) ON CONFLICT(request_id) DO NOTHING RETURNING id",{replacements:{id:id.data,tenant:q[0].tenant,decision:p.data.decision,note:p.data.reviewerNote,actor:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx});if(!d.length)throw Object.assign(new Error("SELLER_RESERVE_RESOLUTION_ALREADY_DECIDED"),{status:409});return {id:d[0].id,decision:p.data.decision};});return res.status(202).json({data});}catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserve-exception-disposition-summary",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{const p=z.object({tenantId:z.string().uuid().optional()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const data=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
 return sequelize.query<any>(`WITH latest AS (
 SELECT e.id,e.tenant_id,q.id AS request_id,q.action,d.decision,
 CASE WHEN d.decision='approved' AND q.action='corrected' THEN 'corrected'
 WHEN d.decision='approved' AND q.action='accepted_with_rationale' THEN 'accepted_with_rationale'
 WHEN d.decision='approved' AND q.action='escalated' THEN 'escalated'
 WHEN d.decision='rejected' THEN 'rejected'
 WHEN q.id IS NOT NULL THEN 'pending_review' ELSE 'unreviewed' END AS disposition_status
 FROM marketplace.seller_reserve_journal_exceptions e
 LEFT JOIN LATERAL(SELECT * FROM marketplace.seller_reserve_exception_resolution_requests x WHERE x.exception_id=e.id AND x.tenant_id=e.tenant_id ORDER BY x.created_at DESC,x.id DESC LIMIT 1) q ON true
 LEFT JOIN LATERAL(SELECT * FROM marketplace.seller_reserve_exception_resolution_decisions y WHERE y.request_id=q.id AND y.tenant_id=q.tenant_id ORDER BY y.created_at DESC,y.id DESC LIMIT 1) d ON true
 WHERE (:tenant IS NULL OR e.tenant_id=:tenant))
 SELECT disposition_status AS "status",count(*)::int AS "count" FROM latest GROUP BY disposition_status ORDER BY disposition_status`,
 {replacements:{tenant:p.data.tenantId??null},type:QueryTypes.SELECT,transaction:tx});});
 return res.json({data});}catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserve-journal-account-integrity",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{const p=z.object({tenantId:z.string().uuid().optional(),currencyCode:z.string().trim().length(3).default("INR"),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const data=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
 const rows=await sequelize.query<any>(`SELECT r.id AS "reserveId",r.tenant_id AS "tenantId",r.currency_code AS "currencyCode",r.reserve_amount_minor::text AS "reserveAmountMinor",
 h.id AS "holdJournalId",COALESCE(h.payout_debit,0)::text AS "holdPayoutDebitMinor",COALESCE(h.reserve_credit,0)::text AS "holdReserveCreditMinor",
 COALESCE(rel.mismatch_count,0)::int AS "releaseAccountMismatchCount",COALESCE(rc.mismatch_count,0)::int AS "reclassAccountMismatchCount",
 ARRAY_REMOVE(ARRAY[CASE WHEN h.id IS NULL THEN 'HOLD_JOURNAL_MISSING' END,
 CASE WHEN h.id IS NOT NULL AND (COALESCE(h.payout_debit,0)<>r.reserve_amount_minor OR COALESCE(h.reserve_credit,0)<>r.reserve_amount_minor OR COALESCE(h.other_lines,0)>0 OR h.debits<>h.credits) THEN 'HOLD_ACCOUNT_MAPPING_MISMATCH' END,
 CASE WHEN COALESCE(rel.mismatch_count,0)>0 THEN 'RELEASE_ACCOUNT_MAPPING_MISMATCH' END,
 CASE WHEN COALESCE(rc.mismatch_count,0)>0 THEN 'RECLASS_ACCOUNT_MAPPING_MISMATCH' END],NULL) AS "issueCodes"
 FROM marketplace.parent_payment_seller_reserves r
 LEFT JOIN LATERAL(SELECT j.id,COALESCE(sum(l.debit_minor) FILTER(WHERE l.account_code='2100-SELLER-PAYOUT-PAYABLE'),0) AS payout_debit,
 COALESCE(sum(l.credit_minor) FILTER(WHERE l.account_code='2110-SELLER-RESERVE-PAYABLE'),0) AS reserve_credit,
 COALESCE(sum(l.debit_minor),0) AS debits,COALESCE(sum(l.credit_minor),0) AS credits,
 count(*) FILTER(WHERE l.account_code NOT IN ('2100-SELLER-PAYOUT-PAYABLE','2110-SELLER-RESERVE-PAYABLE')) AS other_lines
 FROM platform.ledger_journals j LEFT JOIN platform.ledger_journal_lines l ON l.journal_id=j.id
 WHERE j.source_type='marketplace_seller_reserve_hold' AND j.source_id=r.id AND j.tenant_id=r.tenant_id
 GROUP BY j.id ORDER BY j.created_at DESC,j.id LIMIT 1) h ON true
 LEFT JOIN LATERAL(SELECT count(*) FILTER(WHERE j.id IS NULL OR COALESCE(t.reserve_debit,0)<>x.reserve_amount_minor OR COALESCE(t.cash_credit,0)<>x.amount_minor OR COALESCE(t.recovery_credit,0)<>x.recovery_offset_minor OR COALESCE(t.other_lines,0)>0 OR COALESCE(t.debits,0)<>COALESCE(t.credits,0)) AS mismatch_count
 FROM marketplace.parent_payment_seller_reserve_releases x
 LEFT JOIN platform.ledger_journals j ON j.source_type='marketplace_seller_reserve_release' AND j.source_id=x.id AND j.tenant_id=x.tenant_id
 LEFT JOIN LATERAL(SELECT COALESCE(sum(l.debit_minor) FILTER(WHERE l.account_code='2110-SELLER-RESERVE-PAYABLE'),0) AS reserve_debit,
 COALESCE(sum(l.credit_minor) FILTER(WHERE l.account_code IN ('1010-PAYMENT-CLEARING','1020-MARKETPLACE-SELLER-CASH-CLEARING')),0) AS cash_credit,
 COALESCE(sum(l.credit_minor) FILTER(WHERE l.account_code='1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE'),0) AS recovery_credit,
 COALESCE(sum(l.debit_minor),0) AS debits,COALESCE(sum(l.credit_minor),0) AS credits,
 count(*) FILTER(WHERE l.account_code NOT IN ('2110-SELLER-RESERVE-PAYABLE','1010-PAYMENT-CLEARING','1020-MARKETPLACE-SELLER-CASH-CLEARING','1210-SELLER-DISPUTE-RECOVERY-RECEIVABLE')) AS other_lines
 FROM platform.ledger_journal_lines l WHERE l.journal_id=j.id) t ON true
 WHERE x.reserve_id=r.id AND x.tenant_id=r.tenant_id AND x.status='confirmed') rel ON true
 LEFT JOIN LATERAL(SELECT count(*) FILTER(WHERE legacy.id IS NOT NULL AND (reclass.id IS NULL OR COALESCE(t.debit_legacy,0)<>x.amount_minor OR COALESCE(t.credit_cash,0)<>x.amount_minor OR COALESCE(t.debits,0)<>COALESCE(t.credits,0))) AS mismatch_count
 FROM marketplace.parent_payment_seller_reserve_releases x
 JOIN platform.ledger_journals original_j ON original_j.source_type='marketplace_seller_reserve_release' AND original_j.source_id=x.id AND original_j.tenant_id=x.tenant_id
 JOIN platform.ledger_journal_lines legacy ON legacy.journal_id=original_j.id AND legacy.account_code='1010-PAYMENT-CLEARING' AND legacy.credit_minor=x.amount_minor
 LEFT JOIN platform.ledger_journals reclass ON reclass.source_type='marketplace_seller_reserve_cash_clearing_reclass' AND reclass.source_id=x.id AND reclass.tenant_id=x.tenant_id
 LEFT JOIN LATERAL(SELECT COALESCE(sum(l.debit_minor) FILTER(WHERE l.account_code='1010-PAYMENT-CLEARING'),0) AS debit_legacy,
 COALESCE(sum(l.credit_minor) FILTER(WHERE l.account_code='1020-MARKETPLACE-SELLER-CASH-CLEARING'),0) AS credit_cash,
 COALESCE(sum(l.debit_minor),0) AS debits,COALESCE(sum(l.credit_minor),0) AS credits FROM platform.ledger_journal_lines l WHERE l.journal_id=reclass.id) t ON true
 WHERE x.reserve_id=r.id AND x.tenant_id=r.tenant_id AND x.status='confirmed' AND x.amount_minor>0) rc ON true
 WHERE r.status IN ('held','released') AND r.currency_code=:currency AND (:tenant IS NULL OR r.tenant_id=:tenant)
 AND (h.id IS NULL OR COALESCE(h.payout_debit,0)<>r.reserve_amount_minor OR COALESCE(h.reserve_credit,0)<>r.reserve_amount_minor OR COALESCE(h.other_lines,0)>0 OR h.debits<>h.credits OR COALESCE(rel.mismatch_count,0)>0 OR COALESCE(rc.mismatch_count,0)>0)
 ORDER BY r.created_at DESC,r.id LIMIT :limit`,
 {replacements:{tenant:p.data.tenantId??null,currency:p.data.currencyCode.toUpperCase(),limit:p.data.limit},type:QueryTypes.SELECT,transaction:tx});
 return {items:rows,issueCount:rows.length,scope:{tenantId:p.data.tenantId??null,currencyCode:p.data.currencyCode.toUpperCase()},limit:p.data.limit};});
 return res.json({data});}catch(e){return next(e);}
});

marketplaceRouteAdminRouter.get("/platform/marketplace/seller-reserve-provider-transfer-integrity",requirePlatformPermission("platform.marketplace.route.read"),async(req,res,next)=>{
 try{const p=z.object({tenantId:z.string().uuid().optional(),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 const data=await sequelize.transaction(async tx=>{await sequelize.query("SELECT set_config('app.user_id',:userId,true)",{replacements:{userId:req.auth!.userId},transaction:tx});
 const rows=await sequelize.query<any>(`SELECT x.id AS "releaseRequestId",x.tenant_id AS "tenantId",x.reserve_id AS "reserveId",x.status,x.amount_minor::text AS "amountMinor",x.provider_transfer_id AS "providerTransferId",
 x.provider_response->>'id' AS "evidenceTransferId",x.provider_response->>'status' AS "evidenceStatus",x.provider_response->>'source' AS "evidenceSource",x.provider_response->>'recipient' AS "evidenceRecipient",x.provider_response->>'amount' AS "evidenceAmount",x.provider_response->>'currency' AS "evidenceCurrency",
 ARRAY_REMOVE(ARRAY[
 CASE WHEN x.status='confirmed' AND x.amount_minor>0 AND x.provider_transfer_id IS NULL THEN 'CONFIRMED_RELEASE_MISSING_PROVIDER_TRANSFER_ID' END,
 CASE WHEN x.status='confirmed' AND x.amount_minor>0 AND x.provider_response IS NULL THEN 'CONFIRMED_RELEASE_MISSING_PROVIDER_SNAPSHOT' END,
 CASE WHEN x.status='confirmed' AND x.amount_minor>0 AND x.provider_response IS NOT NULL AND (x.provider_response->>'id' IS DISTINCT FROM x.provider_transfer_id OR lower(COALESCE(x.provider_response->>'status',''))<>'processed' OR x.provider_response->>'source' IS DISTINCT FROM x.provider_payment_id OR x.provider_response->>'recipient' IS DISTINCT FROM x.recipient_account_id OR x.provider_response->>'amount' IS DISTINCT FROM x.amount_minor::text OR upper(COALESCE(x.provider_response->>'currency',''))<>'INR') THEN 'CONFIRMED_RELEASE_PROVIDER_SNAPSHOT_MISMATCH' END,
 CASE WHEN x.status='confirmed' AND x.amount_minor=0 AND x.provider_transfer_id IS NOT NULL THEN 'NETTED_ONLY_RELEASE_HAS_PROVIDER_TRANSFER' END
 ],NULL) AS "issueCodes"
 FROM marketplace.parent_payment_seller_reserve_releases x
 WHERE (:tenant IS NULL OR x.tenant_id=:tenant)
 AND ((x.status='confirmed' AND ((x.amount_minor>0 AND (x.provider_transfer_id IS NULL OR x.provider_response IS NULL OR x.provider_response->>'id' IS DISTINCT FROM x.provider_transfer_id OR lower(COALESCE(x.provider_response->>'status',''))<>'processed' OR x.provider_response->>'source' IS DISTINCT FROM x.provider_payment_id OR x.provider_response->>'recipient' IS DISTINCT FROM x.recipient_account_id OR x.provider_response->>'amount' IS DISTINCT FROM x.amount_minor::text OR upper(COALESCE(x.provider_response->>'currency',''))<>'INR')) OR (x.amount_minor=0 AND x.provider_transfer_id IS NOT NULL)))
 ORDER BY x.updated_at DESC,x.id LIMIT :limit`,{replacements:{tenant:p.data.tenantId??null,limit:p.data.limit},type:QueryTypes.SELECT,transaction:tx});
 return {items:rows,issueCount:rows.length,limit:p.data.limit,tenantId:p.data.tenantId??null};});
 return res.json({data});}catch(e){return next(e);}
});
