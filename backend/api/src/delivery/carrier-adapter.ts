import {createHash,randomUUID} from "node:crypto";
import {getDelhiveryCredentials,checkDelhiveryPincodeServiceability,manifestDelhiveryShipment,trackDelhiveryWaybill,downloadDelhiveryLabel,createDelhiveryPickupRequest,cancelDelhiveryWaybill,performDelhiveryNdrAction,getDelhiveryNdrActionStatus} from "./delhivery-client.js";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createShiprocketOrder,assignShiprocketAwb,requestShiprocketPickup,generateShiprocketLabel,trackShiprocketAwb,trackShiprocketShipment,getShiprocketShipmentDetails,checkShiprocketServiceability,mapShiprocketOrder,findShiprocketOrderByChannelOrderId,listShiprocketNdr,getShiprocketNdrDetails,actShiprocketNdr,cancelShiprocketShipmentByAwb,ShiprocketOrderInput} from "./shiprocket-client.js";

const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type CarrierConfig={baseUrl:string;apiKey:string;supportsShipmentCreate:boolean;supportsTracking:boolean;supportsLabels:boolean;supportsIdempotencyKey?:boolean;shipmentLookupPath?:string;statusMap?:Record<string,string>;webhookFieldMap?:{eventId:string;trackingCode:string;status:string;note?:string};headers?:Record<string,string>};
function config(tenantId:string,carrierCode:string):CarrierConfig{
 let all:any={};try{all=JSON.parse(process.env.DELIVERY_CARRIER_ADAPTERS_JSON??"{}");}catch{throw fail("DELIVERY_CARRIER_CONFIGURATION_INVALID",503);}
 const c=all?.[tenantId]?.[carrierCode] as CarrierConfig|undefined;
 if(!c||!c.apiKey||!c.baseUrl)throw fail("DELIVERY_CARRIER_NOT_CONFIGURED",503);
 let u:URL;try{u=new URL(c.baseUrl);}catch{throw fail("DELIVERY_CARRIER_URL_INVALID",503);}
 if(u.protocol!=="https:"||u.username||u.password)throw fail("DELIVERY_CARRIER_URL_MUST_BE_HTTPS",503);
 if(c.shipmentLookupPath&&(!c.shipmentLookupPath.includes("{reference}")||c.shipmentLookupPath.startsWith("http")))throw fail("DELIVERY_CARRIER_LOOKUP_PATH_INVALID",503);
 if(c.webhookFieldMap&&Object.values(c.webhookFieldMap).some(v=>typeof v!=="string"||! /^[A-Za-z0-9_.]+$/.test(v)||v.split(".").some(k=>["__proto__","prototype","constructor"].includes(k))))throw fail("DELIVERY_CARRIER_WEBHOOK_FIELD_MAP_INVALID",503);
 if(c.statusMap&&Object.values(c.statusMap).some(v=>!["accepted","picked_up","in_transit","delivered","failed","returned"].includes(v)))throw fail("DELIVERY_CARRIER_STATUS_MAP_INVALID",503);
 return {...c,baseUrl:u.toString().replace(/\/$/,"")};
}
function safeUrl(value:string,base:string){let u:URL;try{u=new URL(value,base);}catch{throw fail("CARRIER_INVALID_LABEL_URL",502);}
 if(u.protocol!=="https:"||u.username||u.password||u.origin!==new URL(base).origin)throw fail("CARRIER_UNTRUSTED_LABEL_URL",502);return u.toString();}
async function readBoundedBytes(response:Response,limit:number){
 const length=Number(response.headers.get("content-length")??"0");
 if(Number.isFinite(length)&&length>limit)throw fail("CARRIER_RESPONSE_TOO_LARGE",502);
 if(!response.body)return new Uint8Array();
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{while(true){const next=await reader.read();if(next.done)break;total+=next.value.byteLength;
  if(total>limit){await reader.cancel();throw fail("CARRIER_RESPONSE_TOO_LARGE",502);}chunks.push(next.value);}}
 finally{reader.releaseLock();}
 const merged=new Uint8Array(total);let offset=0;for(const chunk of chunks){merged.set(chunk,offset);offset+=chunk.byteLength;}
 return merged;
}
async function readBoundedJson(response:Response,limit=65536){
 const bytes=await readBoundedBytes(response,limit);
 if(!bytes.byteLength){if(response.ok)throw fail("CARRIER_RESPONSE_BODY_REQUIRED",502);return null;}
 let value:any;try{value=JSON.parse(new TextDecoder().decode(bytes));}catch{throw fail("CARRIER_RESPONSE_JSON_INVALID",502);}
 if(!value||typeof value!=="object"||Array.isArray(value))throw fail("CARRIER_RESPONSE_OBJECT_REQUIRED",502);
 return value;
}
function ambiguousCarrierStatus(status:number){return status===408||status===409||status===425||status===429||status>=500||status<200;}
async function request(c:CarrierConfig,path:string,method:"POST"|"GET",body?:unknown,key?:string){
 const url=new URL(path.replace(/^\\//,""),c.baseUrl+"/");
 if(url.origin!==new URL(c.baseUrl).origin)throw fail("CARRIER_ENDPOINT_ORIGIN_MISMATCH",502);
 const response=await fetch(url,{method,headers:{"accept":"application/json","authorization":"Bearer "+c.apiKey,...(body?{"content-type":"application/json"}:{}),...(key?{"idempotency-key":key}:{}),...(c.headers??{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 const data=await readBoundedJson(response);
 return {status:response.status,ok:response.ok,ambiguous:ambiguousCarrierStatus(response.status),data};
}
async function submitShiprocketPickupSafely(tenantId:string,storeId:string,shipmentId:string,providerShipmentId:number){
 const claimed=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`UPDATE delivery.carrier_shipments
  SET provider_status='pickup_request_started',last_error=NULL,updated_at=now()
  WHERE tenant_id=:t AND store_id=:s AND id=:id AND carrier_code='shiprocket'
   AND provider_shipment_id=:providerShipmentId AND pickup_requested_at IS NULL
   AND COALESCE(provider_status,'') NOT IN ('pickup_request_started','pickup_request_outcome_unknown','pickup_requested','cancellation_started','cancellation_outcome_unknown','cancellation_requested','cancelled','ndr_action_started','ndr_action_outcome_unknown')
  RETURNING id`,{replacements:{t:tenantId,s:storeId,id:shipmentId,providerShipmentId:String(providerShipmentId)},type:QueryTypes.SELECT,transaction:tx}));
 if(!claimed.length)throw fail("SHIPROCKET_PICKUP_REQUEST_ALREADY_CLAIMED_OR_NOT_ELIGIBLE",409);
 try{
  const result=await requestShiprocketPickup(tenantId,providerShipmentId);
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET pickup_requested_at=COALESCE(pickup_requested_at,now()),provider_status='pickup_requested',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status='pickup_request_started'`,{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  return result;
 }catch(error){
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET provider_status='pickup_request_outcome_unknown',last_error=:error,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status='pickup_request_started'`,{replacements:{error:error instanceof Error?error.message.slice(0,120):"SHIPROCKET_PICKUP_REQUEST_FAILED",t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  throw error;
 }
}
export async function reconcileCarrierShipment(tenantId:string,storeId:string,shipmentId:string,allowManualReview=false){
 const row=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,delivery_id,exchange_fulfilment_id,carrier_code,status,idempotency_key,provider_order_id,provider_shipment_id,provider_channel_order_id,tracking_code,courier_id,pickup_requested_at,provider_status FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE",{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!row.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
 const shipment=row[0];if(["created","label_ready","tracking"].includes(shipment.status))return {shipmentId,status:shipment.status,providerShipmentId:shipment.provider_shipment_id,replayed:true};
 if(shipment.carrier_code==="shiprocket"){
  if(!shipment.provider_shipment_id){
   if(!shipment.provider_channel_order_id)return {shipmentId,status:shipment.status,providerOrderId:shipment.provider_order_id??null,providerShipmentId:null,manualReview:true,retrySafe:false,reason:"SHIPROCKET_PROVIDER_REFERENCE_MISSING"};
   const matches=await findShiprocketOrderByChannelOrderId(tenantId,String(shipment.provider_channel_order_id));
   if(matches.length!==1||!matches[0].providerOrderId||!/^\d+$/.test(matches[0].providerShipmentId)||Number(matches[0].providerShipmentId)<=0||matches[0].shipmentCount!==1)return {shipmentId,status:shipment.status,providerOrderId:shipment.provider_order_id??null,providerShipmentId:null,manualReview:true,retrySafe:false,reason:matches.length>1||matches[0]?.shipmentCount>1?"SHIPROCKET_CHANNEL_ORDER_REFERENCE_NOT_UNIQUE":"SHIPROCKET_ORDER_LOOKUP_NOT_CONFIRMED"};
   const found=matches[0];
   if(found.channelOrderId!==String(shipment.provider_channel_order_id)||shipment.provider_order_id&&String(shipment.provider_order_id)!==found.providerOrderId)throw fail("SHIPROCKET_CHANNEL_ORDER_IDENTITY_MISMATCH",409);
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_order_id=:orderId,provider_shipment_id=:shipmentId,tracking_code=COALESCE(NULLIF(:tracking,''),tracking_code),provider_status='order_recovered_by_channel_reference',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",
    {replacements:{orderId:found.providerOrderId,shipmentId:found.providerShipmentId,tracking:found.trackingCode,t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
   shipment.provider_order_id=found.providerOrderId;shipment.provider_shipment_id=found.providerShipmentId;if(found.trackingCode)shipment.tracking_code=found.trackingCode;
  }
  const details=await getShiprocketShipmentDetails(tenantId,Number(shipment.provider_shipment_id));
  const data=details.data??details;
  if(String(data.id??"")!==String(shipment.provider_shipment_id)||String(data.order_id??"")!==String(shipment.provider_order_id??""))
   throw fail("SHIPROCKET_RECONCILIATION_IDENTITY_MISMATCH",409);
  let awb=String(data.awb??data.awb_code??shipment.tracking_code??"").trim();
  let courier=String(data.courier??data.courier_name??"").trim()||null;
  let providerStatus=String(data.status??data.shipment_status??"shipment_found").slice(0,40);
  let labelUrl=data.label_url??data.labelUrl??null;
  let pickupRequestedAt=shipment.pickup_requested_at??data.pickup_generated_date??null;
  if(!awb){
   const assigned=await assignShiprocketAwb(tenantId,Number(shipment.provider_shipment_id),shipment.courier_id==null?undefined:Number(shipment.courier_id));
   awb=assigned.awb;courier=assigned.courierName??courier;providerStatus="awb_assigned";
  }
  const providerStatusCode=Number(data.status_code??data.shipment_status_id??data.status);
  const pickupAlreadyScheduled=Boolean(data.pickup_generated_date||data.pickup_token_number||([3,4,5,6,7,9,10,15,17,18,19,21,22,27,42].includes(providerStatusCode)));
  if(["pickup_request_started","pickup_request_outcome_unknown"].includes(String(shipment.provider_status??"")))return {shipmentId,status:String(shipment.provider_status),providerOrderId:shipment.provider_order_id,providerShipmentId:shipment.provider_shipment_id,reconciled:false,retrySafe:false,reason:"SHIPROCKET_PICKUP_RECOVERY_REQUIRED"};
  if(!pickupRequestedAt&&!pickupAlreadyScheduled){await submitShiprocketPickupSafely(tenantId,storeId,String(shipment.id),Number(shipment.provider_shipment_id));pickupRequestedAt=new Date().toISOString();providerStatus="pickup_requested";}
  if(!labelUrl){
   const label=await generateShiprocketLabel(tenantId,Number(shipment.provider_shipment_id));
   labelUrl=label.labelUrl;
  }
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET tracking_code=:awb,courier_name=:courier,provider_status=:providerStatus,label_url=COALESCE(:label,label_url),pickup_requested_at=COALESCE(pickup_requested_at,:pickupAt),status=CASE WHEN :awb<>'' AND COALESCE(:label,label_url) IS NOT NULL THEN 'label_ready' WHEN :awb<>'' THEN 'created' ELSE status END,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND COALESCE(provider_status,'') NOT IN ('ndr_action_started','ndr_action_outcome_unknown','ndr_reattempt_requested','ndr_deferred','ndr_details_update_requested','pickup_request_started','pickup_request_outcome_unknown')",
    {replacements:{awb,courier,providerStatus,label:labelUrl,pickupAt:pickupRequestedAt,t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.delivery_id&&awb)await sequelize.query("UPDATE delivery.deliveries SET tracking_code=:awb,updated_at=now() WHERE tenant_id=:t AND id=:d",
    {replacements:{awb,t:tenantId,d:shipment.delivery_id},transaction:tx});
  });
  return {shipmentId,status:labelUrl?"label_ready":"created",providerOrderId:shipment.provider_order_id,providerShipmentId:shipment.provider_shipment_id,trackingCode:awb,courierName:courier,providerStatus,pickupRequestedAt,reconciled:true,retrySafe:false};
 }
 if(shipment.carrier_code==="delhivery"){
  const waybill=String(shipment.tracking_code??shipment.provider_shipment_id??"");
  if(!/^\d{8,20}$/.test(waybill))return {shipmentId,status:shipment.status,manualReview:true,retrySafe:false,reason:"DELHIVERY_WAYBILL_NOT_PERSISTED_PROVIDER_LOOKUP_REQUIRED"};
  const tracking=await trackDelhiveryWaybill(tenantId,waybill,String(shipment.provider_channel_order_id??""));
  if(!tracking.found)return {shipmentId,status:shipment.status,manualReview:true,retrySafe:false,reason:"DELHIVERY_TRACKING_NOT_FOUND"};
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET tracking_code=:waybill,provider_shipment_id=:waybill,provider_status=:providerStatus,status='tracking',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",
    {replacements:{waybill:tracking.waybill,providerStatus:tracking.currentStatus,t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.delivery_id)await sequelize.query("UPDATE delivery.deliveries SET tracking_code=:waybill,updated_at=now() WHERE tenant_id=:t AND id=:d",
    {replacements:{waybill:tracking.waybill,t:tenantId,d:shipment.delivery_id},transaction:tx});
  });
  return {shipmentId,status:"tracking",trackingCode:tracking.waybill,providerStatus:tracking.currentStatus,reconciled:true,retrySafe:false};
 }
 const operatorReview=shipment.status==="manual_review"&&allowManualReview;
 if(!["creating","outcome_unknown"].includes(shipment.status)&&!operatorReview)return {shipmentId,status:shipment.status,manualReview:true};
 const cfgRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT carrier_code FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 const c=config(tenantId,String(cfgRows[0]?.carrier_code??""));
 if(!c.shipmentLookupPath)return {shipmentId,status:"lookup_not_configured",retrySafe:Boolean(c.supportsIdempotencyKey)};
 const result=await request(c,c.shipmentLookupPath.replace("{reference}",encodeURIComponent(shipment.idempotency_key)),"GET");
 if(result.status===404)return {shipmentId,status:"not_found_yet",retrySafe:Boolean(c.supportsIdempotencyKey)};
 if(!result.ok)throw fail("CARRIER_SHIPMENT_LOOKUP_FAILED",502);
 const data=result.data?.shipment??result.data?.item??result.data;
 if(String(data?.reference??"")!==String(shipment.idempotency_key)&&(shipment.delivery_id?String(data?.metadata?.deliveryId??"")!==String(shipment.delivery_id):String(data?.metadata?.exchangeFulfilmentId??"")!==String(shipment.exchange_fulfilment_id)))throw fail("CARRIER_SHIPMENT_LOOKUP_IDENTITY_MISMATCH",409);
 const providerId=String(data?.shipmentId??data?.id??"").trim(),tracking=String(data?.trackingCode??"").trim();
 if(!providerId||providerId.length>180||!tracking||tracking.length>80)throw fail("CARRIER_SHIPMENT_LOOKUP_RESPONSE_INVALID",502);
 const label=data?.labelUrl?safeUrl(String(data.labelUrl),c.baseUrl):null;
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,provider_shipment_id=:providerId,tracking_code=:tracking,label_url=:label,provider_payload_hash=:hash,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:label?"label_ready":"created",providerId,tracking,label,hash:createHash("sha256").update(JSON.stringify(data)).digest("hex"),t:tenantId,id:shipmentId},transaction:tx});
  if(shipment.delivery_id)await sequelize.query("UPDATE delivery.deliveries SET tracking_code=:tracking,updated_at=now() WHERE tenant_id=:t AND id=:d",{replacements:{tracking,t:tenantId,d:shipment.delivery_id},transaction:tx});
  if(shipment.exchange_fulfilment_id)await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET carrier_code=:carrier,tracking_code=:tracking,status='shipped',dispatched_at=COALESCE(dispatched_at,now()),updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{carrier:String(cfgRows[0]?.carrier_code??""),tracking,t:tenantId,id:shipment.exchange_fulfilment_id},transaction:tx});
 });
 return {shipmentId,providerShipmentId:providerId,trackingCode:tracking,labelUrl:label,status:label?"label_ready":"created",reconciled:true};
}
export async function getShiprocketCourierOptions(tenantId:string,input:{pickupPostcode:string;deliveryPostcode:string;weight:number;cod:boolean;declaredValue?:number}){
 return checkShiprocketServiceability(tenantId,input);
}
export type CarrierPackageDetails={weightKg:number;lengthCm:number;widthCm:number;heightCm:number;pickupLocation:string;courierId:number|null;ewaybill?:string|null};
export async function createCarrierShipment(tenantId:string,storeId:string,deliveryId:string,carrierCode:string,actorId:string,packageDetails:CarrierPackageDetails){
 const nativeShiprocket=carrierCode==="shiprocket",nativeDelhivery=carrierCode==="delhivery";
 const c=nativeShiprocket||nativeDelhivery?({} as CarrierConfig):config(tenantId,carrierCode);
 if(!nativeShiprocket&&!nativeDelhivery&&!c.supportsShipmentCreate)throw fail("CARRIER_SHIPMENT_CREATE_UNSUPPORTED",422);
 if(!Number.isFinite(packageDetails.weightKg)||packageDetails.weightKg<=0||packageDetails.weightKg>1000||![packageDetails.lengthCm,packageDetails.widthCm,packageDetails.heightCm].every(v=>Number.isFinite(v)&&v>0&&v<=500)||!packageDetails.pickupLocation.trim()||packageDetails.pickupLocation.trim().length>100||!(packageDetails.courierId===null||(Number.isInteger(packageDetails.courierId)&&packageDetails.courierId>0&&packageDetails.courierId<=100000)))throw fail("CARRIER_PACKAGE_DETAILS_INVALID",422);
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const d=await sequelize.query<any>(`SELECT d.id,d.tracking_code AS "trackingCode",d.status,d.address_snapshot AS address,
   d.recipient_name AS "recipientName",d.recipient_phone AS "recipientPhone",o.order_number AS "orderNumber",
   o.placed_at AS "placedAt",o.subtotal_minor AS "subtotalMinor",o.total_minor AS "totalMinor",o.payment_method AS "paymentMethod",
   cu.display_name AS "customerName",cu.email AS "customerEmail",cu.phone AS "customerPhone",
   st.name AS "storeName",s.id AS "storeId",
   (SELECT COALESCE(jsonb_agg(jsonb_build_object('name',ol.product_name,'sku',ol.sku,'quantity',ol.quantity,'unit_price_minor',ol.unit_price_minor,'total_minor',ol.total_minor,'tax_bps',(ol.cgst_bps+ol.sgst_bps+ol.igst_bps+ol.cess_bps),'hsn_sac_code',ol.hsn_sac_code) ORDER BY ol.line_number),'[]'::jsonb) FROM commerce.order_lines ol WHERE ol.order_id=o.id AND ol.tenant_id=o.tenant_id) AS "orderItems"
   FROM delivery.deliveries d JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
   JOIN commerce.customers cu ON cu.id=o.customer_id AND cu.tenant_id=o.tenant_id
   JOIN store.stores st ON st.id=d.store_id AND st.tenant_id=d.tenant_id
   JOIN store.stores s ON s.id=d.store_id AND s.tenant_id=d.tenant_id
   WHERE d.tenant_id=:t AND d.store_id=:s AND d.id=:d FOR UPDATE OF d`,
   {replacements:{t:tenantId,s:storeId,d:deliveryId},type:QueryTypes.SELECT,transaction:tx});
  if(!d.length)throw fail("DELIVERY_NOT_FOUND",404);
  const old=await sequelize.query<any>(`SELECT id,status,provider_shipment_id AS "providerShipmentId",tracking_code AS "trackingCode",
   label_url AS "labelUrl",last_error AS "lastError" FROM delivery.carrier_shipments
   WHERE tenant_id=:t AND delivery_id=:d AND carrier_code=:c FOR UPDATE`,
   {replacements:{t:tenantId,d:deliveryId,c:carrierCode},type:QueryTypes.SELECT,transaction:tx});
  if(old.length&&["created","label_ready","tracking"].includes(old[0].status))return {replayed:true,shipment:old[0],delivery:d[0]};
  const key="delivery-carrier:"+tenantId+":"+deliveryId+":"+carrierCode;
  if(old.length&&["creating","outcome_unknown","manual_review"].includes(old[0].status))return {replayed:false,reconcileFirst:true,shipment:old[0],delivery:d[0],key};
  const row=old[0]??(await sequelize.query<any>(`INSERT INTO delivery.carrier_shipments
   (tenant_id,store_id,delivery_id,carrier_code,idempotency_key,status,requested_by,package_weight_kg,package_length_cm,package_width_cm,package_height_cm,pickup_location,courier_id)
   VALUES(:t,:s,:d,:c,:key,'creating',:u,:weight,:length,:width,:height,:pickup,:courier) RETURNING id,status`,
   {replacements:{t:tenantId,s:storeId,d:deliveryId,c:carrierCode,key,u:actorId,weight:packageDetails.weightKg,length:packageDetails.lengthCm,width:packageDetails.widthCm,height:packageDetails.heightCm,pickup:packageDetails.pickupLocation.trim(),courier:packageDetails.courierId},type:QueryTypes.SELECT,transaction:tx}))[0];
  await sequelize.query(`UPDATE delivery.carrier_shipments SET status='creating',attempts=attempts+1,last_error=NULL,
   package_weight_kg=:weight,package_length_cm=:length,package_width_cm=:width,package_height_cm=:height,pickup_location=:pickup,courier_id=:courier,updated_at=now()
   WHERE tenant_id=:t AND id=:id`,{replacements:{t:tenantId,id:row.id,weight:packageDetails.weightKg,length:packageDetails.lengthCm,width:packageDetails.widthCm,height:packageDetails.heightCm,pickup:packageDetails.pickupLocation.trim(),courier:packageDetails.courierId},transaction:tx});
  return {replayed:false,shipment:row,delivery:d[0],key};
 });
 if(claim.replayed)return claim.shipment;
 if((claim as any).reconcileFirst){const recovered=await reconcileCarrierShipment(tenantId,storeId,claim.shipment.id);if(["created","label_ready","tracking"].includes(String((recovered as any).status)))return recovered;if(nativeShiprocket)throw fail("SHIPROCKET_SHIPMENT_MANUAL_REVIEW_REQUIRED",409);if(nativeDelhivery)throw fail("DELHIVERY_SHIPMENT_MANUAL_REVIEW_REQUIRED",409);if(!c.supportsIdempotencyKey)throw fail("CARRIER_SHIPMENT_REQUIRES_PROVIDER_LOOKUP_OR_IDEMPOTENCY",409);await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,attempts=attempts+1,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:"creating",t:tenantId,id:claim.shipment.id},transaction:tx}));}
 const d=claim.delivery,addr=typeof d.address==="string"?JSON.parse(d.address):d.address;
 if(nativeShiprocket){
  const addressLine=[addr?.line1,addr?.line2,addr?.locality].filter(Boolean).join(", ");
  const name=String(d.recipientName??d.customerName??"").trim();
  const phone=String(d.recipientPhone??d.customerPhone??"").trim();
  const email=String(d.customerEmail??"").trim();
  const stateCodes:Record<string,string>={AP:"Andhra Pradesh",AR:"Arunachal Pradesh",AS:"Assam",BR:"Bihar",CG:"Chhattisgarh",GA:"Goa",GJ:"Gujarat",HR:"Haryana",HP:"Himachal Pradesh",JH:"Jharkhand",KA:"Karnataka",KL:"Kerala",MP:"Madhya Pradesh",MH:"Maharashtra",MN:"Manipur",ML:"Meghalaya",MZ:"Mizoram",NL:"Nagaland",OD:"Odisha",PB:"Punjab",RJ:"Rajasthan",SK:"Sikkim",TN:"Tamil Nadu",TS:"Telangana",TR:"Tripura",UP:"Uttar Pradesh",UK:"Uttarakhand",WB:"West Bengal",AN:"Andaman and Nicobar Islands",CH:"Chandigarh",DN:"Dadra and Nagar Haveli and Daman and Diu",DL:"Delhi",JK:"Jammu and Kashmir",LA:"Ladakh",LD:"Lakshadweep",PY:"Puducherry"};
  const stateCode=String(addr?.stateCode??"").trim().toUpperCase();
  const state=String(addr?.stateName??stateCodes[stateCode]??"").trim();
  const city=String(addr?.city??"").trim();
  const postcode=String(addr?.postalCode??"").trim();
  const items=(d.orderItems??[]).map((item:any)=>({
   name:String(item.name??"").trim(),sku:String(item.sku??"").trim(),
   units:Number(item.quantity),sellingPrice:Number(BigInt(String(item.unit_price_minor??"0")))/100,
   tax:Number(item.tax_bps??0)/100
  }));
  const input:ShiprocketOrderInput={
   orderId,orderDate:new Date(d.placedAt).toISOString().slice(0,10),
   pickupLocation:packageDetails.pickupLocation.trim(),billingCustomerName:name,
   billingAddress:addressLine,billingCity:city,billingPincode:postcode,billingState:state,
   billingCountry:"India",billingEmail:email,billingPhone:phone,shippingIsBilling:true,
   orderItems:items,paymentMethod:d.paymentMethod==="cash_on_delivery"?"COD":"Prepaid",
   subTotal:Number(BigInt(String(d.subtotalMinor??"0")))/100,
   length:packageDetails.lengthCm,breadth:packageDetails.widthCm,height:packageDetails.heightCm,weight:packageDetails.weightKg
  };
  let requestStarted=false;
  try{
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_channel_order_id=:channelOrderId,provider_status='order_create_requested',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{channelOrderId:input.orderId,t:tenantId,id:claim.shipment.id},transaction:tx}));
   mapShiprocketOrder(input);
   requestStarted=true;
   const order=await createShiprocketOrder(tenantId,input);
   await withTenantTransaction(tenantId,tx=>sequelize.query(
    "UPDATE delivery.carrier_shipments SET provider_order_id=:orderId,provider_shipment_id=:shipmentId,provider_status='order_created',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{orderId:order.orderId,shipmentId:order.shipmentId,t:tenantId,id:claim.shipment.id},transaction:tx}));
   const awb=await assignShiprocketAwb(tenantId,Number(order.shipmentId),packageDetails.courierId??undefined);
   await withTenantTransaction(tenantId,tx=>sequelize.query(
    "UPDATE delivery.carrier_shipments SET tracking_code=:awb,courier_name=:courier,provider_status='awb_assigned',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{awb:awb.awb,courier:awb.courierName,t:tenantId,id:claim.shipment.id},transaction:tx}));
   await submitShiprocketPickupSafely(tenantId,storeId,claim.shipment.id,Number(order.shipmentId));
   await withTenantTransaction(tenantId,tx=>sequelize.query(
    "UPDATE delivery.carrier_shipments SET pickup_requested_at=now(),provider_status='pickup_requested',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{t:tenantId,id:claim.shipment.id},transaction:tx}));
   const label=await generateShiprocketLabel(tenantId,Number(order.shipmentId));
   const labelUrl=label.labelUrl?String(label.labelUrl):null;
   await withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,label_url=:label,provider_status='label_ready',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",
     {replacements:{status:labelUrl?"label_ready":"created",label:labelUrl,t:tenantId,id:claim.shipment.id},transaction:tx});
    await sequelize.query("UPDATE delivery.deliveries SET tracking_code=:awb,updated_at=now() WHERE tenant_id=:t AND id=:d",
     {replacements:{awb:awb.awb,t:tenantId,d:deliveryId},transaction:tx});
   });
   return {shipmentId:claim.shipment.id,providerOrderId:order.orderId,providerShipmentId:order.shipmentId,
    trackingCode:awb.awb,courierName:awb.courierName,labelUrl,status:labelUrl?"label_ready":"created"};
  }catch(error:any){
   await withTenantTransaction(tenantId,tx=>sequelize.query(
    "UPDATE delivery.carrier_shipments SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{status:requestStarted?"outcome_unknown":"failed",error:String(error?.message??"SHIPROCKET_BOOKING_FAILED").slice(0,100),t:tenantId,id:claim.shipment.id},transaction:tx}));
   throw error;
  }
 }
 if(nativeDelhivery){
  let requestStarted=false;
  try{
   const credentials=await getDelhiveryCredentials(tenantId);
   const safeText=(value:string)=>value.replace(/&/g,"and").replace(/#/g," No. ").replace(/%/g,"").replace(/;/g,",").replace(/\\\\/g,"/").trim();
   const addressLine=safeText([addr?.line1,addr?.line2,addr?.locality].filter(Boolean).join(", "));
   const name=safeText(String(d.recipientName??d.customerName??"")),rawPhone=String(d.recipientPhone??d.customerPhone??"").replace(/[^0-9+]/g,"");
   const phone=rawPhone.replace(/^\+91/,"").replace(/^91/,"").replace(/^0/,"");
   const city=safeText(String(addr?.city??addr?.district??"")),stateCode=String(addr?.stateCode??"").trim().toUpperCase(),state=safeText(String(addr?.stateName??({AP:"Andhra Pradesh",AR:"Arunachal Pradesh",AS:"Assam",BR:"Bihar",CG:"Chhattisgarh",GA:"Goa",GJ:"Gujarat",HR:"Haryana",HP:"Himachal Pradesh",JH:"Jharkhand",KA:"Karnataka",KL:"Kerala",MP:"Madhya Pradesh",MH:"Maharashtra",MN:"Manipur",ML:"Meghalaya",MZ:"Mizoram",NL:"Nagaland",OD:"Odisha",PB:"Punjab",RJ:"Rajasthan",SK:"Sikkim",TN:"Tamil Nadu",TS:"Telangana",TR:"Tripura",UP:"Uttar Pradesh",UK:"Uttarakhand",WB:"West Bengal",AN:"Andaman and Nicobar Islands",CH:"Chandigarh",DN:"Dadra and Nagar Haveli and Daman and Diu",DL:"Delhi",JK:"Jammu and Kashmir",LA:"Ladakh",LD:"Lakshadweep",PY:"Puducherry"} as Record<string,string>)[stateCode]??""));
   const pincode=String(addr?.postalCode??"").trim(),country=String(addr?.countryCode??"IN")==="IN"?"India":String(addr?.countryCode??"India");
   const items=Array.isArray(d.orderItems)?d.orderItems:[];
   if(!items.length||items.some((item:any)=>!Number.isInteger(Number(item.quantity))||Number(item.quantity)<1||Number(item.quantity)>5000||!/^\d{4}(?:\d{2})?(?:\d{2})?$/.test(String(item.hsn_sac_code??"").trim())))throw fail("DELHIVERY_HSN_OR_QUANTITY_INVALID",422);
   const hsnCodes=items.flatMap((item:any)=>Array.from({length:Number(item.quantity)},()=>String(item.hsn_sac_code).trim()));
   if(hsnCodes.length>5000)throw fail("DELHIVERY_HSN_QUANTITY_LIMIT_EXCEEDED",422);
   if(!name||!addressLine||!city||!state||!/^\d{6}$/.test(pincode)||!/^\d{10}$/.test(phone))throw fail("DELHIVERY_DELIVERY_ADDRESS_INCOMPLETE",422);
   
   const serviceability=await checkDelhiveryPincodeServiceability(tenantId,pincode);
   if(!serviceability.serviceable)throw fail("DELHIVERY_DESTINATION_PINCODE_NOT_SERVICEABLE",422);
   const paymentMode=d.paymentMethod==="cash_on_delivery"?"COD":"Prepaid";
   if((paymentMode==="COD"&&!serviceability.cod)||(paymentMode==="Prepaid"&&!serviceability.prepaid))throw fail("DELHIVERY_PAYMENT_MODE_NOT_SERVICEABLE",422);
   const totalAmount=Number(BigInt(String(d.totalMinor??d.subtotalMinor??"0")))/100;
   const quantity=items.reduce((sum:number,item:any)=>sum+Number(item.quantity??0),0);
   const rawOrderId=String(d.orderNumber??""),storePrefix=String(d.storeId??"").replace(/-/g,"").slice(0,8),orderId=storePrefix+"-"+rawOrderId;if(!storePrefix||!rawOrderId||rawOrderId.length>40||orderId.length>50||/[&%#;\\]/.test(rawOrderId))throw fail("DELHIVERY_ORDER_REFERENCE_INVALID",422);
   const productsDescription=safeText(items.map((item:any)=>String(item.name??"")+" x"+String(item.quantity??1)).join(", ")).slice(0,250);
   const invoiceReference=orderId;
   const manifestInput={clientName:credentials.clientName,pickupLocation:packageDetails.pickupLocation.trim(),sellerName:safeText(String(d.storeName??credentials.clientName)),sellerGstTin:credentials.sellerGstTin,ewaybill:packageDetails.ewaybill??undefined,
    orderId,orderDate:new Date(d.placedAt).toISOString().slice(0,10),name,address:addressLine,city,state,pincode,phone,country,
    paymentMode,codAmount:paymentMode==="COD"?totalAmount:0,totalAmount,productsDescription,quantity,weightGrams:Math.round(packageDetails.weightKg*1000),
    lengthCm:packageDetails.lengthCm,widthCm:packageDetails.widthCm,heightCm:packageDetails.heightCm,hsnCode:hsnCodes.join(","),invoiceReference};
   if(totalAmount>50000&&!packageDetails.ewaybill)throw fail("DELHIVERY_EWAYBILL_REQUIRED",422);
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_channel_order_id=:orderRef,provider_status='manifest_requested',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{orderRef:manifestInput.orderId,t:tenantId,id:claim.shipment.id},transaction:tx}));
   requestStarted=true;
   const manifested=await manifestDelhiveryShipment(tenantId,manifestInput);
   await withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("UPDATE delivery.carrier_shipments SET provider_order_id=:uploadId,provider_shipment_id=:waybill,tracking_code=:waybill,provider_status='manifested',status='created',label_url='delhivery-packing-slip',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",
     {replacements:{uploadId:manifested.uploadId||null,waybill:manifested.waybill,t:tenantId,id:claim.shipment.id},transaction:tx});
    await sequelize.query("UPDATE delivery.deliveries SET tracking_code=:waybill,updated_at=now() WHERE tenant_id=:t AND id=:deliveryId",
     {replacements:{waybill:manifested.waybill,t:tenantId,deliveryId},transaction:tx});
   });
   return {shipmentId:claim.shipment.id,providerOrderId:manifested.uploadId,providerShipmentId:manifested.waybill,trackingCode:manifested.waybill,status:"created",providerStatus:"manifested"};
  }catch(error:any){
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{status:requestStarted?"outcome_unknown":"failed",error:String(error?.message??"DELHIVERY_MANIFEST_FAILED").slice(0,100),t:tenantId,id:claim.shipment.id},transaction:tx}));
   throw error;
  }
 }
 let providerRequestStarted=false;
 try{
  providerRequestStarted=true;
  const result=await request(c,"shipments","POST",{reference:claim.shipment.idempotency_key,orderNumber:d.orderNumber,
   trackingCode:d.trackingCode,recipient:{name:d.recipientName,phone:d.recipientPhone,address:addr},items:d.orderItems,
   package:{weightKg:packageDetails.weightKg,lengthCm:packageDetails.lengthCm,widthCm:packageDetails.widthCm,heightCm:packageDetails.heightCm},
   pickupLocation:packageDetails.pickupLocation.trim(),courierId:packageDetails.courierId,metadata:{tenantId,deliveryId}},claim.key);
  if(!result.ok){
   if(!result.ambiguous){
    providerRequestStarted=false;
    await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET status='failed',
     last_http_status=:status,last_error='CARRIER_SHIPMENT_CREATE_REJECTED',updated_at=now() WHERE tenant_id=:t AND id=:id`,
     {replacements:{t:tenantId,id:claim.shipment.id,status:result.status},transaction:tx}));
    throw fail("CARRIER_SHIPMENT_CREATE_REJECTED",422);
   }
   await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET status='outcome_unknown',
    last_http_status=:status,last_error='CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN',updated_at=now() WHERE tenant_id=:t AND id=:id`,
    {replacements:{t:tenantId,id:claim.shipment.id,status:result.status},transaction:tx}));
   throw fail("CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN",502);
  }
  const id=String(result.data?.shipmentId??"").trim(),tracking=String(result.data?.trackingCode??"").trim();
  if(!id||id.length>180||!tracking||tracking.length>80)throw fail("CARRIER_SHIPMENT_RESPONSE_INVALID",502);
  const label=result.data?.labelUrl? safeUrl(String(result.data.labelUrl),c.baseUrl):null;
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query(`UPDATE delivery.carrier_shipments SET status=:status,provider_shipment_id=:providerId,
    tracking_code=:tracking,label_url=:label,last_http_status=:http,provider_payload_hash=:hash,updated_at=now()
    WHERE tenant_id=:t AND id=:id`,{replacements:{t:tenantId,id:claim.shipment.id,status:label?"label_ready":"created",
     providerId:id,tracking,label,http:result.status,hash:createHash("sha256").update(JSON.stringify(result.data)).digest("hex")},transaction:tx});
   await sequelize.query(`UPDATE delivery.deliveries SET tracking_code=:tracking,updated_at=now() WHERE tenant_id=:t AND id=:d`,
    {replacements:{t:tenantId,d:deliveryId,tracking},transaction:tx});
  });
  return {shipmentId:claim.shipment.id,providerShipmentId:id,trackingCode:tracking,labelUrl:label,status:label?"label_ready":"created"};
 }catch(e:any){
  const keepUnknown=providerRequestStarted||(claim as any).reconcileFirst||e?.message==="CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN";
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:keepUnknown?"outcome_unknown":"failed",t:tenantId,id:claim.shipment.id,error:String(e?.message??"CARRIER_REQUEST_FAILED").slice(0,100)},transaction:tx}));
  throw e;
 }
}
export async function refreshCarrierTracking(tenantId:string,storeId:string,shipmentId:string){
 const row=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,carrier_code AS "carrierCode",provider_shipment_id AS "providerShipmentId",
   exchange_fulfilment_id AS "exchangeFulfilmentId",tracking_code AS "trackingCode" FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE`,
   {replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);return rows[0];
 });
 if(row.carrierCode==="shiprocket"){
  if(!row.trackingCode&&!row.providerShipmentId)throw fail("SHIPROCKET_TRACKING_IDENTIFIER_MISSING",409);
  const result=row.trackingCode?await trackShiprocketAwb(tenantId,row.trackingCode):await trackShiprocketShipment(tenantId,Number(row.providerShipmentId));
  const trackingData=result.tracking_data??result.data?.tracking_data??result.data??result;
  const resolvedAwb=String(trackingData.shipment_track?.[0]?.awb_code??trackingData.shipment_track?.[0]?.awb??row.trackingCode??"");
  const activities=Array.isArray(trackingData.shipment_track_activities)?trackingData.shipment_track_activities:Array.isArray(trackingData.activities)?trackingData.activities:[];
  const events=activities.slice(0,100).map((event:any,index:number)=>{
   const status=String(event.status??event.activity??event["sr-status-label"]??"unknown");
   const note=String(event.activity??event.location??event["sr-status-label"]??status).slice(0,500);
   const occurred=String(event.date??event.datetime??event.created_at??index);
   const eventId=String(event.id??createHash("sha256").update([resolvedAwb||row.trackingCode,status,occurred,note].join("|")).digest("hex"));
   return {eventId,trackingCode:resolvedAwb||row.trackingCode,status,note};
  });
  for(const event of events)await applyCarrierDeliveryWebhook(tenantId,"shiprocket",event);
  return {shipmentId,trackingCode:resolvedAwb||row.trackingCode,eventCount:events.length,currentStatus:trackingData.track_status??trackingData.current_status??null};
 }
 if(row.carrierCode==="delhivery"){
  if(!row.trackingCode)throw fail("DELHIVERY_TRACKING_IDENTIFIER_MISSING",409);
  const result=await trackDelhiveryWaybill(tenantId,row.trackingCode);
  if(!result.found)throw fail("DELHIVERY_TRACKING_NOT_FOUND",404);
  await withTenantTransaction(tenantId,async tx=>{
   const current=await sequelize.query<any>("SELECT provider_status FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE",{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx});
   const protectedStatuses=["ndr_action_started","ndr_action_outcome_unknown","ndr_reattempt_requested","ndr_deferred","ndr_details_update_requested","pickup_request_started","pickup_request_outcome_unknown","cancellation_started","cancellation_outcome_unknown","cancellation_requested"];
   if(!protectedStatuses.includes(String(current[0]?.provider_status??"")))await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status=:providerStatus,status='tracking',tracking_code=:waybill,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{providerStatus:result.currentStatus,waybill:result.waybill,t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(row.exchangeFulfilmentId){
    for(const event of result.events){
     const note=[event.status,event.note,event.location].filter(Boolean).join(" — ").slice(0,500);
     await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events
      (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
      SELECT :t,:f,'carrier_tracking_update','shipped','shipped','delhivery',:tracking,:note
      WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e
       WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_tracking_update'
        AND e.carrier_code='delhivery' AND e.tracking_code=:tracking AND e.note=:note)`,
      {replacements:{t:tenantId,f:row.exchangeFulfilmentId,tracking:result.waybill,note},transaction:tx});
    }
   }
  });
  for(const event of result.events)if(!row.exchangeFulfilmentId)await applyCarrierDeliveryWebhook(tenantId,"delhivery",{eventId:event.eventId,trackingCode:result.waybill,status:event.status,note:event.note});
  return {shipmentId,trackingCode:result.waybill,eventCount:result.events.length,currentStatus:result.currentStatus,exchangeFulfilmentSynced:Boolean(row.exchangeFulfilmentId)};
 }
 const c=config(tenantId,row.carrierCode);if(!c.supportsTracking)throw fail("CARRIER_TRACKING_UNSUPPORTED",422);
 const result=await request(c,"shipments/"+encodeURIComponent(row.providerShipmentId)+"/tracking","GET");
 if(!result.ok)throw fail("CARRIER_TRACKING_LOOKUP_FAILED",502);
 const events=Array.isArray(result.data?.events)?result.data.events.slice(0,100):[];
 for(const event of events){
  const id=String(event.eventId??event.id??"").slice(0,180);if(!id)continue;
  await applyCarrierDeliveryWebhook(tenantId,row.carrierCode,{eventId:id,trackingCode:row.trackingCode,
   status:String(event.status??"unknown"),note:event.note?String(event.note).slice(0,500):null});
 }
 return {shipmentId,trackingCode:row.trackingCode,eventCount:events.length};
}
export async function getCarrierLabel(tenantId:string,storeId:string,shipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT carrier_code AS "carrierCode",label_url AS "labelUrl",tracking_code AS "trackingCode"
  FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id`,
  {replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length||(!rows[0].labelUrl&&rows[0].carrierCode!=="delhivery"))throw fail("CARRIER_LABEL_NOT_READY",404);
 if(rows[0].carrierCode==="shiprocket"){
  const url=rows[0].labelUrl;
  if(!url)throw fail("CARRIER_LABEL_NOT_READY",404);
  let parsed:URL;try{parsed=new URL(url);}catch{throw fail("SHIPROCKET_LABEL_URL_INVALID",502);}
  if(parsed.protocol!=="https:"||parsed.username||parsed.password||!/(^|\.)shiprocket\.(in|com)$/.test(parsed.hostname))throw fail("SHIPROCKET_LABEL_URL_UNTRUSTED",502);
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),headers:{accept:"application/pdf,image/png,image/jpeg"}});
  if(!response.ok)throw fail("SHIPROCKET_LABEL_DOWNLOAD_FAILED",502);
  const type=response.headers.get("content-type")??"";
  if(!["application/pdf","image/png","image/jpeg"].some(x=>type.includes(x)))throw fail("SHIPROCKET_LABEL_CONTENT_TYPE_INVALID",502);
  return {bytes:Buffer.from(await readBoundedBytes(response,5*1024*1024)),contentType:type};
 }
 if(rows[0].carrierCode==="delhivery"){
  const label=await downloadDelhiveryLabel(tenantId,String(rows[0].trackingCode));
  return label;
 }
 const c=config(tenantId,rows[0].carrierCode);if(!c.supportsLabels)throw fail("CARRIER_LABEL_UNSUPPORTED",422);
 const url=safeUrl(rows[0].labelUrl,c.baseUrl),response=await fetch(url,{headers:{authorization:"Bearer "+c.apiKey},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw fail("CARRIER_LABEL_DOWNLOAD_FAILED",502);
 const type=response.headers.get("content-type")??"";
 if(!["application/pdf","image/png","image/jpeg"].some(x=>type.includes(x)))throw fail("CARRIER_LABEL_CONTENT_TYPE_INVALID",502);
 const bytes=Buffer.from(await readBoundedBytes(response,5*1024*1024));
 return {bytes,contentType:type};
}
function readCarrierField(payload:any,path:string){return path.split(".").reduce((value,key)=>value==null?undefined:value[key],payload);}
function mapShiprocketStatus(value:string):string|null{
 const status=value.trim().toLowerCase().replace(/[_-]+/g," ").replace(/\s+/g," ");
 const map:Record<string,string>={"pickup scheduled":"accepted","pickup generated":"accepted","pickup booked":"accepted","picked up":"picked_up","pickup done":"picked_up","in transit":"in_transit","shipped":"in_transit","out for delivery":"in_transit","delivered":"delivered","rto initiated":"returned","rto delivered":"returned","returned":"returned","cancelled":"failed","canceled":"failed","undelivered":"failed","pickup error":"failed","lost":"failed","damaged":"failed"};
 return map[status]??null;
}
export function normalizeCarrierWebhook(tenantId:string,carrierCode:string,payload:any){
 if(carrierCode==="shiprocket"){
  const data=payload?.payload??payload?.data??payload;
  const awb=data?.awb??data?.awb_code??data?.awb_number??data?.tracking_data?.awb;
  const status=data?.current_status??data?.status??data?.shipment_status??data?.tracking_data?.track_status;
  const eventId=data?.event_id??data?.id??createHash("sha256").update(JSON.stringify({awb,status,date:data?.updated_at??data?.date,activity:data?.activity})).digest("hex");
  const note=data?.activity??data?.status_description??data?.current_status??null;
  return {eventId:String(eventId??""),trackingCode:String(awb??""),status:String(status??""),note:note==null?null:String(note)};
 }
 if(carrierCode==="delhivery"){
  const shipment=payload?.Shipment??payload,status=shipment?.Status??{};
  const trackingCode=String(shipment?.AWB??shipment?.waybill??"");
  const statusText=String(typeof status==="string"?status:status?.Status??shipment?.status??"");
  const eventId=createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  return {eventId,trackingCode,status:statusText,note:String(typeof status==="string"?"":status?.Instructions??status?.StatusLocation??"").slice(0,500)};
 }
 const c=config(tenantId,carrierCode),m=c.webhookFieldMap??{eventId:"eventId",trackingCode:"trackingCode",status:"status",note:"note"};
 const eventId=readCarrierField(payload,m.eventId),trackingCode=readCarrierField(payload,m.trackingCode),status=readCarrierField(payload,m.status),note=m.note?readCarrierField(payload,m.note):null;
 return {eventId:eventId==null?"":String(eventId),trackingCode:trackingCode==null?"":String(trackingCode),status:status==null?"":String(status),note:note==null?null:String(note)};
}
function mapDelhiveryStatus(value:string):string|null{
 const status=value.trim().toLowerCase().replace(/[_-]+/g," ").replace(/\s+/g," ");
 const map:Record<string,string>={"manifested":"accepted","ready to ship":"accepted","ready for pickup":"accepted","picked up":"picked_up","picked":"picked_up","in transit":"in_transit","in transit rto":"returned","out for delivery":"in_transit","delivered":"delivered","returned":"returned","returned rto":"returned","rto delivered":"returned","cancelled":"failed","canceled":"failed","lost":"failed","damaged":"failed","undelivered":"failed"};
 return map[status]??null;
}
export async function applyCarrierDeliveryWebhook(tenantId:string,carrierCode:string,input:{eventId:string;trackingCode:string;status:string;note?:string|null}){
 const normalized=carrierCode==="shiprocket"?mapShiprocketStatus(input.status):carrierCode==="delhivery"?mapDelhiveryStatus(input.status):(config(tenantId,carrierCode).statusMap?.[input.status.trim().toLowerCase()]??input.status);
 if((carrierCode==="shiprocket"||carrierCode==="delhivery")&&!normalized)return {ignored:true,outcome:"ignored_unknown_status"};
 const {applyCarrierDeliveryWebhook:apply}=await import("./service.js");return apply(tenantId,carrierCode,{...input,status:normalized});
}

export async function reconcileExchangeReplacementCarrierShipment(tenantId:string,storeId:string,quoteId:string,shipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id FROM delivery.carrier_shipments s
  JOIN commerce.order_exchange_replacement_fulfilments f ON f.id=s.exchange_fulfilment_id AND f.tenant_id=s.tenant_id AND f.store_id=s.store_id
  JOIN commerce.order_exchange_quotes q ON q.id=f.quote_id AND q.tenant_id=f.tenant_id
  WHERE s.tenant_id=:tenantId AND s.store_id=:storeId AND q.id=:quoteId AND s.id=:shipmentId
  FOR UPDATE OF s,f`,{replacements:{tenantId,storeId,quoteId,shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("EXCHANGE_REPLACEMENT_CARRIER_SHIPMENT_NOT_FOUND",404);
 return reconcileCarrierShipment(tenantId,storeId,shipmentId,true);
}

export async function createExchangeReplacementCarrierShipment(tenantId:string,storeId:string,quoteId:string,carrierCode:string,actorId:string,packageDetails?:CarrierPackageDetails){
 const nativeShiprocket=carrierCode==="shiprocket",nativeDelhivery=carrierCode==="delhivery";
 const c=nativeShiprocket||nativeDelhivery?({} as CarrierConfig):config(tenantId,carrierCode);
 if(!nativeShiprocket&&!nativeDelhivery&&!c.supportsShipmentCreate)throw fail("CARRIER_SHIPMENT_CREATE_UNSUPPORTED",422);
 if((nativeShiprocket||nativeDelhivery)&&(!packageDetails||!Number.isFinite(packageDetails.weightKg)||packageDetails.weightKg<=0||packageDetails.weightKg>1000||![packageDetails.lengthCm,packageDetails.widthCm,packageDetails.heightCm].every(v=>Number.isFinite(v)&&v>0&&v<=500)||!packageDetails.pickupLocation.trim()||packageDetails.pickupLocation.trim().length>100||!(packageDetails.courierId===null||(Number.isInteger(packageDetails.courierId)&&packageDetails.courierId>0&&packageDetails.courierId<=100000))))throw fail("CARRIER_PACKAGE_DETAILS_REQUIRED",422);
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.id,f.status,f.shipping_address_snapshot AS address,q.order_id AS "orderId",q.replacement_value_minor::text AS "replacementValueMinor",
   o.order_number AS "orderNumber",o.placed_at AS "placedAt",cu.display_name AS "customerName",cu.email AS "customerEmail",cu.phone AS "customerPhone",st.name AS "storeName",
   f.shipping_address_snapshot->>'recipientName' AS "recipientName",f.shipping_address_snapshot->>'phone' AS "recipientPhone",
   (SELECT COALESCE(jsonb_agg(jsonb_build_object('sku',l.sku,'name',l.product_name,'hsnCode',l.hsn_sac_code,'quantity',r.quantity::text,'unitPriceMinor',l.unit_price_minor::text,'taxBps',CASE WHEN l.taxable_minor>0 THEN ROUND(l.tax_minor::numeric*10000/l.taxable_minor)::int ELSE 0 END) ORDER BY l.created_at),'[]'::jsonb)
    FROM commerce.order_exchange_replacement_fulfilment_lines r JOIN commerce.order_exchange_quote_replacement_lines l ON l.id=r.replacement_line_id AND l.tenant_id=r.tenant_id
    WHERE r.tenant_id=f.tenant_id AND r.fulfilment_id=f.id) AS "orderItems"
   FROM commerce.order_exchange_replacement_fulfilments f JOIN commerce.order_exchange_quotes q ON q.id=f.quote_id AND q.tenant_id=f.tenant_id
   JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
   JOIN commerce.customers cu ON cu.id=o.customer_id AND cu.tenant_id=o.tenant_id
   JOIN store.stores st ON st.id=f.store_id AND st.tenant_id=f.tenant_id
   WHERE f.tenant_id=:tenantId AND f.store_id=:storeId AND f.quote_id=:quoteId FOR UPDATE OF f`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("EXCHANGE_REPLACEMENT_FULFILMENT_NOT_FOUND",404);
  const f=rows[0];if(!["inventory_issued","shipped"].includes(f.status))throw fail("EXCHANGE_REPLACEMENT_NOT_READY_FOR_CARRIER",409);
  if(!f.recipientName||!f.recipientPhone)throw fail("EXCHANGE_REPLACEMENT_ADDRESS_CONTACT_MISSING",409);
  const old=await sequelize.query<any>(`SELECT id,status,provider_shipment_id AS "providerShipmentId",tracking_code AS "trackingCode",label_url AS "labelUrl"
   FROM delivery.carrier_shipments WHERE tenant_id=:tenantId AND exchange_fulfilment_id=:fulfilmentId AND carrier_code=:carrier FOR UPDATE`,
   {replacements:{tenantId,fulfilmentId:f.id,carrier:carrierCode},type:QueryTypes.SELECT,transaction:tx});
  if(old.length&&["created","label_ready","tracking"].includes(old[0].status))return {replayed:true,shipment:old[0],fulfilment:f};
  const key="exchange-carrier:"+tenantId+":"+f.id+":"+carrierCode;
  if(old.length&&["creating","outcome_unknown"].includes(old[0].status))return {replayed:false,reconcileFirst:true,shipment:old[0],fulfilment:f,key};
  const row=old[0]??(await sequelize.query<any>(`INSERT INTO delivery.carrier_shipments
   (tenant_id,store_id,exchange_fulfilment_id,carrier_code,idempotency_key,status,requested_by,package_weight_kg,package_length_cm,package_width_cm,package_height_cm,pickup_location,courier_id)
   VALUES(:tenantId,:storeId,:fulfilmentId,:carrier,:key,'creating',:actor,:weight,:length,:width,:height,:pickup,:courier) RETURNING id,status`,
   {replacements:{tenantId,storeId,fulfilmentId:f.id,carrier:carrierCode,key,actor:actorId,weight:packageDetails?.weightKg??null,length:packageDetails?.lengthCm??null,width:packageDetails?.widthCm??null,height:packageDetails?.heightCm??null,pickup:packageDetails?.pickupLocation??null,courier:packageDetails?.courierId??null},type:QueryTypes.SELECT,transaction:tx}))[0];
  await sequelize.query(`UPDATE delivery.carrier_shipments SET status='creating',attempts=attempts+1,last_error=NULL,
   package_weight_kg=COALESCE(:weight,package_weight_kg),package_length_cm=COALESCE(:length,package_length_cm),package_width_cm=COALESCE(:width,package_width_cm),package_height_cm=COALESCE(:height,package_height_cm),pickup_location=COALESCE(:pickup,pickup_location),courier_id=COALESCE(:courier,courier_id),updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:row.id,weight:packageDetails?.weightKg??null,length:packageDetails?.lengthCm??null,width:packageDetails?.widthCm??null,height:packageDetails?.heightCm??null,pickup:packageDetails?.pickupLocation??null,courier:packageDetails?.courierId??null},transaction:tx});
  return {replayed:false,shipment:row,fulfilment:f,key};
 });
 if(claim.replayed)return claim.shipment;
 if(claim.reconcileFirst){
  const recovered=await reconcileCarrierShipment(tenantId,storeId,claim.shipment.id);
  if(["created","label_ready","tracking"].includes(String(recovered.status)))return recovered;
  if(nativeShiprocket)throw fail("SHIPROCKET_EXCHANGE_BOOKING_MANUAL_REVIEW_REQUIRED",409);
  if(nativeDelhivery)throw fail("DELHIVERY_EXCHANGE_BOOKING_MANUAL_REVIEW_REQUIRED",409);
  if(!c.supportsIdempotencyKey)throw fail("CARRIER_SHIPMENT_REQUIRES_PROVIDER_LOOKUP_OR_IDEMPOTENCY",409);
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status='creating',attempts=attempts+1,last_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:claim.shipment.id},transaction:tx}));
 }
 const f=claim.fulfilment,addr=typeof f.address==="string"?JSON.parse(f.address):f.address;
 if(nativeShiprocket){
  let requestStarted=false;
  try{
   const addressLine=[addr?.line1,addr?.line2,addr?.locality].filter(Boolean).join(", ");
   const stateCodes:Record<string,string>={AP:"Andhra Pradesh",AR:"Arunachal Pradesh",AS:"Assam",BR:"Bihar",CG:"Chhattisgarh",GA:"Goa",GJ:"Gujarat",HR:"Haryana",HP:"Himachal Pradesh",JH:"Jharkhand",KA:"Karnataka",KL:"Kerala",MP:"Madhya Pradesh",MH:"Maharashtra",MN:"Manipur",ML:"Meghalaya",MZ:"Mizoram",NL:"Nagaland",OD:"Odisha",PB:"Punjab",RJ:"Rajasthan",SK:"Sikkim",TN:"Tamil Nadu",TS:"Telangana",TR:"Tripura",UP:"Uttar Pradesh",UK:"Uttarakhand",WB:"West Bengal",AN:"Andaman and Nicobar Islands",CH:"Chandigarh",DN:"Dadra and Nagar Haveli and Daman and Diu",DL:"Delhi",JK:"Jammu and Kashmir",LA:"Ladakh",LD:"Lakshadweep",PY:"Puducherry"};
   const stateCode=String(addr?.stateCode??"").trim().toUpperCase();
   const state=String(addr?.stateName??stateCodes[stateCode]??"").trim();
   const city=String(addr?.city??"").trim(),postcode=String(addr?.postalCode??"").trim();
   const name=String(f.recipientName??f.customerName??"").trim(),phone=String(f.recipientPhone??f.customerPhone??"").trim();
   const orderItems=(f.orderItems??[]).map((item:any)=>({name:String(item.name??""),sku:String(item.sku??""),units:Number(item.quantity),sellingPrice:Number(BigInt(String(item.unitPriceMinor??"0")))/100,tax:Number(item.taxBps??0)/100}));
   const orderId=(String(f.orderNumber??"ORDER").slice(0,32)+"-EX-"+String(f.id).replace(/-/g,"").slice(0,8)).slice(0,50);
   const input:ShiprocketOrderInput={orderId,orderDate:new Date().toISOString().slice(0,10),pickupLocation:packageDetails!.pickupLocation.trim(),
    billingCustomerName:name,billingAddress:addressLine,billingCity:city,billingPincode:postcode,billingState:state,billingCountry:"India",
    billingEmail:String(f.customerEmail??""),billingPhone:phone,shippingIsBilling:true,orderItems,paymentMethod:"Prepaid",
    subTotal:Number(BigInt(String(f.replacementValueMinor??"0")))/100,length:packageDetails!.lengthCm,breadth:packageDetails!.widthCm,height:packageDetails!.heightCm,weight:packageDetails!.weightKg};
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_channel_order_id=:channelOrderId,provider_status='order_create_requested',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{channelOrderId:input.orderId,t:tenantId,id:claim.shipment.id},transaction:tx}));
   mapShiprocketOrder(input);
   requestStarted=true;
   const order=await createShiprocketOrder(tenantId,input);
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_order_id=:orderId,provider_shipment_id=:shipmentId,provider_status='order_created',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{orderId:order.orderId,shipmentId:order.shipmentId,t:tenantId,id:claim.shipment.id},transaction:tx}));
   const awb=await assignShiprocketAwb(tenantId,Number(order.shipmentId),packageDetails!.courierId??undefined);
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET tracking_code=:awb,courier_name=:courier,provider_status='awb_assigned',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{awb:awb.awb,courier:awb.courierName,t:tenantId,id:claim.shipment.id},transaction:tx}));
   await submitShiprocketPickupSafely(tenantId,storeId,claim.shipment.id,Number(order.shipmentId));
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET pickup_requested_at=now(),provider_status='pickup_requested',updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{t:tenantId,id:claim.shipment.id},transaction:tx}));
   const label=await generateShiprocketLabel(tenantId,Number(order.shipmentId)),labelUrl=label.labelUrl?String(label.labelUrl):null;
   await withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,label_url=:label,provider_status='label_ready',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",
     {replacements:{status:labelUrl?"label_ready":"created",label:labelUrl,t:tenantId,id:claim.shipment.id},transaction:tx});
    await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET carrier_code='shiprocket',tracking_code=:awb,status='shipped',dispatched_at=COALESCE(dispatched_at,now()),updated_at=now() WHERE tenant_id=:t AND id=:id",
     {replacements:{awb:awb.awb,t:tenantId,id:f.id},transaction:tx});
    await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
     VALUES(:tenantId,:id,'carrier_shipment_booked',:from,'shipped','shiprocket',:tracking,'Shiprocket replacement shipment created')`,
     {replacements:{tenantId,id:f.id,from:f.status,tracking:awb.awb},transaction:tx});
   });
   return {shipmentId:claim.shipment.id,providerOrderId:order.orderId,providerShipmentId:order.shipmentId,trackingCode:awb.awb,courierName:awb.courierName,labelUrl,status:labelUrl?"label_ready":"created"};
  }catch(error){
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",
    {replacements:{status:requestStarted?"outcome_unknown":"failed",error:error instanceof Error?error.message.slice(0,100):"SHIPROCKET_EXCHANGE_BOOKING_FAILED",t:tenantId,id:claim.shipment.id},transaction:tx}));
   throw error;
  }
 }
 if(nativeDelhivery){
  let requestStarted=false;
  try{
   const credentials=await getDelhiveryCredentials(tenantId);
   const addressLine=[addr?.line1,addr?.line2,addr?.locality].filter(Boolean).join(", ").trim();
   const state=String(addr?.stateName??addr?.stateCode??"").trim(),city=String(addr?.city??"").trim(),pincode=String(addr?.postalCode??"").trim();
   const name=String(f.recipientName??f.customerName??"").trim();
   const phone=String(f.recipientPhone??f.customerPhone??"").replace(/[^0-9]/g,"").replace(/^91(?=\d{10}$)/,"").replace(/^0(?=\d{10}$)/,"");
   const items=(f.orderItems??[]) as any[];
   if(!name||!addressLine||!city||!state||!/^\d{6}$/.test(pincode)||!/^\d{10}$/.test(phone)||!items.length)throw fail("DELHIVERY_EXCHANGE_ADDRESS_OR_LINES_INVALID",422);
   const hsnCodes:string[]=[];
   for(const item of items){const hsn=String(item.hsnCode??"").trim(),quantity=Number(item.quantity);if(!/^\d{4,8}$/.test(hsn)||!Number.isInteger(quantity)||quantity<1||quantity>5000)throw fail("DELHIVERY_EXCHANGE_HSN_OR_QUANTITY_INVALID",422);for(let unit=0;unit<quantity;unit++)hsnCodes.push(hsn);}
   const quantity=hsnCodes.length,description=items.map(item=>String(item.name??"Replacement item").trim()).join(", ").slice(0,250);
   const amount=Number(BigInt(String(f.replacementValueMinor??"0")))/100;if(!Number.isFinite(amount)||amount<=0)throw fail("DELHIVERY_EXCHANGE_VALUE_INVALID",422);
   const orderId=(String(f.orderNumber??"ORDER").slice(0,30)+"-EX-"+String(f.id).replace(/-/g,"").slice(0,8)).slice(0,50);
   const serviceability=await checkDelhiveryPincodeServiceability(tenantId,pincode);
   if(!serviceability.serviceable)throw fail("DELHIVERY_EXCHANGE_DESTINATION_NOT_SERVICEABLE",422);
   if(!serviceability.prepaid)throw fail("DELHIVERY_EXCHANGE_PREPAID_NOT_SUPPORTED",422);
   const input={clientName:credentials.clientName,pickupLocation:packageDetails!.pickupLocation.trim(),sellerName:String(f.storeName??"").trim(),sellerGstTin:credentials.sellerGstTin,...(packageDetails!.ewaybill?{ewaybill:packageDetails!.ewaybill}:{}),orderId,orderDate:new Date().toISOString().slice(0,10),name,address:addressLine,city,state,pincode,phone,country:"India" as const,paymentMode:"Prepaid" as const,codAmount:0,totalAmount:amount,productsDescription:description,quantity,weightGrams:Math.round(packageDetails!.weightKg*1000),lengthCm:packageDetails!.lengthCm,widthCm:packageDetails!.widthCm,heightCm:packageDetails!.heightCm,hsnCode:hsnCodes.join(","),invoiceReference:orderId};
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_channel_order_id=:ref,provider_status='manifest_requested',updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{ref:orderId,t:tenantId,id:claim.shipment.id},transaction:tx}));
   requestStarted=true;const manifest=await manifestDelhiveryShipment(tenantId,input),waybill=String(manifest.waybill);
   await withTenantTransaction(tenantId,async tx=>{
    await sequelize.query("UPDATE delivery.carrier_shipments SET status='created',provider_shipment_id=:providerId,tracking_code=:waybill,provider_status='manifested',provider_payload_hash=:hash,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{providerId:manifest.uploadId||waybill,waybill,hash:createHash("sha256").update(JSON.stringify({uploadId:manifest.uploadId,waybill,reference:manifest.reference})).digest("hex"),t:tenantId,id:claim.shipment.id},transaction:tx});
    await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET carrier_code='delhivery',tracking_code=:waybill,status='shipped',dispatched_at=COALESCE(dispatched_at,now()),updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{waybill,t:tenantId,id:f.id},transaction:tx});
    await sequelize.query("INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note) VALUES(:tenantId,:id,'carrier_shipment_booked',:from,'shipped','delhivery',:tracking,'Delhivery replacement shipment manifested')",{replacements:{tenantId,id:f.id,from:f.status,tracking:waybill},transaction:tx});
   });
   return {shipmentId:claim.shipment.id,providerShipmentId:manifest.uploadId||waybill,trackingCode:waybill,labelUrl:null,status:"created",provider:"delhivery",pickupActionRequired:true};
  }catch(error){await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,provider_status=:providerStatus,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:requestStarted?"outcome_unknown":"failed",providerStatus:requestStarted?"manifest_outcome_unknown":"manifest_failed",error:error instanceof Error?error.message.slice(0,100):"DELHIVERY_EXCHANGE_BOOKING_FAILED",t:tenantId,id:claim.shipment.id},transaction:tx}));throw error;}
 }
 let requestStarted=false;
 try{
  requestStarted=true;
  const result=await request(c,"shipments","POST",{reference:claim.key,orderNumber:f.orderNumber,
   recipient:{name:f.recipientName,phone:f.recipientPhone,address:addr},metadata:{tenantId,exchangeFulfilmentId:f.id,quoteId}},claim.key);
  if(!result.ok){
   if(!result.ambiguous){
    requestStarted=false;
    await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status='failed',last_http_status=:status,last_error='CARRIER_SHIPMENT_CREATE_REJECTED',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
     {replacements:{tenantId,id:claim.shipment.id,status:result.status},transaction:tx}));
    throw fail("CARRIER_SHIPMENT_CREATE_REJECTED",422);
   }
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status='outcome_unknown',last_http_status=:status,last_error='CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:claim.shipment.id,status:result.status},transaction:tx}));
   throw fail("CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN",502);
  }
  const providerId=String(result.data?.shipmentId??"").trim(),tracking=String(result.data?.trackingCode??"").trim();
  if(!providerId||providerId.length>180||!tracking||tracking.length>80)throw fail("CARRIER_SHIPMENT_RESPONSE_INVALID",502);
  const label=result.data?.labelUrl?safeUrl(String(result.data.labelUrl),c.baseUrl):null;
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,provider_shipment_id=:providerId,tracking_code=:tracking,label_url=:label,provider_payload_hash=:hash,last_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:claim.shipment.id,status:label?"label_ready":"created",providerId,tracking,label,hash:createHash("sha256").update(JSON.stringify(result.data)).digest("hex")},transaction:tx});
   await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET carrier_code=:carrier,tracking_code=:tracking,status='shipped',dispatched_at=COALESCE(dispatched_at,now()),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:f.id,carrier:carrierCode,tracking},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    VALUES(:tenantId,:id,'carrier_shipment_booked',:from,'shipped',:carrier,:tracking,'Carrier shipment created via adapter')`,
    {replacements:{tenantId,id:f.id,from:f.status,carrier:carrierCode,tracking},transaction:tx});
  });
  return {shipmentId:claim.shipment.id,providerShipmentId:providerId,trackingCode:tracking,labelUrl:label,status:label?"label_ready":"created"};
 }catch(error){
  const unknown=requestStarted||(error instanceof Error&&error.message==="CARRIER_SHIPMENT_CREATE_OUTCOME_UNKNOWN");
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:claim.shipment.id,status:unknown?"outcome_unknown":"failed",error:error instanceof Error?error.message.slice(0,100):"CARRIER_SHIPMENT_CREATE_FAILED"},transaction:tx}));
  throw error;
 }
}


export async function listCarrierShipments(tenantId:string,storeId:string){
 return withTenantTransaction(tenantId,async tx=>sequelize.query<any>(`SELECT s.id,s.delivery_id AS "deliveryId",s.exchange_fulfilment_id AS "exchangeFulfilmentId",s.carrier_code AS "carrierCode",s.status,
  s.provider_order_id AS "providerOrderId",s.provider_shipment_id AS "providerShipmentId",s.provider_channel_order_id AS "providerChannelOrderId",s.provider_status AS "providerStatus",s.courier_name AS "courierName",s.pickup_requested_at AS "pickupRequestedAt",s.tracking_code AS "trackingCode",(s.label_url IS NOT NULL) AS "hasLabel",
  s.attempts,s.last_error AS "lastError",s.last_http_status AS "lastHttpStatus",s.package_weight_kg AS "packageWeightKg",s.package_length_cm AS "packageLengthCm",s.package_width_cm AS "packageWidthCm",s.package_height_cm AS "packageHeightCm",s.pickup_location AS "pickupLocation",s.courier_id AS "courierId",s.created_at AS "createdAt",s.updated_at AS "updatedAt",
  (SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'actionCode',a.action_code,'status',a.status,'reason',a.reason,'providerActionId',a.provider_action_id,'createdAt',a.created_at) ORDER BY a.created_at DESC),'[]'::jsonb) FROM delivery.carrier_shipment_actions a WHERE a.tenant_id=s.tenant_id AND a.carrier_shipment_id=s.id) AS actions,
  d.status AS "deliveryStatus",o.order_number AS "orderNumber"
  FROM delivery.carrier_shipments s
  LEFT JOIN delivery.deliveries d ON d.id=s.delivery_id AND d.tenant_id=s.tenant_id AND d.store_id=s.store_id
  LEFT JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id
  WHERE s.tenant_id=:tenantId AND s.store_id=:storeId
  ORDER BY s.updated_at DESC,s.id DESC LIMIT 100`,
  {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));
}

type CarrierActionInput={idempotencyKey:string;reason:string};
async function beginCarrierAction(tenantId:string,storeId:string,shipmentId:string,actorId:string,actionCode:string,input:CarrierActionInput){
 return withTenantTransaction(tenantId,async tx=>{const rows=await sequelize.query<any>(`INSERT INTO delivery.carrier_shipment_actions(tenant_id,store_id,carrier_shipment_id,action_code,idempotency_key,reason,requested_by,status) VALUES(:t,:s,:id,:action,:key,:reason,:actor,'requested') ON CONFLICT(tenant_id,idempotency_key) DO NOTHING RETURNING id`,{replacements:{t:tenantId,s:storeId,id:shipmentId,action:actionCode,key:input.idempotencyKey,reason:input.reason.trim(),actor:actorId},type:QueryTypes.SELECT,transaction:tx});if(!rows.length)throw fail("CARRIER_ACTION_IDEMPOTENCY_CONFLICT",409);return rows[0].id as string;});
}
async function finishCarrierAction(tenantId:string,actionId:string,status:"accepted"|"failed",payload?:unknown,error?:string){
 await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipment_actions SET status=:status,provider_response_hash=:hash,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id`,{replacements:{t:tenantId,id:actionId,status,hash:payload===undefined?null:createHash("sha256").update(JSON.stringify(payload)).digest("hex"),error:error??null},transaction:tx}));
}
export async function requestDelhiveryPickupForShipment(tenantId:string,storeId:string,shipmentId:string,actorId:string,input:CarrierActionInput&{pickupDate:string;pickupTime:string}){
 if(input.reason.trim().length<10||! /^[0-9a-f-]{36}$/i.test(input.idempotencyKey))throw fail("DELHIVERY_PICKUP_CONFIRMATION_REQUIRED",422);
 const group=await withTenantTransaction(tenantId,async tx=>{
  const selected=await sequelize.query<any>(`SELECT id,carrier_code,status,tracking_code,pickup_location,pickup_requested_at,provider_pickup_id,provider_status FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx});
  if(!selected.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
  let shipment=selected[0];
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:lockKey))",{replacements:{lockKey:[tenantId,storeId,String(shipment.pickup_location??"")].join(":")},transaction:tx});
  const locked=await sequelize.query<any>(`SELECT id,carrier_code,status,tracking_code,pickup_location,pickup_requested_at,provider_pickup_id,provider_status FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx});
  if(!locked.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
  if(String(locked[0].pickup_location??"")!==String(shipment.pickup_location??""))throw fail("DELHIVERY_PICKUP_LOCATION_CHANGED_RETRY",409);
  shipment=locked[0];
  if(shipment.carrier_code!=="delhivery"||!shipment.tracking_code)throw fail("DELHIVERY_PICKUP_REQUIRES_MANIFESTED_SHIPMENT",409);
  if(shipment.provider_pickup_id||shipment.pickup_requested_at)return {replayed:true,pickupId:shipment.provider_pickup_id??null,shipments:[shipment]};
  if(["pickup_request_outcome_unknown","pickup_request_started"].includes(String(shipment.provider_status)))throw fail("DELHIVERY_PICKUP_OUTCOME_UNKNOWN_MANUAL_REVIEW_REQUIRED",409);
  const openPickup=await sequelize.query<any>(`SELECT COUNT(*)::int AS count FROM delivery.carrier_shipments s JOIN delivery.deliveries d ON d.id=s.delivery_id AND d.tenant_id=s.tenant_id AND d.store_id=s.store_id WHERE s.tenant_id=:t AND s.carrier_code='delhivery' AND s.pickup_location=:pickup AND (s.provider_pickup_id IS NOT NULL OR s.provider_status IN ('pickup_request_started','pickup_request_outcome_unknown','pickup_requested')) AND d.status NOT IN ('picked_up','in_transit','delivered','returned','awaiting_recipient_proof')`,{replacements:{t:tenantId,pickup:shipment.pickup_location},type:QueryTypes.SELECT,transaction:tx});
  if(Number(openPickup[0]?.count??0)>0)throw fail("DELHIVERY_PICKUP_ALREADY_OPEN_FOR_WAREHOUSE",409);
  const shipments=await sequelize.query<any>(`SELECT s.id,s.tracking_code AS "trackingCode",s.pickup_location AS "pickupLocation",s.provider_status AS "providerStatus" FROM delivery.carrier_shipments s JOIN delivery.deliveries d ON d.id=s.delivery_id AND d.tenant_id=s.tenant_id AND d.store_id=s.store_id WHERE s.tenant_id=:t AND s.store_id=:s AND s.carrier_code='delhivery' AND s.pickup_location=:pickup AND s.tracking_code IS NOT NULL AND s.provider_pickup_id IS NULL AND s.pickup_requested_at IS NULL AND s.status IN ('created','label_ready','tracking') AND d.status IN ('queued','assigned','accepted') AND COALESCE(s.provider_status,'') NOT IN ('pickup_request_outcome_unknown','pickup_request_started') ORDER BY s.created_at,s.id FOR UPDATE OF s`,{replacements:{t:tenantId,s:storeId,pickup:shipment.pickup_location},type:QueryTypes.SELECT,transaction:tx});
  if(!shipments.length)throw fail("DELHIVERY_PICKUP_NO_ELIGIBLE_SHIPMENTS",409);
  if(shipments.some((item:any)=>!item.trackingCode))throw fail("DELHIVERY_PICKUP_WAYBILL_REQUIRED",409);
  const claimed=await sequelize.query<any>(`UPDATE delivery.carrier_shipments SET provider_status='pickup_request_started',last_error=NULL,updated_at=now()
   WHERE tenant_id=:t AND store_id=:s AND id IN (:shipmentIds) AND provider_pickup_id IS NULL AND pickup_requested_at IS NULL
    AND COALESCE(provider_status,'') NOT IN ('pickup_request_started','pickup_request_outcome_unknown','pickup_requested') RETURNING id`,
   {replacements:{t:tenantId,s:storeId,shipmentIds:shipments.map((item:any)=>item.id)},type:QueryTypes.SELECT,transaction:tx});
  if(claimed.length!==shipments.length)throw fail("DELHIVERY_PICKUP_CONCURRENT_REQUEST_OR_RECOVERY_REQUIRED",409);
  return {replayed:false,pickupId:null,shipments};
 });
 if(group.replayed)return {shipmentId,status:"pickup_already_requested",pickupId:group.pickupId,replayed:true};
 const actionIds:string[]=[];let requestStarted=true;
 try{
  for(const item of group.shipments){const actionId=await beginCarrierAction(tenantId,storeId,item.id,actorId,"pickup_request",{idempotencyKey:item.id===shipmentId?input.idempotencyKey:randomUUID(),reason:input.reason});actionIds.push(actionId);}
  const result=await createDelhiveryPickupRequest(tenantId,{pickupDate:input.pickupDate,pickupTime:input.pickupTime,pickupLocation:String(group.shipments[0].pickupLocation??group.shipments[0].pickup_location),expectedPackageCount:group.shipments.length});
  for(const actionId of actionIds)await finishCarrierAction(tenantId,actionId,"accepted",result);
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipment_actions SET provider_action_id=:pickupId WHERE tenant_id=:t AND id IN (:actionIds)`,{replacements:{pickupId:result.pickupId,t:tenantId,actionIds},transaction:tx}));
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET provider_pickup_id=:pickupId,pickup_requested_at=now(),provider_status='pickup_requested',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id IN (:shipmentIds)`,{replacements:{pickupId:result.pickupId,t:tenantId,s:storeId,shipmentIds:group.shipments.map((item:any)=>item.id)},transaction:tx}));
  return {shipmentId,status:"pickup_requested",pickupId:result.pickupId,shipmentCount:group.shipments.length,shipmentIds:group.shipments.map((item:any)=>item.id)};
 }catch(error){
  if(requestStarted)await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE delivery.carrier_shipments SET provider_status='pickup_request_outcome_unknown',last_error=:error,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id IN (:shipmentIds) AND provider_status='pickup_request_started'`,{replacements:{t:tenantId,s:storeId,shipmentIds:group.shipments.map((item:any)=>item.id),error:error instanceof Error?error.message.slice(0,120):"DELHIVERY_PICKUP_REQUEST_FAILED"},transaction:tx}));
  await Promise.allSettled(actionIds.map(actionId=>finishCarrierAction(tenantId,actionId,"failed",undefined,error instanceof Error?error.message.slice(0,120):"DELHIVERY_PICKUP_REQUEST_FAILED")));
  throw error;
 }
}
export async function reconcileDelhiveryPickupRequest(tenantId:string,storeId:string,shipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id,s.tracking_code AS "trackingCode",s.provider_status AS "providerStatus",s.pickup_requested_at AS "pickupRequestedAt",s.provider_pickup_id AS "providerPickupId",s.exchange_fulfilment_id AS "exchangeFulfilmentId" FROM delivery.carrier_shipments s WHERE s.tenant_id=:t AND s.store_id=:s AND s.id=:id AND s.carrier_code='delhivery' FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);const shipment=rows[0];
 if(shipment.providerPickupId||shipment.pickupRequestedAt)return {shipmentId,status:"pickup_requested",pickupId:shipment.providerPickupId??null,reconciled:true,retrySafe:false};
 if(!["pickup_request_started","pickup_request_outcome_unknown"].includes(String(shipment.providerStatus)))return {shipmentId,status:shipment.providerStatus??"not_pending",reconciled:false,retrySafe:false};
 if(!/^\d{8,20}$/.test(String(shipment.trackingCode??"")))return {shipmentId,status:"pickup_request_outcome_unknown",reconciled:false,retrySafe:false,reason:"DELHIVERY_PICKUP_WAYBILL_REQUIRED"};
 const tracking=await trackDelhiveryWaybill(tenantId,String(shipment.trackingCode));
 if(!tracking.found)return {shipmentId,status:"pickup_request_outcome_unknown",reconciled:false,retrySafe:false,reason:"DELHIVERY_WAYBILL_NOT_FOUND"};
 const evidence=[tracking.currentStatus,...(tracking.events??[]).map((event:any)=>String(event.status)+" "+String(event.note))].filter(Boolean).map((value:any)=>String(value).toLowerCase());
 const pickupPattern=/\bpickup(?: request)? (?:created|scheduled|generated|confirmed|complete)\b|\bpickup initiated\b|\bready for pickup\b|\bpicked up\b/;
 if(!evidence.some((value:string)=>pickupPattern.test(value)))return {shipmentId,status:"pickup_request_outcome_unknown",reconciled:false,retrySafe:false,reason:"DELHIVERY_PICKUP_NOT_CONFIRMED"};
 const evidenceEvent=(tracking.events??[]).find((event:any)=>pickupPattern.test(String(event.status)+" "+String(event.note)));
 const pickupAt=evidenceEvent?.occurredAt?new Date(evidenceEvent.occurredAt):new Date();if(Number.isNaN(pickupAt.getTime()))throw fail("DELHIVERY_PICKUP_TIMESTAMP_INVALID",502);
 await withTenantTransaction(tenantId,async tx=>{
  const updated=await sequelize.query<any>(`UPDATE delivery.carrier_shipments SET pickup_requested_at=COALESCE(pickup_requested_at,:pickupAt),provider_status='pickup_requested',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status IN ('pickup_request_started','pickup_request_outcome_unknown') RETURNING id`,{replacements:{pickupAt:pickupAt.toISOString(),t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx});
  if(updated.length){
   await sequelize.query(`UPDATE delivery.carrier_shipment_actions SET status='accepted',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND carrier_shipment_id=:id AND action_code='pickup_request' AND status IN ('requested','failed')`,{replacements:{t:tenantId,id:shipmentId},transaction:tx});
   if(shipment.exchangeFulfilmentId)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note) SELECT :t,:f,'carrier_pickup_confirmed','shipped','shipped','delhivery',:tracking,:note WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_pickup_confirmed' AND e.carrier_code='delhivery' AND e.tracking_code=:tracking)`,{replacements:{t:tenantId,f:shipment.exchangeFulfilmentId,tracking:shipment.trackingCode,note:"Delhivery pickup confirmed by tracking reconciliation"},transaction:tx});
  }
 });
 return {shipmentId,status:"pickup_requested",reconciled:true,retrySafe:false};
}
export async function cancelDelhiveryCarrierShipment(tenantId:string,storeId:string,shipmentId:string,actorId:string,input:CarrierActionInput&{confirmed:boolean}){
 if(!input.confirmed||input.reason.trim().length<10||! /^[0-9a-f-]{36}$/i.test(input.idempotencyKey))throw fail("DELHIVERY_CANCELLATION_CONFIRMATION_REQUIRED",422);
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,carrier_code,status,provider_channel_order_id,exchange_fulfilment_id,tracking_code,provider_status FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
 const shipment=rows[0];if(shipment.carrier_code!=="delhivery"||!shipment.tracking_code)throw fail("DELHIVERY_CANCELLATION_NOT_SUPPORTED",422);
 if(["cancellation_started","cancellation_outcome_unknown","cancellation_requested","cancelled"].includes(String(shipment.provider_status)))return {shipmentId,status:String(shipment.provider_status),replayed:true};
 const actionId=await beginCarrierAction(tenantId,storeId,shipmentId,actorId,"shipment_cancel",input);let requestStarted=false;
 try{
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_started',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  requestStarted=true;
  const result=await cancelDelhiveryWaybill(tenantId,String(shipment.tracking_code),String(shipment.provider_channel_order_id??""));
  await finishCarrierAction(tenantId,actionId,"accepted",result);
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_requested',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.exchange_fulfilment_id)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events
    (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    SELECT :t,:f,'carrier_cancellation_requested','shipped','cancellation_requested','delhivery',:tracking,:note
    WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_cancellation_requested' AND e.tracking_code=:tracking)`,
    {replacements:{t:tenantId,f:shipment.exchange_fulfilment_id,tracking:shipment.tracking_code,note:input.reason.trim().slice(0,500)},transaction:tx});
  });
  return {shipmentId,status:"cancellation_requested",exchangeFulfilmentSynced:Boolean(shipment.exchange_fulfilment_id),providerResponse:result};
 }catch(error){
  await finishCarrierAction(tenantId,actionId,"failed",undefined,error instanceof Error?error.message.slice(0,120):"DELHIVERY_CANCELLATION_FAILED");
  if(requestStarted)await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_outcome_unknown',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  throw error;
 }
}
export async function reconcileDelhiveryCarrierCancellation(tenantId:string,storeId:string,shipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id,s.tracking_code AS "trackingCode",s.provider_status AS "providerStatus",s.exchange_fulfilment_id AS "exchangeFulfilmentId",a.id AS "actionId"
  FROM delivery.carrier_shipments s LEFT JOIN LATERAL(SELECT id FROM delivery.carrier_shipment_actions WHERE tenant_id=s.tenant_id AND carrier_shipment_id=s.id AND action_code='shipment_cancel' ORDER BY created_at DESC,id DESC LIMIT 1) a ON true
  WHERE s.tenant_id=:t AND s.store_id=:s AND s.id=:id AND s.carrier_code='delhivery' FOR UPDATE OF s`,
  {replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
 const shipment=rows[0];
 if(!["cancellation_outcome_unknown","cancellation_started","cancellation_requested"].includes(String(shipment.providerStatus)))return {shipmentId,status:shipment.providerStatus??"not_pending",reconciled:false,retrySafe:false};
 if(!/^\d{8,20}$/.test(String(shipment.trackingCode??"")))throw fail("DELHIVERY_CANCELLATION_WAYBILL_REQUIRED",409);
 const tracking=await trackDelhiveryWaybill(tenantId,String(shipment.trackingCode));
 if(!tracking.found)return {shipmentId,status:"outcome_unknown",providerStatus:"not_found",reconciled:false,retrySafe:false};
 const status=String(tracking.currentStatus??"").trim().toLowerCase();
 if(/\b(cancelled|canceled)\b/.test(status)){
  const eventId="delhivery-cancel-reconcile:"+createHash("sha256").update([shipmentId,tracking.waybill,status].join("|")).digest("hex");
  const applied=await applyCarrierDeliveryWebhook(tenantId,"delhivery",{eventId,trackingCode:tracking.waybill,status:"cancelled",note:"Cancellation confirmed by Delhivery tracking reconciliation"});
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancelled',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status IN ('cancellation_outcome_unknown','cancellation_started','cancellation_requested')",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.actionId)await sequelize.query("UPDATE delivery.carrier_shipment_actions SET status='accepted',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:shipment.actionId},transaction:tx});
   if(shipment.exchangeFulfilmentId)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events
    (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    SELECT :t,:f,'carrier_cancellation_confirmed','shipped','failed','delhivery',:tracking,:note
    WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_cancellation_confirmed' AND e.tracking_code=:tracking)`,
    {replacements:{t:tenantId,f:shipment.exchangeFulfilmentId,tracking:tracking.waybill,note:"Delhivery tracking confirms cancellation"},transaction:tx});
  });
  return {shipmentId,status:"cancelled",providerStatus:tracking.currentStatus,reconciled:true,retrySafe:false,webhookOutcome:applied.outcome};
 }
 if(/\b(picked|dispatched|in transit|out for delivery|delivered|rto|returned)\b/.test(status)){
  const dispatchEventId="delhivery-cancel-dispatch:"+createHash("sha256").update([shipmentId,tracking.waybill,status].join("|")).digest("hex");
  const webhookOutcome=await applyCarrierDeliveryWebhook(tenantId,"delhivery",{eventId:dispatchEventId,trackingCode:tracking.waybill,status:tracking.currentStatus,note:"Provider tracking shows shipment progressed; cancellation was not effective"});
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_rejected_after_dispatch',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status IN ('cancellation_outcome_unknown','cancellation_started','cancellation_requested')",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.actionId)await sequelize.query("UPDATE delivery.carrier_shipment_actions SET status='failed',last_error='DELHIVERY_CANCELLATION_NOT_EFFECTIVE_AFTER_DISPATCH',updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:shipment.actionId},transaction:tx});
  });
  return {shipmentId,status:"cancellation_rejected_after_dispatch",providerStatus:tracking.currentStatus,reconciled:true,retrySafe:false,webhookOutcome};
 }
 return {shipmentId,status:"outcome_unknown",providerStatus:tracking.currentStatus,reconciled:false,retrySafe:false,reason:"PROVIDER_TRACKING_DOES_NOT_CONFIRM_CANCELLATION"};
}
export async function cancelShiprocketCarrierShipment(tenantId:string,storeId:string,shipmentId:string,actorId:string,input:CarrierActionInput&{confirmed:boolean}){
 if(!input.confirmed||input.reason.trim().length<10||! /^[0-9a-f-]{36}$/i.test(input.idempotencyKey))throw fail("SHIPROCKET_CANCELLATION_CONFIRMATION_REQUIRED",422);
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,carrier_code,status,provider_status,provider_order_id,provider_shipment_id,tracking_code FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);const shipment=rows[0];
 if(shipment.carrier_code!=="shiprocket"||!shipment.provider_shipment_id||!shipment.tracking_code)throw fail("SHIPROCKET_CANCELLATION_NOT_SUPPORTED",422);
 if(["cancellation_started","cancellation_outcome_unknown","cancellation_requested"].includes(String(shipment.provider_status)))
  return {shipmentId,status:String(shipment.provider_status),reconcileFirst:true,retrySafe:false};
 const details=await getShiprocketShipmentDetails(tenantId,Number(shipment.provider_shipment_id));const provider=details.data??details;
 if(String(provider.id??shipment.provider_shipment_id)!==String(shipment.provider_shipment_id)||String(provider.order_id??shipment.provider_order_id)!==String(shipment.provider_order_id))throw fail("SHIPROCKET_RECONCILIATION_IDENTITY_MISMATCH",409);
 const statusCode=Number(provider.status_code??provider.shipment_status_id??provider.status);const statusText=String(provider.status??provider.shipment_status??"").toLowerCase();
 if(statusCode===8||/cancelled|canceled/.test(statusText))return {shipmentId,status:"cancelled",replayed:true};
 if(statusCode===16||/cancellation requested/.test(statusText))return {shipmentId,status:"cancellation_requested",replayed:true};
 const afterPickup=[6,7,9,10,17,18,19,21,40,41,42,46].includes(statusCode)||/out for pickup|picked up|shipped|in transit|out for delivery|delivered|rto/.test(statusText);
 if(afterPickup)throw fail("SHIPROCKET_CANCELLATION_NOT_ALLOWED_AFTER_PICKUP",409);
 const actionId=await beginCarrierAction(tenantId,storeId,shipmentId,actorId,"shipment_cancel",input);let requestStarted=false;
 try{
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_started',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  requestStarted=true;
  const result=await cancelShiprocketShipmentByAwb(tenantId,String(shipment.tracking_code));
  await finishCarrierAction(tenantId,actionId,"accepted",result);
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_requested',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  return {shipmentId,status:"cancellation_requested",providerResult:result};
 }catch(error){
  await finishCarrierAction(tenantId,actionId,"failed",undefined,error instanceof Error?error.message.slice(0,120):"SHIPROCKET_CANCELLATION_FAILED");
  if(requestStarted)await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_outcome_unknown',last_error=:error,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{error:error instanceof Error?error.message.slice(0,120):"SHIPROCKET_CANCELLATION_FAILED",t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  throw error;
 }
}
export async function reconcileShiprocketPickupRequest(tenantId:string,storeId:string,shipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,provider_order_id AS "providerOrderId",provider_shipment_id AS "providerShipmentId",provider_status AS "providerStatus",pickup_requested_at AS "pickupRequestedAt",exchange_fulfilment_id AS "exchangeFulfilmentId",tracking_code AS "trackingCode" FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id AND carrier_code='shiprocket' FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);const shipment=rows[0];
 if(!["pickup_request_started","pickup_request_outcome_unknown"].includes(String(shipment.providerStatus)))return {shipmentId,status:shipment.providerStatus??"not_pending",reconciled:Boolean(shipment.pickupRequestedAt),retrySafe:false};
 if(!shipment.providerShipmentId||!shipment.providerOrderId)return {shipmentId,status:"pickup_request_outcome_unknown",reconciled:false,retrySafe:false,reason:"SHIPROCKET_PROVIDER_IDENTIFIERS_INCOMPLETE"};
 const details=await getShiprocketShipmentDetails(tenantId,Number(shipment.providerShipmentId)),data=details.data??details;
 if(String(data.id??"")!==String(shipment.providerShipmentId)||String(data.order_id??"")!==String(shipment.providerOrderId))throw fail("SHIPROCKET_PICKUP_RECOVERY_IDENTITY_MISMATCH",409);
 const code=Number(data.status_code??data.shipment_status_id??data.status),statusText=String(data.status??data.shipment_status??"").toLowerCase();
 const confirmed=Boolean(data.pickup_generated_date||data.pickup_token_number||[3,4,5,6,7,9,10,15,17,18,19,21,22,27,42].includes(code)||/pickup.{0,20}(scheduled|generated|booked)|ready for pickup|picked up/.test(statusText));
 if(!confirmed)return {shipmentId,status:"pickup_request_outcome_unknown",reconciled:false,retrySafe:false,reason:"SHIPROCKET_PICKUP_NOT_CONFIRMED"};
 const pickupAt=data.pickup_generated_date?new Date(data.pickup_generated_date):new Date();if(Number.isNaN(pickupAt.getTime()))throw fail("SHIPROCKET_PICKUP_TIMESTAMP_INVALID",502);
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`UPDATE delivery.carrier_shipments SET pickup_requested_at=COALESCE(pickup_requested_at,:pickupAt),provider_status='pickup_requested',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status IN ('pickup_request_started','pickup_request_outcome_unknown')`,{replacements:{pickupAt:pickupAt.toISOString(),t:tenantId,s:storeId,id:shipmentId},transaction:tx});
  if(shipment.exchangeFulfilmentId){const note=("Shiprocket pickup confirmed by provider reconciliation"+(data.pickup_token_number?"; token "+String(data.pickup_token_number).slice(0,80):"")).slice(0,500);
   await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    SELECT :t,:f,'carrier_pickup_confirmed','shipped','shipped','shiprocket',:tracking,:note WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_pickup_confirmed' AND e.carrier_code='shiprocket' AND e.tracking_code=:tracking)`,{replacements:{t:tenantId,f:shipment.exchangeFulfilmentId,tracking:shipment.trackingCode??"",note},transaction:tx});}
 });
 return {shipmentId,status:"pickup_requested",reconciled:true,retrySafe:false};
}
export async function reconcileShiprocketCarrierCancellation(tenantId:string,storeId:string,shipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT s.id,s.provider_order_id AS "providerOrderId",s.provider_shipment_id AS "providerShipmentId",
  s.tracking_code AS "trackingCode",s.provider_status AS "providerStatus",s.exchange_fulfilment_id AS "exchangeFulfilmentId",
  a.id AS "actionId" FROM delivery.carrier_shipments s
  LEFT JOIN LATERAL(SELECT id FROM delivery.carrier_shipment_actions WHERE tenant_id=s.tenant_id AND carrier_shipment_id=s.id AND action_code='shipment_cancel' ORDER BY created_at DESC,id DESC LIMIT 1) a ON true
  WHERE s.tenant_id=:t AND s.store_id=:s AND s.id=:id AND s.carrier_code='shiprocket' FOR UPDATE OF s`,
  {replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
 const shipment=rows[0];
 if(!["cancellation_started","cancellation_outcome_unknown","cancellation_requested"].includes(String(shipment.providerStatus)))
  return {shipmentId,status:shipment.providerStatus??"not_pending",reconciled:false,retrySafe:false};
 if(!shipment.providerShipmentId||!shipment.providerOrderId||!shipment.trackingCode)
  return {shipmentId,status:"outcome_unknown",reconciled:false,retrySafe:false,reason:"SHIPROCKET_PROVIDER_IDENTIFIERS_INCOMPLETE"};
 let details:any;
 try{details=await getShiprocketShipmentDetails(tenantId,Number(shipment.providerShipmentId));}
 catch{return {shipmentId,status:"outcome_unknown",reconciled:false,retrySafe:false,reason:"SHIPROCKET_STATUS_LOOKUP_UNAVAILABLE"};}
 const provider=details?.data??details;
 if(String(provider?.id??"")!==String(shipment.providerShipmentId)||String(provider?.order_id??"")!==String(shipment.providerOrderId))
  throw fail("SHIPROCKET_RECONCILIATION_IDENTITY_MISMATCH",409);
 const statusCode=Number(provider.status_code??provider.shipment_status_id??provider.status);
 const statusText=String(provider.status??provider.shipment_status??"").trim().toLowerCase();
 if(statusCode===8||/\b(cancelled|canceled)\b/.test(statusText)){
  const eventId="shiprocket-cancel-reconcile:"+createHash("sha256").update([shipmentId,shipment.trackingCode,statusCode,statusText].join("|")).digest("hex");
  const webhookOutcome=await applyCarrierDeliveryWebhook(tenantId,"shiprocket",{eventId,trackingCode:String(shipment.trackingCode),status:"cancelled",note:"Shiprocket shipment details confirm cancellation"});
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancelled',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status IN ('cancellation_started','cancellation_outcome_unknown','cancellation_requested')",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.actionId)await sequelize.query("UPDATE delivery.carrier_shipment_actions SET status='accepted',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:shipment.actionId},transaction:tx});
  });
  return {shipmentId,status:"cancelled",providerStatus:provider.status??provider.shipment_status,reconciled:true,retrySafe:false,webhookOutcome};
 }
 if(statusCode===16||/cancellation requested/.test(statusText))
  return {shipmentId,status:"cancellation_requested",providerStatus:provider.status??provider.shipment_status,reconciled:false,retrySafe:false};
 const afterPickup=[6,7,9,10,17,18,19,21,40,41,42,46].includes(statusCode)||/out for pickup|picked up|shipped|in transit|out for delivery|delivered|rto|returned/.test(statusText);
 if(afterPickup){
  const mapped=mapShiprocketStatus(statusText)??"in transit";
  const eventId="shiprocket-cancel-dispatch:"+createHash("sha256").update([shipmentId,shipment.trackingCode,statusCode,statusText].join("|")).digest("hex");
  const webhookOutcome=await applyCarrierDeliveryWebhook(tenantId,"shiprocket",{eventId,trackingCode:String(shipment.trackingCode),status:mapped,note:"Shiprocket tracking confirms shipment progressed; cancellation was not effective"});
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='cancellation_rejected_after_dispatch',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND provider_status IN ('cancellation_started','cancellation_outcome_unknown','cancellation_requested')",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.actionId)await sequelize.query("UPDATE delivery.carrier_shipment_actions SET status='failed',last_error='SHIPROCKET_CANCELLATION_NOT_EFFECTIVE_AFTER_PICKUP',updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:shipment.actionId},transaction:tx});
  });
  return {shipmentId,status:"cancellation_rejected_after_dispatch",providerStatus:provider.status??provider.shipment_status,reconciled:true,retrySafe:false,webhookOutcome};
 }
 return {shipmentId,status:"outcome_unknown",providerStatus:provider.status??provider.shipment_status,reconciled:false,retrySafe:false,reason:"SHIPROCKET_STATUS_DOES_NOT_CONFIRM_CANCELLATION"};
}

export async function listShiprocketNdrForStore(tenantId:string,storeId:string,input:{page:number;perPage:number;search?:string}){
 const local=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT cs.id,cs.tracking_code AS awb,o.order_number AS "orderNumber" FROM delivery.carrier_shipments cs LEFT JOIN delivery.deliveries d ON d.id=cs.delivery_id AND d.tenant_id=cs.tenant_id AND d.store_id=cs.store_id LEFT JOIN commerce.orders o ON o.id=d.order_id AND o.tenant_id=d.tenant_id WHERE cs.tenant_id=:t AND cs.store_id=:s AND cs.carrier_code='shiprocket' AND cs.tracking_code IS NOT NULL`,{replacements:{t:tenantId,s:storeId},type:QueryTypes.SELECT,transaction:tx}));
 if(!local.length)return {items:[],page:input.page,perPage:input.perPage,total:0};
 const response=await listShiprocketNdr(tenantId,{page:input.page,perPage:input.perPage,search:input.search});
 const root:any=response.data??response;const candidates=Array.isArray(root)?root:[root.data,root.ndr,root.shipments,response.data?.data,response.data?.ndr,response.data?.shipments].find(Array.isArray)??[];
 const byAwb=new Map(local.map(x=>[String(x.awb),x]));
 const items=candidates.map((entry:any)=>{const awb=String(entry.awb_code??entry.awb??entry.tracking_code??entry.shipment_awb??"").trim();const match=byAwb.get(awb);if(!match)return null;return {carrierShipmentId:match.id,awb,orderNumber:match.orderNumber??null,ndrReason:String(entry.ndr_reason??entry.reason??entry.remarks??"").slice(0,300),attemptCount:Number(entry.attempt_count??entry.ndr_attempt??entry.attempts??0),courierName:String(entry.courier_name??entry.courier??"").slice(0,120),status:String(entry.status??entry.shipment_status??"ndr").slice(0,80)};}).filter(Boolean);
 return {items,page:input.page,perPage:input.perPage,total:Number(root.total??root.total_records??items.length),providerHasMore:Boolean(root.next_page_url??root.next_page)};
}
export async function performShiprocketNdrAction(tenantId:string,storeId:string,shipmentId:string,actorId:string,input:{action:"re-attempt"|"return";comments:string;confirmReturn:boolean;idempotencyKey:string;phone?:string;address1?:string;address2?:string;deferredDate?:string}){
 if(input.action==="return"&&!input.confirmReturn)throw fail("SHIPROCKET_RTO_CONFIRMATION_REQUIRED",422);
 if(!/^[0-9a-f-]{36}$/i.test(input.idempotencyKey)||input.comments.trim().length<10)throw fail("SHIPROCKET_NDR_ACTION_INVALID",422);
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,carrier_code,tracking_code,provider_status,exchange_fulfilment_id FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
 const shipment=rows[0];
 if(shipment.carrier_code!=="shiprocket"||!shipment.tracking_code)throw fail("SHIPROCKET_NDR_ACTION_NOT_SUPPORTED",422);
 if(["cancellation_started","cancellation_outcome_unknown","cancellation_requested","cancelled","ndr_action_started","ndr_action_outcome_unknown"].includes(String(shipment.provider_status)))throw fail("SHIPROCKET_SHIPMENT_ACTION_PENDING_OR_UNKNOWN",409);
 const ndr=await getShiprocketNdrDetails(tenantId,String(shipment.tracking_code));const detail=ndr.data??ndr;
 if(!detail||typeof detail!=="object"||Array.isArray(detail))throw fail("SHIPROCKET_NDR_DETAILS_INVALID",502);
 const actionId=await beginCarrierAction(tenantId,storeId,shipmentId,actorId,input.action==="return"?"ndr_return":"ndr_reattempt",{idempotencyKey:input.idempotencyKey,reason:input.comments});
 let requestStarted=false;
 try{
  const claimed=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("UPDATE delivery.carrier_shipments SET provider_status='ndr_action_started',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id AND COALESCE(provider_status,'') NOT IN ('cancellation_started','cancellation_outcome_unknown','cancellation_requested','cancelled','ndr_action_started','ndr_action_outcome_unknown') RETURNING id",{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
  if(!claimed.length)throw fail("SHIPROCKET_SHIPMENT_ACTION_PENDING_OR_UNKNOWN",409);
  requestStarted=true;
  const result=await actShiprocketNdr(tenantId,String(shipment.tracking_code),input);
  await finishCarrierAction(tenantId,actionId,"accepted",result);
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status=:status,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId,status:input.action==="return"?"rto_requested":"ndr_reattempt_requested"},transaction:tx});
   if(shipment.exchange_fulfilment_id)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    SELECT :t,:f,'carrier_ndr_action_submitted','shipped','shipped','shiprocket',:tracking,:note
    WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_ndr_action_submitted' AND e.tracking_code=:tracking AND e.note=:note)`,
    {replacements:{t:tenantId,f:shipment.exchange_fulfilment_id,tracking:shipment.tracking_code,note:(input.action+": "+input.comments).slice(0,500)},transaction:tx});
  });
  return {shipmentId,actionId,awb:shipment.tracking_code,action:input.action,status:"submitted",exchangeFulfilmentSynced:Boolean(shipment.exchange_fulfilment_id)};
 }catch(error){
  await finishCarrierAction(tenantId,actionId,"failed",undefined,error instanceof Error?error.message.slice(0,120):"SHIPROCKET_NDR_ACTION_FAILED");
  if(requestStarted)await withTenantTransaction(tenantId,async tx=>{
   const message=error instanceof Error?error.message.slice(0,120):"SHIPROCKET_NDR_ACTION_OUTCOME_UNKNOWN";
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='ndr_action_outcome_unknown',last_error=:error,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{error:message,t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.exchange_fulfilment_id)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    SELECT :t,:f,'carrier_ndr_action_outcome_unknown','shipped','shipped','shiprocket',:tracking,:note
    WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_ndr_action_outcome_unknown' AND e.tracking_code=:tracking AND e.note=:note)`,
    {replacements:{t:tenantId,f:shipment.exchange_fulfilment_id,tracking:shipment.tracking_code,note:message},transaction:tx});
  });
  throw error;
 }
}
export async function getShiprocketCarrierNdrActionStatus(tenantId:string,storeId:string,shipmentId:string,actionId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT a.id,a.status AS "localStatus",a.last_error AS "lastError",s.tracking_code AS "trackingCode",s.exchange_fulfilment_id AS "exchangeFulfilmentId"
  FROM delivery.carrier_shipment_actions a JOIN delivery.carrier_shipments s ON s.id=a.carrier_shipment_id AND s.tenant_id=a.tenant_id AND s.store_id=a.store_id
  WHERE a.tenant_id=:t AND a.store_id=:s AND a.carrier_shipment_id=:shipment AND a.id=:action AND a.action_code IN ('ndr_return','ndr_reattempt') AND s.carrier_code='shiprocket' FOR UPDATE OF a,s`,
  {replacements:{t:tenantId,s:storeId,shipment:shipmentId,action:actionId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("SHIPROCKET_NDR_ACTION_NOT_FOUND",404);
 const action=rows[0];let detail:any;
 try{const response=await getShiprocketNdrDetails(tenantId,String(action.trackingCode));detail=response?.data??response;}
 catch{return {actionId,localStatus:action.localStatus,providerStatus:"lookup_unavailable",completed:false,retrySafe:false};}
 const candidates=[detail?.action_status,detail?.ndr_action_status,detail?.ndr_status,detail?.status,detail?.data?.action_status,detail?.data?.ndr_action_status,detail?.data?.status];
 const status=String(candidates.find((v:any)=>typeof v==="string"&&v.trim())??"").trim().toLowerCase();
 const succeeded=["success","succeeded","accepted","submitted","completed","reattempt_requested","re-attempt requested","rto_requested","return_requested"].includes(status);
 const rejected=["failed","failure","rejected","declined","error"].includes(status);
 const providerStatus=succeeded?"succeeded":rejected?"failed":"pending_or_unconfirmed";
 if(succeeded||rejected)await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE delivery.carrier_shipment_actions SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:succeeded?"accepted":"failed",error:rejected?String(detail?.message??detail?.error??"Shiprocket rejected NDR action").slice(0,120):null,t:tenantId,id:actionId},transaction:tx});
  await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:shipment AND provider_status IN ('ndr_action_started','ndr_action_outcome_unknown','ndr_reattempt_requested','rto_requested')",{replacements:{status:succeeded?"ndr_action_confirmed":"ndr_action_rejected",error:rejected?String(detail?.message??detail?.error??"SHIPROCKET_NDR_ACTION_REJECTED").slice(0,120):null,t:tenantId,s:storeId,shipment:shipmentId},transaction:tx});
  if(action.exchangeFulfilmentId)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
   SELECT :t,:f,'carrier_ndr_action_result','shipped','shipped','shiprocket',:tracking,:note
   WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_ndr_action_result' AND e.tracking_code=:tracking AND e.note=:note)`,
   {replacements:{t:tenantId,f:action.exchangeFulfilmentId,tracking:action.trackingCode,note:("NDR "+providerStatus+": "+status).slice(0,500)},transaction:tx});
 });
 return {actionId,localStatus:action.localStatus,providerStatus,providerReportedStatus:status||null,completed:succeeded||rejected,retrySafe:false};
}

export async function performDelhiveryCarrierNdrAction(tenantId:string,storeId:string,shipmentId:string,actorId:string,input:{action:"reattempt"|"edit_details"|"defer_delivery";reason:string;idempotencyKey:string;name?:string;phone?:string;address?:string;deferredDate?:string}){
 if(input.reason.trim().length<10||!/^[0-9a-f-]{36}$/i.test(input.idempotencyKey))throw fail("DELHIVERY_NDR_ACTION_INVALID",422);
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,carrier_code,tracking_code,provider_status,exchange_fulfilment_id FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id FOR UPDATE`,{replacements:{t:tenantId,s:storeId,id:shipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("CARRIER_SHIPMENT_NOT_FOUND",404);
 const shipment=rows[0];if(shipment.carrier_code!=="delhivery"||!/^\d{8,20}$/.test(String(shipment.tracking_code??"")))throw fail("DELHIVERY_NDR_ACTION_NOT_SUPPORTED",422);
 if(["cancellation_started","cancellation_outcome_unknown","cancellation_requested","cancelled","ndr_action_started","ndr_action_outcome_unknown"].includes(String(shipment.provider_status)))throw fail("DELHIVERY_SHIPMENT_ACTION_PENDING_OR_UNKNOWN",409);
 const actionId=await beginCarrierAction(tenantId,storeId,shipmentId,actorId,"ndr_"+input.action,{idempotencyKey:input.idempotencyKey,reason:input.reason});
 let requestStarted=false;
 try{
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='ndr_action_started',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  requestStarted=true;
  const result=await performDelhiveryNdrAction(tenantId,{waybill:String(shipment.tracking_code),action:input.action,...(input.name?{name:input.name}:{}),...(input.phone?{phone:input.phone}:{}),...(input.address?{address:input.address}:{}),...(input.deferredDate?{deferredDate:input.deferredDate}:{})});
  // Persist the provider operation reference before any subsequent local state transition.
  // If a later database write fails, the operator can still poll this exact UPL id safely.
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipment_actions SET provider_action_id=:providerActionId WHERE tenant_id=:t AND id=:id",{replacements:{providerActionId:result.providerActionId,t:tenantId,id:actionId},transaction:tx}));
  await finishCarrierAction(tenantId,actionId,"accepted",result);
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='ndr_action_submitted',last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx});
   if(shipment.exchange_fulfilment_id)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events
    (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
    SELECT :t,:f,'carrier_ndr_action_submitted','shipped','shipped','delhivery',:tracking,:note
    WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_ndr_action_submitted' AND e.tracking_code=:tracking AND e.note=:note)`,
    {replacements:{t:tenantId,f:shipment.exchange_fulfilment_id,tracking:shipment.tracking_code,note:(input.action+": "+input.reason).slice(0,500)},transaction:tx});
  });
  return {shipmentId,actionId,providerActionId:result.providerActionId,status:"submitted",exchangeFulfilmentSynced:Boolean(shipment.exchange_fulfilment_id)};
 }catch(error){
  await finishCarrierAction(tenantId,actionId,"failed",undefined,error instanceof Error?error.message.slice(0,120):"DELHIVERY_NDR_ACTION_FAILED");
  if(requestStarted)await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_shipments SET provider_status='ndr_action_outcome_unknown',updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:shipmentId},transaction:tx}));
  throw error;
 }
}
export async function getDelhiveryCarrierNdrActionStatus(tenantId:string,storeId:string,shipmentId:string,actionId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT a.id,a.provider_action_id AS "providerActionId",a.status AS "localStatus",s.tracking_code AS "trackingCode",s.exchange_fulfilment_id AS "exchangeFulfilmentId"
  FROM delivery.carrier_shipment_actions a JOIN delivery.carrier_shipments s ON s.id=a.carrier_shipment_id AND s.tenant_id=a.tenant_id AND s.store_id=a.store_id
  WHERE a.tenant_id=:t AND a.store_id=:s AND a.carrier_shipment_id=:shipment AND a.id=:action AND a.action_code LIKE 'ndr_%' AND s.carrier_code='delhivery' FOR UPDATE OF a,s`,
  {replacements:{t:tenantId,s:storeId,shipment:shipmentId,action:actionId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("DELHIVERY_NDR_ACTION_NOT_FOUND",404);
 const action=rows[0];if(!action.providerActionId)return {actionId,localStatus:action.localStatus,providerStatus:"not_submitted",completed:false};
 const result=await getDelhiveryNdrActionStatus(tenantId,String(action.providerActionId));
 const waybill=String(action.trackingCode);
 const matches=(item:any)=>String(item?.waybill??item?.wb??item?.awb??item)===waybill;
 const succeeded=result.success.some(matches),failed=result.failed.some(matches);
 const providerStatus=succeeded?"succeeded":failed?"failed":result.completed?"completed_other_shipments":"pending";
 if(succeeded||failed)await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE delivery.carrier_shipment_actions SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:succeeded?"accepted":"failed",error:failed?String(result.remark??"Delhivery rejected NDR action").slice(0,120):null,t:tenantId,id:actionId},transaction:tx});
  await sequelize.query("UPDATE delivery.carrier_shipments SET provider_status=:status,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:shipment AND provider_status IN ('ndr_action_submitted','ndr_action_outcome_unknown')",{replacements:{status:succeeded?"ndr_action_confirmed":"ndr_action_rejected",t:tenantId,s:storeId,shipment:shipmentId},transaction:tx});
  if(action.exchangeFulfilmentId)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events
   (tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
   SELECT :t,:f,'carrier_ndr_action_result','shipped','shipped','delhivery',:tracking,:note
   WHERE NOT EXISTS(SELECT 1 FROM commerce.order_exchange_replacement_fulfilment_events e WHERE e.tenant_id=:t AND e.fulfilment_id=:f AND e.event_type='carrier_ndr_action_result' AND e.tracking_code=:tracking AND e.note=:note)`,
   {replacements:{t:tenantId,f:action.exchangeFulfilmentId,tracking:waybill,note:("NDR "+providerStatus+": "+String(result.remark??"")).slice(0,500)},transaction:tx});
 });
 return {actionId,providerActionId:action.providerActionId,localStatus:action.localStatus,providerStatus,completed:succeeded||failed,remark:result.remark};
}

export async function reconcileDelhiveryPickupBatch(tenantId:string,storeId:string){
 const candidates=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND carrier_code='delhivery' AND provider_status IN ('pickup_request_started','pickup_request_outcome_unknown') AND provider_pickup_id IS NULL AND pickup_requested_at IS NULL AND tracking_code IS NOT NULL ORDER BY updated_at,id LIMIT 50`,{replacements:{t:tenantId,s:storeId},type:QueryTypes.SELECT,transaction:tx}));
 const results:any[]=[];
 for(const candidate of candidates){
  try{results.push(await reconcileDelhiveryPickupRequest(tenantId,storeId,String(candidate.id)));}
  catch(error){results.push({shipmentId:String(candidate.id),status:"recovery_error",reconciled:false,retrySafe:false,error:error instanceof Error?error.message.slice(0,120):"DELHIVERY_PICKUP_RECOVERY_FAILED"});}
 }
 return {scanned:results.length,confirmed:results.filter(x=>x.reconciled).length,unresolved:results.filter(x=>!x.reconciled&&x.status!=="recovery_error").length,errors:results.filter(x=>x.status==="recovery_error").length,results};
}

export async function reconcileShiprocketPickupBatch(tenantId:string,storeId:string){
 const candidates=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id FROM delivery.carrier_shipments WHERE tenant_id=:t AND store_id=:s AND carrier_code='shiprocket' AND provider_status IN ('pickup_request_started','pickup_request_outcome_unknown') AND pickup_requested_at IS NULL AND provider_order_id IS NOT NULL AND provider_shipment_id IS NOT NULL ORDER BY updated_at,id LIMIT 50`,{replacements:{t:tenantId,s:storeId},type:QueryTypes.SELECT,transaction:tx}));
 const results:any[]=[];
 for(const candidate of candidates){
  try{results.push(await reconcileShiprocketPickupRequest(tenantId,storeId,String(candidate.id)));}
  catch(error){results.push({shipmentId:String(candidate.id),status:"recovery_error",reconciled:false,retrySafe:false,error:error instanceof Error?error.message.slice(0,120):"SHIPROCKET_PICKUP_RECOVERY_FAILED"});}
 }
 return {scanned:results.length,confirmed:results.filter(x=>x.reconciled).length,unresolved:results.filter(x=>!x.reconciled&&x.status!=="recovery_error").length,errors:results.filter(x=>x.status==="recovery_error").length,results};
}
