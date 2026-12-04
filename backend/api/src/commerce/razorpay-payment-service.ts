import {createHmac,createHash,timingSafeEqual} from "node:crypto";
type Credentials={keyId:string;keySecret:string};
const fail=(code:string,statusCode=502)=>Object.assign(new Error(code),{statusCode});
async function razorpayApi(c:Credentials,path:string,method:"GET"|"POST",body?:Record<string,unknown>,idempotencyKey?:string){
 const response=await fetch("https://api.razorpay.com"+path,{method,headers:{
  authorization:"Basic "+Buffer.from(c.keyId+":"+c.keySecret).toString("base64"),
  "content-type":"application/json",...(idempotencyKey?{"X-Razorpay-Idempotency-Key":idempotencyKey}:{})
 },...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
 let data:any;try{data=await response.json();}catch{throw fail("RAZORPAY_INVALID_RESPONSE");}
 if(!response.ok)throw fail("RAZORPAY_"+String(data?.error?.code??"REQUEST_FAILED").replace(/[^A-Za-z0-9_-]/g,"_"));
 return data;
}
function credentials(input:Credentials){if(!input.keyId||!input.keySecret)throw fail("RAZORPAY_NOT_CONFIGURED",503);return input;}
function normalizedContact(value:string|null|undefined){const digits=String(value??"").replace(/[^0-9]/g,"");return digits.length>=8&&digits.length<=14?digits:undefined;}
function assertRazorpayUrl(value:string){const url=new URL(value);if(url.protocol!=="https:"||url.username||url.password||url.origin!=="https://rzp.io")throw fail("RAZORPAY_CHECKOUT_URL_INVALID");return url.toString();}
function assertReturnUrl(value:string,returnOrigin:string){
 const url=new URL(value),localDev=process.env.NODE_ENV!=="production"&&["localhost","127.0.0.1","::1"].includes(url.hostname);
 if((url.protocol!=="https:"&&!localDev)||url.origin!==returnOrigin||url.username||url.password)throw fail("RAZORPAY_RETURN_URL_NOT_ALLOWED",409);
 return url;
}
export async function createRazorpayPaymentLink(input:{
 keyId:string;keySecret:string;tenantId:string;paymentId:string;referenceId:string;orderId:string;orderNumber:string;
 amountMinor:string;currencyCode:string;customerName:string;customerEmail?:string|null;customerPhone?:string|null;
 returnUrl:string;callbackUrl:string;idempotencyKey:string;
}){
 const c=credentials({keyId:input.keyId,keySecret:input.keySecret});
 if(input.currencyCode.trim().toUpperCase()!=="INR")throw fail("RAZORPAY_PAYMENT_LINK_REQUIRES_INR",409);
 const amount=BigInt(input.amountMinor);if(amount<100n||amount>BigInt(Number.MAX_SAFE_INTEGER))throw fail("RAZORPAY_PAYMENT_LINK_AMOUNT_INVALID",400);
 const expireBy=Math.floor(Date.now()/1000)+30*60;
 const customer:any={name:input.customerName.trim().slice(0,180)||"Customer"};
 if(input.customerEmail)customer.email=input.customerEmail;
 const contact=normalizedContact(input.customerPhone);if(contact)customer.contact=contact;
 const notes={tenantId:input.tenantId,paymentId:input.paymentId,referenceId:input.referenceId,orderId:input.orderId,orderNumber:input.orderNumber.slice(0,120),returnUrl:input.returnUrl};
 const lookup=async()=>{
  const existing=await razorpayApi(c,"/v1/payment_links?reference_id="+encodeURIComponent(input.referenceId),"GET");
  const matches=(existing.items??[]).filter((item:any)=>item.reference_id===input.referenceId&&item.notes?.tenantId===input.tenantId&&item.notes?.paymentId===input.paymentId&&item.notes?.orderId===input.orderId);
  if(matches.length>1)throw fail("RAZORPAY_PAYMENT_LINK_REFERENCE_COLLISION",409);
  if(!matches.length)return null;
  const link=matches[0];if(link.status==="expired"||link.status==="cancelled"||Number(link.expire_by)*1000<=Date.now()+15000)throw fail("RAZORPAY_PAYMENT_LINK_REFERENCE_EXPIRED",409);return {sessionId:String(link.id),checkoutUrl:assertRazorpayUrl(String(link.short_url)),expiresAt:new Date(Number(link.expire_by)*1000).toISOString()};
 };
 let recovered:any;try{recovered=await lookup();}catch{throw fail("RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN",503);}if(recovered)return recovered;
 const payload={amount:Number(amount),currency:"INR",accept_partial:false,expire_by:expireBy,reference_id:input.referenceId,
  description:"Supermarket order "+input.orderNumber,customer,notify:{email:false,sms:false},reminder_enable:false,
  callback_url:input.callbackUrl,callback_method:"get",notes};
 let created:any;
 try{created=await razorpayApi(c,"/v1/payment_links","POST",payload,input.idempotencyKey);}
 catch(error){
  try{recovered=await lookup();}catch{throw fail("RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN",503);}
  if(recovered)return recovered;
  throw error;
 }
 const sessionId=typeof created?.id==="string"?created.id:"",checkoutUrl=typeof created?.short_url==="string"?created.short_url:"";
 const expires=Number(created?.expire_by??expireBy);
 if(!sessionId||!checkoutUrl||!Number.isFinite(expires)){
  try{recovered=await lookup();}catch{throw fail("RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN",503);}
  if(recovered)return recovered;
  throw fail("RAZORPAY_PAYMENT_LINK_RESPONSE_INVALID");
 }
 return {sessionId,checkoutUrl:assertRazorpayUrl(checkoutUrl),expiresAt:new Date(expires*1000).toISOString()};
}
async function verifyPaymentLinkAndPayment(input:{
 credentials:Credentials;paymentLinkId:string;paymentId:string;referenceId:string;status:string;returnOrigin:string;
}){
 const link=await razorpayApi(input.credentials,"/v1/payment_links/"+encodeURIComponent(input.paymentLinkId),"GET");
 if(link.id!==input.paymentLinkId||link.reference_id!==input.referenceId||link.status!=="paid"||input.status!=="paid")throw fail("RAZORPAY_PAYMENT_LINK_NOT_PAID",409);
 const notes=link.notes??{};
 if(!notes.tenantId||!notes.paymentId||!notes.orderId||notes.referenceId!==input.referenceId)throw fail("RAZORPAY_PAYMENT_LINK_NOTES_MISMATCH",409);
 const payment=await razorpayApi(input.credentials,"/v1/payments/"+encodeURIComponent(input.paymentId),"GET");
 if(payment.id!==input.paymentId||payment.status!=="captured"||String(payment.amount)!==String(link.amount)||String(payment.currency).toUpperCase()!==String(link.currency).toUpperCase())throw fail("RAZORPAY_PAYMENT_NOT_CAPTURED_OR_AMOUNT_MISMATCH",409);
 const listed=(link.payments??[]).some((item:any)=>item.payment_id===input.paymentId||item.id===input.paymentId);
 if(!listed)throw fail("RAZORPAY_PAYMENT_NOT_LINKED_TO_PAYMENT_LINK",409);
 const returnUrl=assertReturnUrl(String(notes.returnUrl),input.returnOrigin);
 return {tenantId:String(notes.tenantId),paymentId:String(notes.paymentId),orderId:String(notes.orderId),paymentLinkId:String(link.id),
  providerReference:String(payment.id),amountMinor:String(payment.amount),currencyCode:String(payment.currency).toUpperCase(),
  returnUrl:returnUrl.toString(),payloadHash:createHash("sha256").update(JSON.stringify({link,payment})).digest("hex")};
}
export async function verifyRazorpayPaymentLinkCallback(input:{
 paymentLinkId:string;paymentId:string;referenceId:string;status:string;signature:string;keyId:string;keySecret:string;returnOrigin:string;
}){
 const c=credentials({keyId:input.keyId,keySecret:input.keySecret}),supplied=Buffer.from(input.signature,"hex");
 if(!/^[a-f0-9]{64}$/i.test(input.signature)||supplied.length!==32)throw fail("RAZORPAY_PAYMENT_LINK_SIGNATURE_REQUIRED",401);
 const expected=createHmac("sha256",c.keySecret).update([input.paymentLinkId,input.referenceId,input.status,input.paymentId].join("|")).digest();
 if(!timingSafeEqual(expected,supplied))throw fail("RAZORPAY_PAYMENT_LINK_SIGNATURE_INVALID",401);
 return verifyPaymentLinkAndPayment({...input,credentials:c});
}
export async function verifyRazorpayPaymentLinkWebhook(raw:Buffer,signature:string,eventId:string,input:{
 keyId:string;keySecret:string;webhookSecret:string;returnOrigin:string;
}){
 if(!eventId||eventId.length>180)throw fail("RAZORPAY_EVENT_ID_REQUIRED",400);
 const supplied=Buffer.from(signature,"hex");
 if(!/^[a-f0-9]{64}$/i.test(signature)||supplied.length!==32)throw fail("RAZORPAY_WEBHOOK_SIGNATURE_REQUIRED",401);
 const expected=createHmac("sha256",input.webhookSecret).update(raw).digest();
 if(!timingSafeEqual(expected,supplied))throw fail("RAZORPAY_WEBHOOK_SIGNATURE_INVALID",401);
 let body:any;try{body=JSON.parse(raw.toString("utf8"));}catch{throw fail("RAZORPAY_WEBHOOK_JSON_INVALID",400);}
 const event=String(body?.event??"");if(event!=="payment_link.paid")return {ignored:true,event,eventId};
 const linkEntity=body?.payload?.payment_link?.entity,paymentEntity=body?.payload?.payment?.entity;
 if(!linkEntity?.id||!linkEntity?.reference_id||!paymentEntity?.id)throw fail("RAZORPAY_PAYMENT_LINK_WEBHOOK_ENTITY_MISSING",400);
 const verified=await verifyPaymentLinkAndPayment({credentials:credentials({keyId:input.keyId,keySecret:input.keySecret}),
  paymentLinkId:String(linkEntity.id),paymentId:String(paymentEntity.id),referenceId:String(linkEntity.reference_id),
  status:String(linkEntity.status),returnOrigin:input.returnOrigin});
 return {...verified,ignored:false,event,eventId,payloadHash:createHash("sha256").update(raw).digest("hex")};
}


export async function reconcileRazorpayPaymentLinkStatus(input:{
 keyId:string;keySecret:string;paymentLinkId:string;tenantId:string;paymentId:string;orderId:string;
 amountMinor:string;currencyCode:string;
 execute:<T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>)=>Promise<T>;
}):Promise<{status:"captured"|"pending"|"expired";providerReference:string|null;providerEventId:string|null;payloadHash:string|null}>{
 const c=credentials({keyId:input.keyId,keySecret:input.keySecret});
 if(!input.paymentLinkId||!input.tenantId||!input.paymentId||!input.orderId)throw fail("RAZORPAY_PAYMENT_LINK_RECONCILIATION_CONTEXT_INVALID",400);
 return input.execute("provider.read",async()=>{
  const link=await razorpayApi(c,"/v1/payment_links/"+encodeURIComponent(input.paymentLinkId),"GET");
  const notes=link?.notes??{};
  if(link?.id!==input.paymentLinkId||notes.tenantId!==input.tenantId||notes.paymentId!==input.paymentId||
   notes.orderId!==input.orderId||!link.reference_id||notes.referenceId!==link.reference_id||String(link.amount)!==input.amountMinor||
   String(link.currency).toUpperCase()!==input.currencyCode.toUpperCase())
   throw fail("RAZORPAY_PAYMENT_LINK_RECONCILIATION_IDENTITY_MISMATCH",409);
  const status=String(link.status??"").toLowerCase();
  if(["expired","cancelled"].includes(status))return {status:"expired",providerReference:null,providerEventId:null,payloadHash:createHash("sha256").update(JSON.stringify(link)).digest("hex")};
  if(status!=="paid")return {status:"pending",providerReference:null,providerEventId:null,payloadHash:createHash("sha256").update(JSON.stringify(link)).digest("hex")};
  const items=Array.isArray(link.payments)?link.payments:[];
  const ids=[...new Set(items.map((item:any)=>String(item?.payment_id??item?.id??"")).filter(Boolean))];
  if(ids.length!==1)throw fail(ids.length>1?"RAZORPAY_PAYMENT_LINK_MULTIPLE_PAYMENTS_REQUIRES_REVIEW":"RAZORPAY_PAYMENT_LINK_PAID_WITHOUT_PAYMENT_REFERENCE",409);
  const payment=await razorpayApi(c,"/v1/payments/"+encodeURIComponent(ids[0]),"GET");
  if(payment?.id!==ids[0]||(payment.payment_link_id&&payment.payment_link_id!==input.paymentLinkId)||
   String(payment.amount)!==input.amountMinor||String(payment.currency).toUpperCase()!==input.currencyCode.toUpperCase())
   throw fail("RAZORPAY_PAYMENT_LINK_CAPTURE_IDENTITY_MISMATCH",409);
  if(payment.status!=="captured")return {status:"pending",providerReference:null,providerEventId:null,payloadHash:createHash("sha256").update(JSON.stringify({link,payment})).digest("hex")};
  return {status:"captured",providerReference:String(payment.id),
   providerEventId:"razorpay-payment-link-reconcile:"+input.paymentLinkId+":"+String(payment.id),
   payloadHash:createHash("sha256").update(JSON.stringify({link,payment})).digest("hex")};
 });
}

export async function cancelRazorpayPaymentLink(input:{
 keyId:string;keySecret:string;paymentLinkId:string;tenantId:string;paymentId:string;orderId:string;
 amountMinor:string;currencyCode:string;
 execute:<T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>)=>Promise<T>;
}){
 const before=await reconcileRazorpayPaymentLinkStatus(input);
 if(before.status!=="pending")return before;
 const c=credentials({keyId:input.keyId,keySecret:input.keySecret});
 await input.execute("provider.write",async({operationId})=>{
  const link=await razorpayApi(c,"/v1/payment_links/"+encodeURIComponent(input.paymentLinkId),"GET");
  const notes=link?.notes??{};
  if(link?.id!==input.paymentLinkId||notes.tenantId!==input.tenantId||notes.paymentId!==input.paymentId||notes.orderId!==input.orderId||
   !link.reference_id||notes.referenceId!==link.reference_id||String(link.amount)!==input.amountMinor||String(link.currency).toUpperCase()!==input.currencyCode.toUpperCase())
   throw fail("RAZORPAY_PAYMENT_LINK_CANCEL_IDENTITY_MISMATCH",409);
  const status=String(link.status??"").toLowerCase();
  if(status==="paid"||status==="expired"||status==="cancelled")return {operationId,status};
  await razorpayApi(c,"/v1/payment_links/"+encodeURIComponent(input.paymentLinkId)+"/cancel","POST",{}, "cancel-payment-link:"+input.paymentLinkId);
  return {operationId,status:"cancel_requested"};
 });
 return reconcileRazorpayPaymentLinkStatus(input);
}

export async function lookupRazorpayPaymentLinkByReference(input:{
 keyId:string;keySecret:string;tenantId:string;paymentId:string;orderId:string;referenceId:string;amountMinor:string;currencyCode:string;
 execute:<T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>)=>Promise<T>;
}){
 const c=credentials({keyId:input.keyId,keySecret:input.keySecret});
 return input.execute("provider.read",async()=>{
  const data=await razorpayApi(c,"/v1/payment_links?reference_id="+encodeURIComponent(input.referenceId),"GET");
  const matches=(data.items??[]).filter((x:any)=>x.reference_id===input.referenceId&&x.notes?.tenantId===input.tenantId&&
   x.notes?.paymentId===input.paymentId&&x.notes?.orderId===input.orderId&&x.notes?.referenceId===input.referenceId);
  if(matches.length>1)throw fail("RAZORPAY_PAYMENT_LINK_REFERENCE_COLLISION",409);
  if(!matches.length)return null;
  const link=matches[0];
  if(String(link.amount)!==input.amountMinor||String(link.currency).toUpperCase()!==input.currencyCode.toUpperCase())
   throw fail("RAZORPAY_PAYMENT_LINK_REFERENCE_AMOUNT_MISMATCH",409);
  const status=String(link.status??"").toLowerCase();
  return {paymentLinkId:String(link.id),checkoutUrl:typeof link.short_url==="string"?assertRazorpayUrl(link.short_url):null,
   expiresAt:Number.isFinite(Number(link.expire_by))?new Date(Number(link.expire_by)*1000).toISOString():null,
   status:["expired","cancelled"].includes(status)?"expired":status==="paid"?"paid":"pending"};
 });
}
