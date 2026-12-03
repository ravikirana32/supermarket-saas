import {Router} from "express";
import {z} from "zod";
import {requireAuth,requireRecentMfa} from "../auth/middleware.js";
import {requirePlatformPermission} from "../platform/authorization.js";
import {configureRouteAccount,executeMarketplaceParentRefund} from "./razorpay-route-service.js";
import {reconcileMarketplaceRazorpayOrder} from "./razorpay-reconciliation-service.js";
import {runMarketplaceSagaRecovery} from "./service.js";
import {sequelize} from "../db/index.js";
import {QueryTypes} from "sequelize";

export const marketplaceRouteAdminRouter=Router();
marketplaceRouteAdminRouter.use(requireAuth);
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

marketplaceRouteAdminRouter.post("/platform/marketplace/sagas/reconcile",requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage"),async(req,res,next)=>{
 try{const p=z.object({limit:z.number().int().min(1).max(100).default(25)}).strict().safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await runMarketplaceSagaRecovery(p.data.limit)});}catch(e){return next(e);}
});
