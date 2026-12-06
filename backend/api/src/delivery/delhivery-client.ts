import {getDelhiveryCredentials} from "./delhivery-credential-vault.js";
import type {DelhiveryEnvironment} from "./delhivery-credential-vault.js";

const RESPONSE_LIMIT=1024*1024;
const origin=(environment:DelhiveryEnvironment)=>environment==="production"?"https://track.delhivery.com":"https://staging-express.delhivery.com";
const fail=(code:string,statusCode=502)=>Object.assign(new Error(code),{statusCode});
async function boundedJson(response:Response){
 const reader=response.body?.getReader();if(!reader)throw fail("DELHIVERY_EMPTY_RESPONSE");
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>RESPONSE_LIMIT){await reader.cancel();throw fail("DELHIVERY_RESPONSE_TOO_LARGE");}chunks.push(part.value);}}finally{reader.releaseLock();}
 try{return JSON.parse(Buffer.concat(chunks.map(x=>Buffer.from(x))).toString("utf8"));}catch{throw fail("DELHIVERY_RESPONSE_INVALID_JSON");}
}
async function requestWithCredentials(credentials:{apiToken:string;environment:DelhiveryEnvironment},path:string,query:Record<string,string>){
 const url=new URL(path,origin(credentials.environment));
 for(const [key,value] of Object.entries(query))url.searchParams.set(key,value);
 const response=await fetch(url,{method:"GET",headers:{authorization:"Token "+credentials.apiToken,accept:"application/json"},signal:AbortSignal.timeout(15000)});
 if(!response.ok){await response.body?.cancel();throw fail(response.status===401||response.status===403?"DELHIVERY_AUTHENTICATION_FAILED":"DELHIVERY_PROVIDER_REQUEST_FAILED",response.status===401||response.status===403?401:502);}
 return boundedJson(response);
}
async function request(tenantId:string,path:string,query:Record<string,string>){return requestWithCredentials(await getDelhiveryCredentials(tenantId),path,query);}
export async function testDelhiveryCredentials(credentials:{apiToken:string;environment:DelhiveryEnvironment},pincode:string){
 if(!/^\d{6}$/.test(pincode))throw fail("DELHIVERY_PINCODE_INVALID",422);
 const payload=await requestWithCredentials(credentials,"/c/api/pin-codes/json/",{filter_codes:pincode});
 const entries=Array.isArray(payload?.delivery_codes)?payload.delivery_codes:[];
 const match=entries.find((item:any)=>String(item?.postal_code?.pin??"")===pincode);
 return {connectionVerified:true,pincode,serviceable:Boolean(match),provider:"delhivery"};
}
export async function checkDelhiveryPincodeServiceability(tenantId:string,pincode:string){
 if(!/^\d{6}$/.test(pincode))throw fail("DELHIVERY_PINCODE_INVALID",422);
 const payload=await request(tenantId,"/c/api/pin-codes/json/",{filter_codes:pincode});
 const entries=Array.isArray(payload?.delivery_codes)?payload.delivery_codes:[];
 const match=entries.find((item:any)=>String(item?.postal_code?.pin??"")===pincode);
 if(!match)return {pincode,serviceable:false,prepaid:false,cod:false,pickup:false,provider:"delhivery"};
 const postal=match.postal_code??{};
 return {pincode,serviceable:true,prepaid:String(postal.pre_paid??"N").toUpperCase()==="Y",cod:String(postal.cash??"N").toUpperCase()==="Y",pickup:String(postal.pickup??"N").toUpperCase()==="Y",provider:"delhivery"};
}
export async function trackDelhiveryWaybill(tenantId:string,waybill:string,orderReference?:string){
 if(!/^\d{8,20}$/.test(waybill))throw fail("DELHIVERY_WAYBILL_INVALID",422);
 if(orderReference&&orderReference.length>50)throw fail("DELHIVERY_ORDER_REFERENCE_INVALID",422);
 const payload=await request(tenantId,"/api/v1/packages/json/",{waybill,...(orderReference?{ref_ids:orderReference}:{})});
 const shipments=Array.isArray(payload?.ShipmentData)?payload.ShipmentData:[];
 const shipment=shipments[0]?.Shipment??shipments[0]??null;
 if(!shipment)return {found:false,waybill,events:[]};
 const scans=Array.isArray(shipment?.Scans)?shipment.Scans:[];
 const events=scans.slice(0,100).map((scan:any,index:number)=>{
  const detail=scan?.ScanDetail??scan;
  return {eventId:String(detail?.Scan??detail?.ScanDateTime??index)+"|"+String(detail?.ScanDateTime??""),status:String(detail?.Scan??detail?.Status??"unknown").slice(0,80),note:String(detail?.Instructions??detail?.ScannedLocation??"").slice(0,500),occurredAt:detail?.ScanDateTime??null,location:detail?.ScannedLocation??null,nslCode:String(detail?.NSLCode??detail?.StatusCode??detail?.NSL??"")};
 });
 const deferCodes=["EOD-74","EOD-15","EOD-11","EOD-3","EOD-16","EOD-6","ST-108"];const pendingDates=events.filter((event:any)=>deferCodes.includes(event.nslCode)&&event.occurredAt).map((event:any)=>String(event.occurredAt).slice(0,10)).sort();
 return {found:true,waybill:String(shipment?.AWB??waybill),orderReference:shipment?.ReferenceNo??orderReference??null,currentStatus:String(shipment?.Status?.Status??shipment?.Status??"unknown").slice(0,80),statusCode:String(shipment?.NSLCode??shipment?.StatusCode??shipment?.Status?.StatusCode??""),firstPendingDate:pendingDates[0]??null,events};
}

export type DelhiveryManifestInput={clientName:string;pickupLocation:string;sellerName:string;sellerGstTin:string;ewaybill?:string;orderId:string;orderDate:string;name:string;address:string;city:string;state:string;pincode:string;phone:string;country:string;paymentMode:"Prepaid"|"COD"|"Pickup";packageType?:"Pickup";codAmount:number;totalAmount:number;productsDescription:string;quantity:number;weightGrams:number;lengthCm:number;widthCm:number;heightCm:number;hsnCode:string;invoiceReference:string};
export async function manifestDelhiveryShipment(tenantId:string,input:DelhiveryManifestInput){
 const credentials=await getDelhiveryCredentials(tenantId);
 if(input.clientName!==credentials.clientName||/[&%#;\\]/.test(input.clientName)||input.sellerGstTin!==credentials.sellerGstTin||!input.sellerName.trim()||!input.pickupLocation.trim()||((input.totalAmount>50000&&!/^\d{12}$/.test(input.ewaybill??""))||(input.ewaybill!==undefined&&!/^\d{12}$/.test(input.ewaybill)))||!input.orderId.trim()||input.orderId.length>50||/[&%#;\\]/.test(input.orderId)||/[&%#;\\]/.test(input.pickupLocation)||!/^\d{4}-\d{2}-\d{2}$/.test(input.orderDate)||!/^\d{6}$/.test(input.pincode)||!/^\d{10}$/.test(input.phone.replace(/^\+91/,"").replace(/^91/,"").replace(/^0/,""))||!/^\d{4,8}(?:,\d{4,8})*$/.test(input.hsnCode)||!Number.isInteger(input.quantity)||input.quantity<1||input.quantity>5000||!Number.isFinite(input.totalAmount)||input.totalAmount<=0||!Number.isFinite(input.codAmount)||input.codAmount<0||input.codAmount>input.totalAmount||(input.paymentMode==="COD"?input.codAmount<=0:input.codAmount!==0)||!Number.isFinite(input.weightGrams)||input.weightGrams<=0||![input.lengthCm,input.widthCm,input.heightCm].every(v=>Number.isFinite(v)&&v>0)||!input.productsDescription.trim()||input.productsDescription.length>250||!input.invoiceReference.trim()||input.invoiceReference.length>50||!credentials.sellerGstTin)throw fail("DELHIVERY_MANIFEST_INPUT_INVALID",422);
 const shipment={name:input.name,add:input.address,city:input.city,state:input.state,country:input.country,pin:input.pincode,phone:input.phone,order:input.orderId,order_date:input.orderDate+" 00:00:00",payment_mode:input.paymentMode,...(input.packageType?{package_type:input.packageType}:{}),total_amount:String(input.totalAmount),cod_amount:String(input.codAmount),products_desc:input.productsDescription,quantity:String(input.quantity),weight:String(input.weightGrams),shipment_length:input.lengthCm,shipment_width:input.widthCm,shipment_height:input.heightCm,seller_name:input.sellerName,seller_gst_tin:credentials.sellerGstTin,hsn_code:input.hsnCode,...(input.ewaybill?{ewbn:input.ewaybill}:{}),invoice_reference:input.invoiceReference,waybill:""};
 const url=new URL("/api/cmu/create.json",origin(credentials.environment));
 const body=new URLSearchParams({format:"json",data:JSON.stringify({client:credentials.clientName,pickup_location:{name:input.pickupLocation},shipments:[shipment]})});
 const response=await fetch(url,{method:"POST",headers:{authorization:"Token "+credentials.apiToken,accept:"application/json","content-type":"application/json"},body:body.toString(),signal:AbortSignal.timeout(20000)});
 if(!response.ok){await response.body?.cancel();throw fail("DELHIVERY_MANIFEST_REQUEST_FAILED",response.status>=400&&response.status<500?422:502);}
 const payload=await boundedJson(response),pkg=Array.isArray(payload?.packages)?payload.packages[0]:null;
 const waybill=String(pkg?.waybill??"").trim();
 if(payload?.success!==true||!pkg||String(pkg.status??"").toLowerCase()!=="success"||!/^\d{8,20}$/.test(waybill))throw fail("DELHIVERY_MANIFEST_REJECTED",422);
 return {waybill,uploadId:String(payload.upload_wbn??""),providerStatus:String(pkg.status),reference:String(pkg.refnum??input.orderId),rawStatus:payload.status??null};
}
export async function createDelhiveryPickupRequest(tenantId:string,input:{pickupDate:string;pickupTime:string;pickupLocation:string;expectedPackageCount:number}){
 const credentials=await getDelhiveryCredentials(tenantId);
 const pickupInstant=Date.parse(input.pickupDate+"T"+input.pickupTime+"+05:30");
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.pickupDate)||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(input.pickupTime)||!Number.isFinite(pickupInstant)||pickupInstant<=Date.now()||!input.pickupLocation.trim()||!Number.isInteger(input.expectedPackageCount)||input.expectedPackageCount<1||input.expectedPackageCount>5000)throw fail("DELHIVERY_PICKUP_REQUEST_INVALID",422);
 const response=await fetch(new URL("/fm/request/new/",origin(credentials.environment)),{method:"POST",headers:{authorization:"Token "+credentials.apiToken,accept:"application/json","content-type":"application/json"},body:JSON.stringify({pickup_date:input.pickupDate,pickup_time:input.pickupTime,pickup_location:input.pickupLocation,expected_package_count:input.expectedPackageCount}),signal:AbortSignal.timeout(15000)});
 if(!response.ok){await response.body?.cancel();throw fail("DELHIVERY_PICKUP_REQUEST_FAILED",502);}
 const payload=await boundedJson(response),pickupId=String(payload?.pickup_id??payload?.pickupId??"").trim();
 if(!pickupId)throw fail("DELHIVERY_PICKUP_RESPONSE_INVALID",502);
 return {pickupId,status:String(payload?.status??"scheduled"),providerResponse:payload};
}
export async function downloadDelhiveryLabel(tenantId:string,waybill:string){
 if(!/^\d{8,20}$/.test(waybill))throw fail("DELHIVERY_WAYBILL_INVALID",422);
 const credentials=await getDelhiveryCredentials(tenantId),url=new URL("/api/p/packing_slip",origin(credentials.environment));
 url.searchParams.set("wbns",waybill);url.searchParams.set("pdf","True");
 const response=await fetch(url,{headers:{authorization:"Token "+credentials.apiToken,accept:"application/pdf"},signal:AbortSignal.timeout(15000)});
 if(!response.ok){await response.body?.cancel();throw fail("DELHIVERY_LABEL_DOWNLOAD_FAILED",502);}
 const contentType=response.headers.get("content-type")??"";
 if(!contentType.toLowerCase().includes("application/pdf")){await response.body?.cancel();throw fail("DELHIVERY_LABEL_CONTENT_TYPE_INVALID",502);}
 const reader=response.body?.getReader();if(!reader)throw fail("DELHIVERY_LABEL_EMPTY");
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>5*1024*1024){await reader.cancel();throw fail("DELHIVERY_LABEL_TOO_LARGE",502);}chunks.push(part.value);}}finally{reader.releaseLock();}
 return {bytes:Buffer.concat(chunks.map(x=>Buffer.from(x))),contentType};
}

export async function cancelDelhiveryWaybill(tenantId:string,waybill:string,orderReference?:string){
 const credentials=await getDelhiveryCredentials(tenantId);
 const tracking=await trackDelhiveryWaybill(tenantId,waybill,orderReference);
 if(!tracking.found)throw fail("DELHIVERY_SHIPMENT_NOT_FOUND",404);
 const current=tracking.currentStatus.toLowerCase();
 if(/picked|dispatched|out for delivery|delivered|cancelled|canceled|rto|returned|lost/.test(current))throw fail("DELHIVERY_CANCELLATION_NOT_ALLOWED_AFTER_PICKUP",409);
 const response=await fetch(new URL("/api/p/edit",origin(credentials.environment)),{method:"POST",headers:{authorization:"Token "+credentials.apiToken,accept:"application/json","content-type":"application/json"},body:JSON.stringify({waybill,cancellation:"true"}),signal:AbortSignal.timeout(15000)});
 if(!response.ok){await response.body?.cancel();throw fail("DELHIVERY_CANCELLATION_FAILED",502);}
 const payload=await boundedJson(response);
 const status=String(payload?.status??payload?.Status??"").toLowerCase();
 if(payload?.success===false||payload?.status===false||status==="false"||status==="failure"||payload?.error)throw fail("DELHIVERY_CANCELLATION_REJECTED",409);
 return {waybill,status:"cancellation_requested",providerResponse:payload};
}

export async function performDelhiveryNdrAction(tenantId:string,input:{waybill:string;action:"reattempt"|"edit_details"|"defer_delivery";name?:string;phone?:string;address?:string;deferredDate?:string}){
 const credentials=await getDelhiveryCredentials(tenantId),tracking=await trackDelhiveryWaybill(tenantId,input.waybill);
 if(!tracking.found)throw fail("DELHIVERY_NDR_SHIPMENT_NOT_FOUND",404);
 const statusCode=String(tracking.statusCode??"");
 if((input.action==="reattempt"||input.action==="defer_delivery")&&!/pending/i.test(tracking.currentStatus))throw fail("DELHIVERY_NDR_REQUIRES_PENDING_STATUS",409);
 if(input.action==="reattempt"&&!["EOD-74","EOD-15","EOD-104","EOD-43","EOD-86","EOD-11","EOD-16","EOD-69","EOD-6","ST-108"].includes(statusCode))throw fail("DELHIVERY_NDR_REATTEMPT_STATUS_NOT_ALLOWED",409);
 if(input.action==="defer_delivery"){const allowed=["EOD-74","EOD-15","EOD-11","EOD-3","EOD-16","EOD-6","ST-108"];if(!allowed.includes(statusCode))throw fail("DELHIVERY_NDR_DEFER_STATUS_NOT_ALLOWED",409);if(!input.deferredDate||!/^\d{4}-\d{2}-\d{2}$/.test(input.deferredDate)||!tracking.firstPendingDate)throw fail("DELHIVERY_NDR_FIRST_PENDING_DATE_UNAVAILABLE",409);const pendingDate=String(tracking.firstPendingDate).slice(0,10),pendingTime=Date.parse(pendingDate+"T00:00:00Z"),requestedTime=Date.parse(input.deferredDate+"T00:00:00Z");if(!Number.isFinite(pendingTime)||!Number.isFinite(requestedTime)||new Date(pendingTime).toISOString().slice(0,10)!==pendingDate||new Date(requestedTime).toISOString().slice(0,10)!==input.deferredDate)throw fail("DELHIVERY_NDR_DEFER_DATE_INVALID",422);const maxDate=new Date(pendingTime+6*86400000).toISOString().slice(0,10);const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date());if(input.deferredDate<today||input.deferredDate>maxDate)throw fail("DELHIVERY_NDR_DEFER_DATE_OUT_OF_RANGE",422);}
 if(input.action==="edit_details"&&!/pending/i.test(tracking.currentStatus))throw fail("DELHIVERY_NDR_EDIT_REQUIRES_PENDING_STATUS",409);
 if(input.action==="edit_details"&&![input.name,input.phone,input.address].some(v=>Boolean(v?.trim())))throw fail("DELHIVERY_NDR_EDIT_DETAILS_REQUIRED",422);
 const phoneDigits=input.phone?.replace(/\D/g,"")??"";const normalizedPhone=phoneDigits.length===12&&phoneDigits.startsWith("91")?phoneDigits.slice(2):phoneDigits.length===11&&phoneDigits.startsWith("0")?phoneDigits.slice(1):phoneDigits;if(input.phone&&!/^[6-9]\d{9}$/.test(normalizedPhone))throw fail("DELHIVERY_NDR_PHONE_INVALID",422);
 const payload={waybill:input.waybill,act:input.action==="reattempt"?"RE-ATTEMPT":input.action==="defer_delivery"?"DEFER_DLV":"EDIT_DETAILS",...(input.action==="defer_delivery"?{deferred_date:input.deferredDate}:{}),...(input.name?{name:input.name.trim().slice(0,120)}:{}),...(input.phone?{phone:normalizedPhone}:{}),...(input.address?{add:input.address.trim().slice(0,300)}:{})};
 const response=await fetch(new URL("/api/p/update",origin(credentials.environment)),{method:"POST",headers:{authorization:"Token "+credentials.apiToken,accept:"application/json","content-type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
 if(!response.ok){await response.body?.cancel();throw fail("DELHIVERY_NDR_ACTION_FAILED",502);}
 const result=await boundedJson(response),uplId=String(result?.upl_id??result?.upload_id??result?.upload_wbn??result?.request_id??"").trim();
 if(!uplId||result?.success===false)throw fail("DELHIVERY_NDR_ACTION_RESPONSE_INVALID",502);
 return {waybill:input.waybill,action:input.action,providerActionId:uplId,status:"submitted",providerResponse:result};
}

export async function getDelhiveryNdrActionStatus(tenantId:string,providerActionId:string){
 if(!/^UPL[A-Za-z0-9_-]{6,80}$/.test(providerActionId))throw fail("DELHIVERY_NDR_PROVIDER_ACTION_ID_INVALID",422);
 const credentials=await getDelhiveryCredentials(tenantId),url=new URL("/api/cmu/get_bulk_upl",origin(credentials.environment));
 url.searchParams.set("UPL",providerActionId);url.searchParams.set("verbose","true");
 const response=await fetch(url,{headers:{authorization:"Token "+credentials.apiToken,accept:"application/json"},signal:AbortSignal.timeout(15000)});
 if(!response.ok){await response.body?.cancel();throw fail("DELHIVERY_NDR_STATUS_REQUEST_FAILED",502);}
 const payload=await boundedJson(response);
 const success=Array.isArray(payload?.success_wbns)?payload.success_wbns:[];
 const failed=Array.isArray(payload?.failed_wbns)?payload.failed_wbns:[];
 return {providerActionId,status:String(payload?.status??"unknown"),remark:String(payload?.remark??""),success,failed,completed:success.length+failed.length>0,providerResponse:payload};
}
