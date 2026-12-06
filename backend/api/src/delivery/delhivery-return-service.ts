import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getDelhiveryCredentials} from "./delhivery-credential-vault.js";
import {checkDelhiveryPincodeServiceability,manifestDelhiveryShipment,trackDelhiveryWaybill} from "./delhivery-client.js";

const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
const hash=(value:unknown)=>createHash("sha256").update(typeof value==="string"?value:JSON.stringify(value)).digest("hex");
const clean=(value:string)=>value.replace(/&/g,"and").replace(/#/g," No. ").replace(/%/g,"").replace(/;/g,",").replace(/\\/g,"/").trim();
const stateNames:Record<string,string>={AP:"Andhra Pradesh",AR:"Arunachal Pradesh",AS:"Assam",BR:"Bihar",CG:"Chhattisgarh",GA:"Goa",GJ:"Gujarat",HR:"Haryana",HP:"Himachal Pradesh",JH:"Jharkhand",KA:"Karnataka",KL:"Kerala",MP:"Madhya Pradesh",MH:"Maharashtra",MN:"Manipur",ML:"Meghalaya",MZ:"Mizoram",NL:"Nagaland",OD:"Odisha",PB:"Punjab",RJ:"Rajasthan",SK:"Sikkim",TN:"Tamil Nadu",TS:"Telangana",TR:"Tripura",UP:"Uttar Pradesh",UK:"Uttarakhand",WB:"West Bengal",AN:"Andaman and Nicobar Islands",CH:"Chandigarh",DN:"Dadra and Nagar Haveli and Daman and Diu",DL:"Delhi",JK:"Jammu and Kashmir",LA:"Ladakh",LD:"Lakshadweep",PY:"Puducherry"};

function reverseStatus(value:string){
 const v=value.toLowerCase();
 if(v.includes("dto")||v.includes("delivered to origin")||v.includes("return delivered")||v.includes("returned to client"))return "delivered_to_warehouse";
 if(v.includes("cn cancelled")||v.includes("cn canceled")||v==="cancelled"||v==="canceled"||v.includes("pickup cancelled"))return "cancelled";
 if(v.includes("pending")||v.includes("scheduled")||v.includes("pp open"))return "created";
 if(v.includes("picked")||v.includes("pu in transit")||v.includes("in transit")||v.includes("dispatched")||v.includes("out for delivery"))return "tracking";
 if(v.includes("returned")||v.includes("rto"))return "delivered_to_warehouse";
 return "tracking";
}

async function appendEvent(tenantId:string,returnShipmentId:string,event:{eventType:string;fromStatus?:string|null;toStatus?:string|null;providerStatus?:string|null;providerEventId?:string|null;payloadHash?:string|null;actorUserId?:string|null;note?:string|null;metadata?:unknown;occurredAt?:string|null}){
 await withTenantTransaction(tenantId,tx=>sequelize.query(`INSERT INTO delivery.carrier_return_shipment_events(tenant_id,return_shipment_id,event_type,from_status,to_status,provider_status,provider_event_id,payload_hash,actor_user_id,note,metadata,occurred_at)
 VALUES(:t,:id,:type,:from,:to,:provider,:eventId,:hash,:actor,:note,CAST(:metadata AS jsonb),COALESCE(:occurredAt::timestamptz,now())) ON CONFLICT(tenant_id,provider_event_id) DO NOTHING`,{replacements:{t:tenantId,id:returnShipmentId,type:event.eventType,from:event.fromStatus??null,to:event.toStatus??null,provider:event.providerStatus??null,eventId:event.providerEventId??null,hash:event.payloadHash??null,actor:event.actorUserId??null,note:event.note??null,metadata:JSON.stringify(event.metadata??{}),occurredAt:event.occurredAt??null},transaction:tx}));
}

export async function createDelhiveryReversePickup(tenantId:string,storeId:string,requestId:string,actorId:string,input:{packageWeightKg:number;lengthCm:number;widthCm:number;heightCm:number;pickupLocation:string;ewaybill?:string;idempotencyKey:string;reason:string}){
 if(!/^[0-9a-f-]{36}$/i.test(requestId)||!/^[0-9a-f-]{36}$/i.test(input.idempotencyKey)||input.reason.trim().length<10||!Number.isFinite(input.packageWeightKg)||input.packageWeightKg<=0||input.packageWeightKg>1000||![input.lengthCm,input.widthCm,input.heightCm].every(v=>Number.isFinite(v)&&v>0&&v<=500)||input.pickupLocation.trim().length<2||input.pickupLocation.length>100||/[&%#;\\]/.test(input.pickupLocation))throw fail("DELHIVERY_REVERSE_PICKUP_INPUT_INVALID",422);
 const fingerprint=hash({packageWeightKg:input.packageWeightKg,lengthCm:input.lengthCm,widthCm:input.widthCm,heightCm:input.heightCm,pickupLocation:input.pickupLocation.trim(),ewaybill:input.ewaybill??null});
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT r.id AS "requestId",r.status AS "requestStatus",r.request_type AS "requestType",r.order_id AS "orderId",o.order_number AS "orderNumber",o.placed_at AS "placedAt",s.name AS "storeName",d.id AS "deliveryId",d.status AS "deliveryStatus",d.recipient_name AS "recipientName",d.recipient_phone AS "recipientPhone",d.address_snapshot AS "addressSnapshot"
   FROM commerce.order_cancellation_requests r JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id JOIN store.stores s ON s.id=r.store_id AND s.tenant_id=r.tenant_id
   JOIN delivery.deliveries d ON d.tenant_id=o.tenant_id AND d.order_id=o.id AND d.store_id=o.store_id
   WHERE r.tenant_id=:t AND r.store_id=:store AND r.id=:request AND r.request_type='return' FOR UPDATE OF r`,{replacements:{t:tenantId,store:storeId,request:requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("RETURN_REQUEST_NOT_FOUND",404);
  const request=rows[0];if(request.requestStatus!=="approved")throw fail("RETURN_REQUEST_MUST_BE_APPROVED",409);
  if(!["delivered","awaiting_recipient_proof"].includes(String(request.deliveryStatus)))throw fail("RETURN_ORDER_NOT_DELIVERED",409);
  const proof=await sequelize.query<any>("SELECT id FROM commerce.order_return_delivery_proof_links WHERE tenant_id=:t AND request_id=:r",{replacements:{t:tenantId,r:requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!proof.length)throw fail("RETURN_DELIVERY_PROOF_REQUIRED",409);
  const inspected=await sequelize.query<any>("SELECT id FROM commerce.order_return_inspection_completions WHERE tenant_id=:t AND request_id=:r",{replacements:{t:tenantId,r:requestId},type:QueryTypes.SELECT,transaction:tx});
  if(inspected.length)throw fail("RETURN_ALREADY_INSPECTED",409);
  const existing=await sequelize.query<any>("SELECT id,status,tracking_code AS \"trackingCode\",provider_status AS \"providerStatus\",idempotency_key AS \"idempotencyKey\",request_fingerprint AS \"requestFingerprint\" FROM delivery.carrier_return_shipments WHERE tenant_id=:t AND return_request_id=:r AND carrier_code='delhivery' FOR UPDATE",{replacements:{t:tenantId,r:requestId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){
   const row=existing[0];
   if(row.idempotencyKey===input.idempotencyKey&&row.requestFingerprint!==fingerprint)throw fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_RETURN_PACKAGE",409);
   if(["created","tracking","delivered_to_warehouse"].includes(row.status))return {replay:true,row,request};
   if(["outcome_unknown","manual_review","cancelled"].includes(row.status))throw fail("DELHIVERY_REVERSE_PICKUP_REQUIRES_MANUAL_REVIEW",409);
   if(row.status==="creating"&&row.idempotencyKey!==input.idempotencyKey)throw fail("DELHIVERY_REVERSE_PICKUP_CREATION_IN_PROGRESS",409);
   if(row.status==="failed"){
    await sequelize.query(`UPDATE delivery.carrier_return_shipments SET idempotency_key=:key,request_fingerprint=:fingerprint,status='creating',provider_status=NULL,provider_order_id=NULL,provider_shipment_id=NULL,tracking_code=NULL,last_http_status=NULL,last_error=NULL,pickup_location=:pickup,package_weight_kg=:weight,package_length_cm=:length,package_width_cm=:width,package_height_cm=:height,requested_by=:actor,updated_at=now() WHERE tenant_id=:t AND id=:id`,{replacements:{key:input.idempotencyKey,fingerprint,pickup:input.pickupLocation.trim(),weight:input.packageWeightKg,length:input.lengthCm,width:input.widthCm,height:input.heightCm,actor:actorId,t:tenantId,id:row.id},transaction:tx});
    return {replay:false,row:{id:row.id},request};
   }
  }
  const created=await sequelize.query<any>(`INSERT INTO delivery.carrier_return_shipments(tenant_id,store_id,return_request_id,order_id,idempotency_key,request_fingerprint,status,pickup_location,package_weight_kg,package_length_cm,package_width_cm,package_height_cm,requested_by)
   VALUES(:t,:store,:request,:order,:key,:fingerprint,'creating',:pickup,:weight,:length,:width,:height,:actor) RETURNING id`,{replacements:{t:tenantId,store:storeId,request:requestId,order:request.orderId,key:input.idempotencyKey,fingerprint,pickup:input.pickupLocation.trim(),weight:input.packageWeightKg,length:input.lengthCm,width:input.widthCm,height:input.heightCm,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  return {replay:false,row:{id:created[0].id},request};
 });
 if(claim.replay)return {id:claim.row.id,status:claim.row.status,trackingCode:claim.row.trackingCode,providerStatus:claim.row.providerStatus,replayed:true};
 let requestStarted=false;
 try{
  const request=claim.request;
  const address=typeof request.addressSnapshot==="string"?JSON.parse(request.addressSnapshot):request.addressSnapshot??{};
  const name=clean(String(request.recipientName??"")),digits=String(request.recipientPhone??"").replace(/\D/g,""),phone=digits.length===12&&digits.startsWith("91")?digits.slice(2):digits.length===11&&digits.startsWith("0")?digits.slice(1):digits;
  const pincode=String(address.postalCode??address.pincode??"");
  const addressLine=clean([address.line1,address.line2,address.locality].filter(Boolean).join(", "));
  const city=clean(String(address.city??address.district??""));
  const state=clean(String(address.stateName??stateNames[String(address.stateCode??"").toUpperCase()]??""));
  if(!name||!addressLine||!city||!state||!/^[6-9]\d{9}$/.test(phone)||!/^\d{6}$/.test(pincode))throw fail("RETURN_PICKUP_CUSTOMER_ADDRESS_INCOMPLETE",422);
  const lines=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT rl.quantity::text AS quantity,ol.product_name AS "productName",ol.hsn_sac_code AS "hsnSacCode",ol.unit_price_minor::text AS "unitPriceMinor"
   FROM commerce.order_return_requested_lines rl JOIN commerce.order_lines ol ON ol.id=rl.order_line_id AND ol.tenant_id=rl.tenant_id
   WHERE rl.tenant_id=:t AND rl.request_id=:r ORDER BY rl.created_at,ol.line_number`,{replacements:{t:tenantId,r:requestId},type:QueryTypes.SELECT,transaction:tx}));
  if(!lines.length||lines.some((line:any)=>!Number.isInteger(Number(line.quantity))||Number(line.quantity)<1||Number(line.quantity)>5000||!/^\d{4}(?:\d{2})?(?:\d{2})?$/.test(String(line.hsnSacCode??""))))throw fail("RETURN_PICKUP_HSN_OR_QUANTITY_INVALID",422);
  const quantity=lines.reduce((sum:number,line:any)=>sum+Number(line.quantity),0);if(quantity>5000)throw fail("RETURN_PICKUP_QUANTITY_LIMIT_EXCEEDED",422);
  const hsnCode=lines.flatMap((line:any)=>Array.from({length:Number(line.quantity)},()=>String(line.hsnSacCode))).join(",");
  const totalMinor=lines.reduce((sum:bigint,line:any)=>sum+BigInt(line.unitPriceMinor)*BigInt(Number(line.quantity)),0n);
  const totalAmount=Number(totalMinor)/100;
  const credentials=await getDelhiveryCredentials(tenantId);
  const serviceability=await checkDelhiveryPincodeServiceability(tenantId,pincode);
  if(!serviceability.serviceable)throw fail("DELHIVERY_REVERSE_PICKUP_PINCODE_NOT_SERVICEABLE",422);
  const orderId="RVP-"+storeId.replace(/-/g,"").slice(0,8)+"-"+requestId.replace(/-/g,"").slice(0,12);
  const providerInput={clientName:credentials.clientName,sellerGstTin:credentials.sellerGstTin,orderId,orderDate:new Date(request.placedAt).toISOString().slice(0,10),name,address:addressLine,city,state,pincode,phone,country:"India",productsDescription:clean(lines.map((line:any)=>String(line.productName)+" x"+String(line.quantity)).join(", ")).slice(0,250),quantity,hsnCode,totalAmount,codAmount:0,weightGrams:Math.round(input.packageWeightKg*1000),lengthCm:input.lengthCm,widthCm:input.widthCm,heightCm:input.heightCm,sellerName:clean(String(request.storeName)),pickupLocation:input.pickupLocation.trim(),paymentMode:"Pickup" as const,packageType:"Pickup" as const,ewaybill:input.ewaybill,invoiceReference:orderId};
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_return_shipments SET status='failed',last_error='DELHIVERY_REVERSE_PICKUP_PREFLIGHT',updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:claim.row.id},transaction:tx}));
  requestStarted=true;
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_return_shipments SET status='outcome_unknown',provider_status='manifest_requested',provider_order_id=:orderId,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:claim.row.id,orderId},transaction:tx}));
  const result=await manifestDelhiveryShipment(tenantId,providerInput);
  await withTenantTransaction(tenantId,async tx=>{
   await sequelize.query("UPDATE delivery.carrier_return_shipments SET status='created',provider_status=:providerStatus,provider_shipment_id=:providerShipmentId,tracking_code=:trackingCode,provider_payload_hash=:hash,last_http_status=200,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:claim.row.id,providerStatus:result.status,providerShipmentId:result.providerShipmentId,trackingCode:result.trackingCode,hash:hash(result),},transaction:tx});
   await sequelize.query(`INSERT INTO delivery.carrier_return_shipment_events(tenant_id,return_shipment_id,event_type,to_status,provider_status,payload_hash,actor_user_id,note,metadata)
    VALUES(:t,:id,'reverse_pickup_manifested','created',:providerStatus,:hash,:actor,'Delhivery reverse pickup created',CAST(:metadata AS jsonb))`,{replacements:{t:tenantId,id:claim.row.id,providerStatus:result.status,hash:hash(result),actor:actorId,metadata:JSON.stringify({trackingCode:result.trackingCode,providerOrderId:orderId})},transaction:tx});
  });
  return {id:claim.row.id,status:"created",trackingCode:result.trackingCode,providerStatus:result.status,replayed:false};
 }catch(error){
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE delivery.carrier_return_shipments SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{t:tenantId,id:claim.row.id,status:requestStarted?"outcome_unknown":"failed",error:error instanceof Error?error.message.slice(0,180):"DELHIVERY_REVERSE_PICKUP_FAILED"},transaction:tx}));
  throw error;
 }
}

export async function refreshDelhiveryReversePickup(tenantId:string,storeId:string,returnShipmentId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,tracking_code AS \"trackingCode\",status,provider_status AS \"providerStatus\" FROM delivery.carrier_return_shipments WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{t:tenantId,s:storeId,id:returnShipmentId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)throw fail("DELHIVERY_RETURN_PICKUP_NOT_FOUND",404);
 const row=rows[0];if(!row.trackingCode)throw fail("DELHIVERY_RETURN_PICKUP_WAYBILL_UNAVAILABLE",409);
 const tracking=await trackDelhiveryWaybill(tenantId,String(row.trackingCode));
 if(!tracking.found)throw fail("DELHIVERY_RETURN_PICKUP_TRACKING_NOT_FOUND",404);
 const next=reverseStatus(tracking.currentStatus);
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE delivery.carrier_return_shipments SET status=:status,provider_status=:providerStatus,last_error=NULL,updated_at=now() WHERE tenant_id=:t AND store_id=:s AND id=:id",{replacements:{status:next,providerStatus:tracking.currentStatus,t:tenantId,s:storeId,id:returnShipmentId},transaction:tx});
  for(const event of tracking.events)await sequelize.query(`INSERT INTO delivery.carrier_return_shipment_events(tenant_id,return_shipment_id,event_type,to_status,provider_status,provider_event_id,payload_hash,note,metadata,occurred_at)
   VALUES(:t,:id,'provider_tracking_scan',:status,:provider,:eventId,:hash,:note,CAST(:metadata AS jsonb),COALESCE(:occurredAt::timestamptz,now())) ON CONFLICT(tenant_id,provider_event_id) DO NOTHING`,{replacements:{t:tenantId,id:returnShipmentId,status:reverseStatus(event.status),provider:event.status,eventId:hash(event),hash:hash(event),note:event.note,metadata:JSON.stringify({location:event.location,nslCode:event.nslCode}),occurredAt:event.occurredAt},transaction:tx});
 });
 return {id:returnShipmentId,status:next,providerStatus:tracking.currentStatus,trackingCode:tracking.waybill,firstPendingDate:tracking.firstPendingDate};
}

export async function applyDelhiveryReversePickupWebhook(tenantId:string,trackingCode:string,eventId:string,status:string,note:string,payload:unknown,occurredAt?:string|null){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT id,status FROM delivery.carrier_return_shipments WHERE tenant_id=:t AND carrier_code='delhivery' AND tracking_code=:tracking",{replacements:{t:tenantId,tracking:trackingCode},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)return false;
 const row=rows[0],next=reverseStatus(status),payloadHash=hash(payload);
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE delivery.carrier_return_shipments SET status=:status,provider_status=:providerStatus,updated_at=now() WHERE tenant_id=:t AND id=:id",{replacements:{status:next,providerStatus:status,t:tenantId,id:row.id},transaction:tx});
  await sequelize.query(`INSERT INTO delivery.carrier_return_shipment_events(tenant_id,return_shipment_id,event_type,from_status,to_status,provider_status,provider_event_id,payload_hash,note,metadata,occurred_at)
   VALUES(:t,:id,'provider_webhook',:from,:to,:provider,:eventId,:hash,:note,CAST(:metadata AS jsonb),COALESCE(:occurredAt::timestamptz,now())) ON CONFLICT(tenant_id,provider_event_id) DO NOTHING`,{replacements:{t:tenantId,id:row.id,from:row.status,to:next,provider:status,eventId,hash:payloadHash,note,metadata:JSON.stringify({trackingCode}),occurredAt:occurredAt??null},transaction:tx});
 });
 return true;
}

export async function getCustomerDelhiveryReversePickup(tenantId:string,requestId:string){
 const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,status,provider_status AS "providerStatus",tracking_code AS "trackingCode",pickup_location AS "pickupLocation",created_at AS "createdAt",updated_at AS "updatedAt"
  FROM delivery.carrier_return_shipments WHERE tenant_id=:t AND return_request_id=:r AND carrier_code='delhivery'`,{replacements:{t:tenantId,r:requestId},type:QueryTypes.SELECT,transaction:tx}));
 return rows[0]??null;
}
