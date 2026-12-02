import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { confirmPaymentFromAdapter } from "../billing/service.js";

const provider = () => {
 const keyId=process.env.RAZORPAY_KEY_ID?.trim(),keySecret=process.env.RAZORPAY_KEY_SECRET?.trim();
 if(!keyId||!keySecret)throw Object.assign(new Error("RAZORPAY_NOT_CONFIGURED"),{statusCode:503});
 return {keyId,keySecret};
};
const sha256=(value:string)=>createHash("sha256").update(value).digest("hex");
export async function createPosPaymentAttempt(tenantId:string,input:{storeId:string;terminalId:string;billId:string;userId:string;amountMinor:number;idempotencyKey:string}){
 if(!Number.isSafeInteger(input.amountMinor)||input.amountMinor<=0)throw Object.assign(new Error("POS_PAYMENT_AMOUNT_INVALID"),{statusCode:400});
 const replay=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,provider_order_id,status,amount_minor,bill_id FROM pos.payment_attempts WHERE tenant_id=:tenantId AND store_id=:storeId AND idempotency_key=:key LIMIT 1",{replacements:{tenantId,storeId:input.storeId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx}));
 if(replay.length){const row=replay[0];if(Number(row.amount_minor)!==input.amountMinor||row.bill_id!==input.billId)throw Object.assign(new Error("IDEMPOTENCY_KEY_PAYLOAD_MISMATCH"),{statusCode:409});return {attemptId:row.id,providerOrderId:row.provider_order_id,status:row.status,replayed:true};}
 const {keyId,keySecret}=provider();
 const created=await withTenantTransaction(tenantId,async tx=>{
  const bills=await sequelize.query<any>("SELECT id,status,total_minor,balance_minor,currency_code,terminal_id FROM billing.bills WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:billId FOR UPDATE",{replacements:{tenantId,storeId:input.storeId,billId:input.billId},type:QueryTypes.SELECT,transaction:tx});
  const bill=bills[0];
  if(!bill||bill.terminal_id!==input.terminalId)throw Object.assign(new Error("POS_BILL_TERMINAL_SCOPE_MISMATCH"),{statusCode:404});
  if(bill.status!=="pending_payment"||String(bill.currency_code).trim()!=="INR"||BigInt(input.amountMinor)>BigInt(bill.balance_minor))throw Object.assign(new Error("POS_BILL_NOT_PAYABLE_OR_AMOUNT_EXCEEDS_BALANCE"),{statusCode:409});
  const tenders=await sequelize.query<any>("INSERT INTO billing.tenders(tenant_id,bill_id,tender_number,method,status,amount_minor,currency_code,provider_code,idempotency_key) SELECT :tenantId,:billId,COALESCE(MAX(tender_number),0)+1,'external','pending',:amount,'INR','razorpay',:key FROM billing.tenders WHERE tenant_id=:tenantId AND bill_id=:billId RETURNING id",{replacements:{tenantId,billId:input.billId,amount:input.amountMinor,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  const attempts=await sequelize.query<any>("INSERT INTO pos.payment_attempts(tenant_id,store_id,terminal_id,bill_id,tender_id,provider_code,idempotency_key,amount_minor,currency_code,status,created_by) VALUES(:tenantId,:storeId,:terminalId,:billId,:tenderId,'razorpay',:key,:amount,'INR','created',:userId) RETURNING id",{replacements:{tenantId,storeId:input.storeId,terminalId:input.terminalId,billId:input.billId,tenderId:tenders[0].id,key:input.idempotencyKey,amount:input.amountMinor,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  return {id:attempts[0].id,tenderId:tenders[0].id};
 });
 try{
  const response=await fetch("https://api.razorpay.com/v1/orders",{method:"POST",headers:{authorization:"Basic "+Buffer.from(keyId+":"+keySecret).toString("base64"),"content-type":"application/json"},body:JSON.stringify({amount:input.amountMinor,currency:"INR",receipt:created.id,notes:{tenantId,storeId:input.storeId,billId:input.billId,tenderId:created.tenderId,attemptId:created.id}}),signal:AbortSignal.timeout(12000)});
  const payload:any=await response.json().catch(()=>({}));
  if(!response.ok||!payload.id)throw Object.assign(new Error("PAYMENT_PROVIDER_REQUEST_FAILED"),{statusCode:502});
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE pos.payment_attempts SET provider_order_id=:orderId,provider_payload='{\"provider\":\"razorpay\",\"status\":\"created\"}'::jsonb,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",{replacements:{tenantId,id:created.id,orderId:String(payload.id)},type:QueryTypes.UPDATE,transaction:tx}));
  return {attemptId:created.id,providerOrderId:String(payload.id),providerKeyId:keyId,amountMinor:input.amountMinor,currencyCode:"INR",status:"created",replayed:false};
 }catch(error){
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE pos.payment_attempts SET status='failed',failure_code='PROVIDER_UNAVAILABLE',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='created'",{replacements:{tenantId,id:created.id},type:QueryTypes.UPDATE,transaction:tx});
   await sequelize.query("UPDATE billing.tenders SET status='failed',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='pending'",{replacements:{tenantId,id:created.tenderId},type:QueryTypes.UPDATE,transaction:tx});
  });
  throw error;
 }
}
export async function confirmPosRazorpayPayment(tenantId:string,input:{storeId:string;attemptId:string;orderId:string;paymentId:string;signature:string}){
 const {keySecret}=provider();
 const expected=createHmac("sha256",keySecret).update(input.orderId+"|"+input.paymentId).digest("hex");
 if(!/^[a-f0-9]{64}$/i.test(input.signature)||!timingSafeEqual(Buffer.from(expected,"hex"),Buffer.from(input.signature,"hex")))throw Object.assign(new Error("PAYMENT_SIGNATURE_INVALID"),{statusCode:401});
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,tender_id,provider_order_id,provider_payment_id,status,amount_minor FROM pos.payment_attempts WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id",{replacements:{tenantId,storeId:input.storeId,id:input.attemptId},type:QueryTypes.SELECT,transaction:tx}));
 const row=rows[0];if(!row)throw Object.assign(new Error("PAYMENT_ATTEMPT_NOT_FOUND"),{statusCode:404});
 if(row.provider_order_id!==input.orderId)throw Object.assign(new Error("PAYMENT_ORDER_MISMATCH"),{statusCode:409});
 if(row.status==="captured"&&row.provider_payment_id===input.paymentId)return {attemptId:row.id,status:"captured",replayed:true};
 if(row.status!=="created"&&row.status!=="authorized")throw Object.assign(new Error("PAYMENT_ATTEMPT_NOT_CONFIRMABLE"),{statusCode:409});
 const payloadHash=sha256(JSON.stringify({orderId:input.orderId,paymentId:input.paymentId,signature:input.signature}));
 const settlement=await confirmPaymentFromAdapter(tenantId,{tenderId:row.tender_id,providerCode:"razorpay",providerEventId:"razorpay-payment-"+input.paymentId,providerReference:input.paymentId,amountMinor:String(row.amount_minor),currencyCode:"INR",payloadHash});
 await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE pos.payment_attempts SET status=:status,provider_payment_id=:paymentId,provider_payload=provider_payload||'{\"signatureVerified\":true}'::jsonb,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",{replacements:{tenantId,id:row.id,paymentId:input.paymentId,status:(settlement as any).reconciliationRequired?"authorized":"captured"},type:QueryTypes.UPDATE,transaction:tx}));
 return {attemptId:row.id,status:(settlement as any).reconciliationRequired?"reconciliation_required":"captured",settlement,replayed:Boolean((settlement as any).replayed)};
}
export async function listPosPaymentAttempts(tenantId:string,storeId:string,billId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query("SELECT id,bill_id AS \"billId\",provider_code AS \"providerCode\",provider_order_id AS \"providerOrderId\",provider_payment_id AS \"providerPaymentId\",amount_minor AS \"amountMinor\",currency_code AS \"currencyCode\",status,failure_code AS \"failureCode\",created_at AS \"createdAt\" FROM pos.payment_attempts WHERE tenant_id=:tenantId AND store_id=:storeId AND bill_id=:billId ORDER BY created_at DESC LIMIT 50",{replacements:{tenantId,storeId,billId},type:QueryTypes.SELECT,transaction:tx}));
}
const allowed:Record<string,string[]>={receipt_printer:["host","port","columns","interface"],barcode_scanner:["mode","prefix","suffix"],cash_drawer:["printerProfileCode","pulsePin","pulseOnMs","pulseOffMs"],weighing_scale:["serialPath","baudRate","unit","calibrationFactor","offset","stableSamples","tolerance"],payment_terminal:["provider","connectionMode","terminalReference"]};
export async function savePosHardwareProfile(tenantId:string,input:{storeId:string;profileCode:string;displayName:string;deviceType:string;config:Record<string,unknown>;enabled:boolean;userId:string}){
 if(!allowed[input.deviceType]||Object.keys(input.config).some(key=>!allowed[input.deviceType].includes(key)))throw Object.assign(new Error("HARDWARE_CONFIG_NOT_ALLOWED"),{statusCode:400});
 if(JSON.stringify(input.config).length>4000)throw Object.assign(new Error("HARDWARE_CONFIG_TOO_LARGE"),{statusCode:400});
 if(input.deviceType==="receipt_printer"&&input.config.host!==undefined&&!/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(String(input.config.host)))throw Object.assign(new Error("PRINTER_HOST_MUST_BE_PRIVATE_IPV4"),{statusCode:400});
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("INSERT INTO pos.hardware_profiles(tenant_id,store_id,profile_code,display_name,device_type,config,enabled,created_by,updated_by) VALUES(:tenantId,:storeId,:code,:name,:type,:config::jsonb,:enabled,:userId,:userId) ON CONFLICT(tenant_id,store_id,profile_code) DO UPDATE SET display_name=EXCLUDED.display_name,device_type=EXCLUDED.device_type,config=EXCLUDED.config,enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING id,profile_code AS \"profileCode\",display_name AS \"displayName\",device_type AS \"deviceType\",config,enabled,updated_at AS \"updatedAt\"",{replacements:{tenantId,storeId:input.storeId,code:input.profileCode,name:input.displayName,type:input.deviceType,config:JSON.stringify(input.config),enabled:input.enabled,userId:input.userId},type:QueryTypes.SELECT,transaction:tx});
  return rows[0];
 });
}
export async function listPosHardwareProfiles(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query("SELECT id,profile_code AS \"profileCode\",display_name AS \"displayName\",device_type AS \"deviceType\",config,enabled,updated_at AS \"updatedAt\" FROM pos.hardware_profiles WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY device_type,profile_code",{replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}
