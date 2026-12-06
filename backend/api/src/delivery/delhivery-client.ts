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
 if(!/^\\d{6}$/.test(pincode))throw fail("DELHIVERY_PINCODE_INVALID",422);
 const payload=await requestWithCredentials(credentials,"/c/api/pin-codes/json/",{filter_codes:pincode});
 const entries=Array.isArray(payload?.delivery_codes)?payload.delivery_codes:[];
 const match=entries.find((item:any)=>String(item?.postal_code?.pin??"")===pincode);
 return {connectionVerified:true,pincode,serviceable:Boolean(match),provider:"delhivery"};
}
export async function checkDelhiveryPincodeServiceability(tenantId:string,pincode:string){
 if(!/^\\d{6}$/.test(pincode))throw fail("DELHIVERY_PINCODE_INVALID",422);
 const payload=await request(tenantId,"/c/api/pin-codes/json/",{filter_codes:pincode});
 const entries=Array.isArray(payload?.delivery_codes)?payload.delivery_codes:[];
 const match=entries.find((item:any)=>String(item?.postal_code?.pin??"")===pincode);
 if(!match)return {pincode,serviceable:false,prepaid:false,cod:false,pickup:false,provider:"delhivery"};
 const postal=match.postal_code??{};
 return {pincode,serviceable:true,prepaid:String(postal.pre_paid??"N").toUpperCase()==="Y",cod:String(postal.cash??"N").toUpperCase()==="Y",pickup:String(postal.pickup??"N").toUpperCase()==="Y",provider:"delhivery"};
}
export async function trackDelhiveryWaybill(tenantId:string,waybill:string,orderReference?:string){
 if(!/^[A-Za-z0-9-]{6,40}$/.test(waybill))throw fail("DELHIVERY_WAYBILL_INVALID",422);
 if(orderReference&&orderReference.length>50)throw fail("DELHIVERY_ORDER_REFERENCE_INVALID",422);
 const payload=await request(tenantId,"/api/v1/packages/json/",{waybill,...(orderReference?{ref_ids:orderReference}:{})});
 const shipments=Array.isArray(payload?.ShipmentData)?payload.ShipmentData:[];
 const shipment=shipments[0]?.Shipment??shipments[0]??null;
 if(!shipment)return {found:false,waybill,events:[]};
 const scans=Array.isArray(shipment?.Scans)?shipment.Scans:[];
 const events=scans.slice(0,100).map((scan:any,index:number)=>{
  const detail=scan?.ScanDetail??scan;
  return {eventId:String(detail?.Scan??detail?.ScanDateTime??index)+"|"+String(detail?.ScanDateTime??""),status:String(detail?.Scan??detail?.Status??"unknown").slice(0,80),note:String(detail?.Instructions??detail?.ScannedLocation??"").slice(0,500),occurredAt:detail?.ScanDateTime??null,location:detail?.ScannedLocation??null};
 });
 return {found:true,waybill:String(shipment?.AWB??waybill),orderReference:shipment?.ReferenceNo??orderReference??null,currentStatus:String(shipment?.Status?.Status??shipment?.Status??"unknown").slice(0,80),events};
}
