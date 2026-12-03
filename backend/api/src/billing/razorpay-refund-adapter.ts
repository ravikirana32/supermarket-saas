import {createHash,createHmac,timingSafeEqual} from "node:crypto";
type ProviderOperationExecutor=(action:string,operation:(context:any)=>Promise<any>)=>Promise<any>;
type C={keyId:string;keySecret:string};
const fail=(code:string,statusCode=502)=>Object.assign(new Error(code),{statusCode});
function creds(c:C){if(!c.keyId||!c.keySecret)throw fail("RAZORPAY_NOT_CONFIGURED",503);return c;}
async function api(c:C,path:string,method:"GET"|"POST",body?:Record<string,unknown>,idempotencyKey?:string){
 const response=await fetch("https://api.razorpay.com"+path,{method,headers:{
  authorization:"Basic "+Buffer.from(c.keyId+":"+c.keySecret).toString("base64"),"content-type":"application/json",
  ...(idempotencyKey?{"X-Refund-Idempotency":idempotencyKey}:{})
 },...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000),redirect:"error"});
 let data:any;try{data=await response.json();}catch{throw fail("RAZORPAY_REFUND_INVALID_RESPONSE");}
 if(!response.ok){const statusCode=response.status;const outcome=statusCode>=500||[408,409,425,429].includes(statusCode)?"unknown":"rejected";
  return {httpError:true,statusCode,outcome,code:String(data?.error?.code??"RAZORPAY_REFUND_REQUEST_REJECTED")};}
 return {httpError:false,statusCode:response.status,data};
}
function statusOf(value:unknown):"pending"|"processed"|"failed"{
 if(value==="pending"||value==="processed"||value==="failed")return value;
 throw fail("RAZORPAY_REFUND_STATUS_INVALID");
}
async function verifyPayment(c:C,paymentId:string){
 const result=await api(c,"/v1/payments/"+encodeURIComponent(paymentId),"GET");
 if(result.httpError)throw fail("RAZORPAY_PAYMENT_FETCH_FAILED",result.statusCode);
 const p=result.data;
 if(p.id!==paymentId||!["captured","refunded"].includes(String(p.status)))throw fail("RAZORPAY_PAYMENT_NOT_REFUNDABLE",409);
 return p;
}
export async function dispatchRazorpayRefund(input:{
 keyId:string;keySecret:string;tenantId:string;storeId:string;refundId:string;orderId:string;
 paymentId:string;amountMinor:string;currencyCode:string;execute:ProviderOperationExecutor;
}){
 const c=creds({keyId:input.keyId,keySecret:input.keySecret});
 if(input.currencyCode.toUpperCase()!=="INR")throw fail("RAZORPAY_REFUND_REQUIRES_INR",409);
 const amount=BigInt(input.amountMinor);if(amount<100n||amount>BigInt(Number.MAX_SAFE_INTEGER))throw fail("RAZORPAY_REFUND_AMOUNT_INVALID",400);
 const idempotencyKey=input.refundId;
 const notes={tenantId:input.tenantId,storeId:input.storeId,refundId:input.refundId,orderId:input.orderId};
 return input.execute("provider.write",async()=>{
  const payment=await verifyPayment(c,input.paymentId);
  if(String(payment.currency).toUpperCase()!=="INR"||BigInt(payment.amount)<amount)throw fail("RAZORPAY_REFUND_PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH",409);
  const result=await api(c,"/v1/payments/"+encodeURIComponent(input.paymentId)+"/refund","POST",
   {amount:Number(amount),speed:"normal",receipt:input.refundId,notes},idempotencyKey);
  if(result.httpError)return {outcome:result.outcome,providerReference:null,statusCode:result.statusCode,
   providerStatus:null,payloadHash:null,errorCode:result.code};
  const refund=result.data;
  if(!refund?.id||refund.payment_id!==input.paymentId||String(refund.amount)!==input.amountMinor||
   (refund.currency&&String(refund.currency).toUpperCase()!=="INR")||
   refund.notes?.tenantId!==input.tenantId||refund.notes?.refundId!==input.refundId)
   return {outcome:"unknown",providerReference:typeof refund?.id==="string"?refund.id:null,statusCode:result.statusCode,
    providerStatus:null,payloadHash:createHash("sha256").update(JSON.stringify(refund)).digest("hex"),errorCode:"RAZORPAY_REFUND_RESPONSE_IDENTITY_MISMATCH"};
  const providerStatus=statusOf(refund.status);
  return {outcome:providerStatus==="failed"?"rejected":"accepted",providerReference:String(refund.id),
   statusCode:result.statusCode,providerStatus,payloadHash:createHash("sha256").update(JSON.stringify(refund)).digest("hex")};
 });
}
export async function reconcileRazorpayRefund(input:{
 keyId:string;keySecret:string;paymentId:string;tenantId:string;refundId:string;amountMinor:string;currencyCode:string;
}){
 const c=creds({keyId:input.keyId,keySecret:input.keySecret});
 const result=await api(c,"/v1/payments/"+encodeURIComponent(input.paymentId)+"/refunds?count=100","GET");
 if(result.httpError)throw fail("RAZORPAY_REFUND_RECONCILIATION_FAILED",result.statusCode);
 const matches=(result.data.items??[]).filter((r:any)=>r.notes?.tenantId===input.tenantId&&r.notes?.refundId===input.refundId);
 if(matches.length>1)throw fail("RAZORPAY_REFUND_IDENTITY_COLLISION",409);
 if(!matches.length)return {status:"not_found" as const,providerReference:null,payloadHash:null};
 const refund=matches[0];
 if(refund.payment_id!==input.paymentId||String(refund.amount)!==input.amountMinor||
  (refund.currency&&String(refund.currency).toUpperCase()!==input.currencyCode.toUpperCase()))
  throw fail("RAZORPAY_REFUND_RECONCILIATION_IDENTITY_MISMATCH",409);
 return {status:statusOf(refund.status),providerReference:String(refund.id),
  payloadHash:createHash("sha256").update(JSON.stringify(refund)).digest("hex")};
}
export async function verifyRazorpayRefundWebhook(raw:Buffer,signature:string,eventId:string,input:{
 keyId:string;keySecret:string;webhookSecret:string;
}){
 if(!eventId||eventId.length>180)throw fail("RAZORPAY_EVENT_ID_REQUIRED",400);
 const supplied=Buffer.from(signature,"hex");
 if(!/^[a-f0-9]{64}$/i.test(signature)||supplied.length!==32)throw fail("RAZORPAY_REFUND_WEBHOOK_SIGNATURE_REQUIRED",401);
 const expected=createHmac("sha256",input.webhookSecret).update(raw).digest();
 if(!timingSafeEqual(expected,supplied))throw fail("RAZORPAY_REFUND_WEBHOOK_SIGNATURE_INVALID",401);
 let body:any;try{body=JSON.parse(raw.toString("utf8"));}catch{throw fail("RAZORPAY_REFUND_WEBHOOK_JSON_INVALID",400);}
 const event=String(body?.event??"");
 if(!["refund.processed","refund.failed"].includes(event))return {ignored:true,event,eventId};
 const entity=body?.payload?.refund?.entity;
 if(!entity?.id||!entity?.payment_id||!entity?.notes?.tenantId||!entity?.notes?.refundId)throw fail("RAZORPAY_REFUND_WEBHOOK_ENTITY_MISSING",400);
 const c=creds({keyId:input.keyId,keySecret:input.keySecret});
 const fetched=await api(c,"/v1/refunds/"+encodeURIComponent(String(entity.id)),"GET");
 if(fetched.httpError)throw fail("RAZORPAY_REFUND_FETCH_FAILED",fetched.statusCode);
 const refund=fetched.data,payment=await verifyPayment(c,String(entity.payment_id));
 if(refund.id!==entity.id||refund.payment_id!==entity.payment_id||
  refund.notes?.tenantId!==entity.notes.tenantId||refund.notes?.refundId!==entity.notes.refundId||
  String(refund.amount)!==String(entity.amount)||
  (refund.currency&&String(refund.currency).toUpperCase()!==String(payment.currency).toUpperCase()))
  throw fail("RAZORPAY_REFUND_WEBHOOK_IDENTITY_MISMATCH",409);
 const providerStatus=statusOf(refund.status),expectedStatus=event==="refund.processed"?"processed":"failed";
 if(providerStatus!==expectedStatus)throw fail("RAZORPAY_REFUND_WEBHOOK_STATUS_MISMATCH",409);
 return {ignored:false,event,eventId,tenantId:String(refund.notes.tenantId),refundId:String(refund.notes.refundId),
  paymentId:String(refund.payment_id),providerReference:String(refund.id),amountMinor:String(refund.amount),
  currencyCode:String(payment.currency).toUpperCase(),success:providerStatus==="processed",
  payloadHash:createHash("sha256").update(raw).digest("hex")};
}
