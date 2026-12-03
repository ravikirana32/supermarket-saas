import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {listCustomerPushDevices,registerCustomerPushDevice,revokeCustomerPushDevice} from "./customer-push-service.js";
export const customerPushRouter=Router();
customerPushRouter.use("/commerce/customer/push-devices",requireAuth,resolveTenantContext,requireTenantPermission("commerce.customer.profile.manage"));
customerPushRouter.get("/commerce/customer/push-devices",async(req,res,next)=>{try{return res.json({data:await listCustomerPushDevices(req.tenant!.tenantId,req.auth!.userId)});}catch(error){return next(error);}});
customerPushRouter.post("/commerce/customer/push-devices",async(req,res,next)=>{
 try{const parsed=z.object({deviceId:z.string().uuid(),platform:z.enum(["ios","android"]),expoPushToken:z.string().min(20).max(256).regex(/^(Expo|Exponent)PushToken\\[[A-Za-z0-9+/_=-]+\\]$/)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await registerCustomerPushDevice(req.tenant!.tenantId,req.auth!.userId,parsed.data)});
 }catch(error){return next(error);}
});
customerPushRouter.delete("/commerce/customer/push-devices/:deviceId",async(req,res,next)=>{
 try{const parsed=z.string().uuid().safeParse(req.params.deviceId);if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await revokeCustomerPushDevice(req.tenant!.tenantId,req.auth!.userId,parsed.data)});
 }catch(error){return next(error);}
});
