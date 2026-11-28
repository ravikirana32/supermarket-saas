import type { Request,Response,NextFunction } from "express";
import { authenticateTerminal } from "./service.js";

declare global {
 namespace Express { interface Request { posTerminal?: {id:string;storeId:string;terminalCode:string;displayName:string}; } }
}
export async function resolvePosTerminal(req:Request,res:Response,next:NextFunction) {
 try {
  if(!req.auth?.userId || !req.tenant?.tenantId) return res.status(401).json({error:"POS_AUTH_CONTEXT_REQUIRED"});
  const terminalId=String(req.header("x-pos-terminal-id")??"").trim();
  const secret=String(req.header("x-pos-terminal-secret")??"");
  if(!terminalId || !secret) return res.status(401).json({error:"POS_TERMINAL_CREDENTIALS_REQUIRED"});
  req.posTerminal=await authenticateTerminal(req.tenant.tenantId,{terminalId,secret,userId:req.auth.userId});
  const requestedStore=String(req.header("x-store-id")??req.params.storeId??"").trim();
  if(requestedStore && requestedStore!==req.posTerminal.storeId) return res.status(403).json({error:"POS_TERMINAL_STORE_MISMATCH"});
  return next();
 } catch(error) { return next(error); }
}
