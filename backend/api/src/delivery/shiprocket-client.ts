import { createHash } from "node:crypto";
import { getShiprocketCredentials } from "./credential-vault.js";

const API_ORIGIN = "https://apiv2.shiprocket.in";
const TOKEN_REFRESH_SKEW_MS = 60 * 60 * 1000;
const TOKEN_MAX_AGE_MS = 10 * 24 * 60 * 60 * 1000;
const RESPONSE_LIMIT = 1024 * 1024;

type Credentials = { email: string; password: string };
type TokenEntry = { token: string; expiresAt: number };
type ShiprocketEnvelope = { status?: number; message?: string; data?: any; [key: string]: any };
export type ShiprocketOrderInput = {
  orderId: string; orderDate: string; pickupLocation: string; channelId?: string;
  billingCustomerName: string; billingLastName?: string; billingAddress: string;
  billingAddress2?: string; billingCity: string; billingPincode: string;
  billingState: string; billingCountry?: string; billingEmail: string; billingPhone: string;
  shippingIsBilling: boolean; shippingCustomerName?: string; shippingLastName?: string;
  shippingAddress?: string; shippingAddress2?: string; shippingCity?: string;
  shippingPincode?: string; shippingState?: string; shippingCountry?: string;
  orderItems: Array<{ name: string; sku: string; units: number; sellingPrice: number; discount?: number; tax?: number; hsn?: number }>;
  paymentMethod: "Prepaid" | "COD"; subTotal: number; length: number; breadth: number; height: number; weight: number;
};

const tokenCache = new Map<string, TokenEntry>();
const pendingAuth = new Map<string, Promise<string>>();
const fail = (code: string, statusCode = 502) => Object.assign(new Error(code), { statusCode });
const validText = (v: unknown, max = 200) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
const validNumber = (v: unknown, min = 0) => typeof v === "number" && Number.isFinite(v) && v > min;

async function credentialsFor(tenantId: string): Promise<Credentials> {
  try { return await getShiprocketCredentials(tenantId); }
  catch (error) { if (error instanceof Error && error.message === "SHIPROCKET_NOT_CONFIGURED") throw fail("SHIPROCKET_NOT_CONFIGURED",503); if (error instanceof Error && error.message === "SHIPROCKET_CREDENTIALS_DISABLED") throw fail("SHIPROCKET_CREDENTIALS_DISABLED",409); throw fail("SHIPROCKET_CREDENTIAL_VAULT_UNAVAILABLE",503); }
}

function credentialKey(tenantId: string, credentials: Credentials) {
  return createHash("sha256").update(tenantId + ":" + credentials.email + ":" + credentials.password).digest("hex");
}

async function parseResponse(response: Response): Promise<ShiprocketEnvelope> {
  const length = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > RESPONSE_LIMIT) throw fail("SHIPROCKET_RESPONSE_TOO_LARGE");
  const raw = await response.text();
  if (raw.length > RESPONSE_LIMIT) throw fail("SHIPROCKET_RESPONSE_TOO_LARGE");
  if (!raw.trim() && response.ok) return {};
  let body: any;
  try { body = JSON.parse(raw); } catch { throw fail("SHIPROCKET_RESPONSE_INVALID_JSON"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw fail("SHIPROCKET_RESPONSE_INVALID");
  if (!response.ok) {
    const error = fail("SHIPROCKET_HTTP_" + response.status);
    (error as any).providerMessage = validText(body.message, 500) ? body.message : undefined;
    throw error;
  }
  return body;
}

async function authenticate(tenantId: string): Promise<string> {
  const credentials = await credentialsFor(tenantId);
  const key = credentialKey(tenantId, credentials);
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt - TOKEN_REFRESH_SKEW_MS > Date.now()) return cached.token;
  const pending = pendingAuth.get(key);
  if (pending) return pending;
  const operation = (async () => {
    const response = await fetch(API_ORIGIN + "/v1/external/auth/login", {
      method: "POST", headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(credentials), signal: AbortSignal.timeout(15000)
    });
    const payload = await parseResponse(response);
    const token = payload.token ?? payload.data?.token;
    if (!validText(token, 4096)) throw fail("SHIPROCKET_AUTH_TOKEN_MISSING");
    tokenCache.set(key, { token, expiresAt: Date.now() + TOKEN_MAX_AGE_MS - TOKEN_REFRESH_SKEW_MS });
    return token;
  })();
  pendingAuth.set(key, operation);
  try { return await operation; } finally { pendingAuth.delete(key); }
}

async function call(tenantId: string, path: string, method: "GET" | "POST", body?: unknown): Promise<ShiprocketEnvelope> {
  if (!path.startsWith("/v1/external/") || path.includes("..")) throw fail("SHIPROCKET_PATH_INVALID", 500);
  const token = await authenticate(tenantId);
  const response = await fetch(API_ORIGIN + path, {
    method, headers: { accept: "application/json", authorization: "Bearer " + token,
      ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000)
  });
  return parseResponse(response);
}

export function mapShiprocketOrder(input: ShiprocketOrderInput) {
  if (!validText(input.orderId, 50) || !validText(input.orderDate, 30) || !validText(input.pickupLocation, 100) ||
      !validText(input.billingCustomerName, 100) || !validText(input.billingAddress, 200) ||
      !validText(input.billingCity, 100) || !validText(input.billingPincode, 12) ||
      !validText(input.billingState, 100) || !validText(input.billingEmail, 254) ||
      !validText(input.billingPhone, 20) || !Array.isArray(input.orderItems) || input.orderItems.length < 1 ||
      !validNumber(input.subTotal) || !validNumber(input.length) || !validNumber(input.breadth) ||
      !validNumber(input.height) || !validNumber(input.weight))
    throw fail("SHIPROCKET_ORDER_INPUT_INVALID", 422);
  if (input.orderItems.some(item => !validText(item.name, 200) || !validText(item.sku, 100) ||
      !Number.isInteger(item.units) || item.units < 1 || !validNumber(item.sellingPrice)))
    throw fail("SHIPROCKET_ORDER_ITEMS_INVALID", 422);
  const shipping = input.shippingIsBilling ? {
    shipping_is_billing: true, shipping_customer_name: input.billingCustomerName,
    shipping_last_name: input.billingLastName ?? "", shipping_address: input.billingAddress,
    shipping_address_2: input.billingAddress2 ?? "", shipping_city: input.billingCity,
    shipping_pincode: input.billingPincode, shipping_state: input.billingState,
    shipping_country: input.billingCountry ?? "India", shipping_email: input.billingEmail,
    shipping_phone: input.billingPhone
  } : {
    shipping_is_billing: false, shipping_customer_name: input.shippingCustomerName ?? "",
    shipping_last_name: input.shippingLastName ?? "", shipping_address: input.shippingAddress ?? "",
    shipping_address_2: input.shippingAddress2 ?? "", shipping_city: input.shippingCity ?? "",
    shipping_pincode: input.shippingPincode ?? "", shipping_state: input.shippingState ?? "",
    shipping_country: input.shippingCountry ?? "India", shipping_email: input.billingEmail,
    shipping_phone: input.billingPhone
  };
  if (!input.shippingIsBilling && (!validText(input.shippingCustomerName, 100) ||
      !validText(input.shippingAddress, 200) || !validText(input.shippingCity, 100) ||
      !validText(input.shippingPincode, 12) || !validText(input.shippingState, 100)))
    throw fail("SHIPROCKET_SHIPPING_ADDRESS_INVALID", 422);
  return {
    order_id: input.orderId.trim(), order_date: input.orderDate, pickup_location: input.pickupLocation.trim(),
    ...(input.channelId ? { channel_id: input.channelId } : {}),
    billing_customer_name: input.billingCustomerName, billing_last_name: input.billingLastName ?? "",
    billing_address: input.billingAddress, billing_address_2: input.billingAddress2 ?? "",
    billing_city: input.billingCity, billing_pincode: input.billingPincode, billing_state: input.billingState,
    billing_country: input.billingCountry ?? "India", billing_email: input.billingEmail, billing_phone: input.billingPhone,
    ...shipping,
    order_items: input.orderItems.map(item => ({ name: item.name, sku: item.sku, units: item.units,
      selling_price: item.sellingPrice, discount: item.discount ?? 0, tax: item.tax ?? 0, hsn: item.hsn ?? 0 })),
    payment_method: input.paymentMethod, sub_total: input.subTotal,
    length: input.length, breadth: input.breadth, height: input.height, weight: input.weight
  };
}


export async function testShiprocketCredentials(credentials: {email:string;password:string}) {
  if (!validText(credentials.email,254) || !validText(credentials.password,512)) throw fail("SHIPROCKET_CREDENTIALS_INVALID",422);
  const response=await fetch(API_ORIGIN+"/v1/external/auth/login",{method:"POST",headers:{accept:"application/json","content-type":"application/json"},body:JSON.stringify(credentials),signal:AbortSignal.timeout(15000)});
  const payload=await parseResponse(response);
  if(!validText(payload.token??payload.data?.token,4096)) throw fail("SHIPROCKET_AUTH_TOKEN_MISSING");
  return {connected:true};
}

export async function checkShiprocketServiceability(tenantId: string, input: {
  pickupPostcode: string; deliveryPostcode: string; weight: number; cod: boolean; declaredValue?: number; }): Promise<any> {
  if (!/^\d{6}$/.test(input.pickupPostcode) || !/^\d{6}$/.test(input.deliveryPostcode) ||
      !validNumber(input.weight) || (input.declaredValue !== undefined && !validNumber(input.declaredValue)))
    throw fail("SHIPROCKET_SERVICEABILITY_INPUT_INVALID", 422);
  const query = new URLSearchParams({ pickup_postcode: input.pickupPostcode,
    delivery_postcode: input.deliveryPostcode, weight: String(input.weight), cod: input.cod ? "1" : "0" });
  if (input.declaredValue !== undefined) query.set("declared_value", String(input.declaredValue));
  const result = await call(tenantId, "/v1/external/courier/serviceability/?" + query.toString(), "GET");
  return result.data?.available_courier_companies ?? result.data ?? [];
}

export async function createShiprocketOrder(tenantId: string, input: ShiprocketOrderInput) {
  const result = await call(tenantId, "/v1/external/orders/create/adhoc", "POST", mapShiprocketOrder(input));
  const orderId = result.order_id ?? result.data?.order_id;
  const shipmentId = result.shipment_id ?? result.data?.shipment_id;
  if (!Number.isInteger(Number(orderId)) || !Number.isInteger(Number(shipmentId)))
    throw fail("SHIPROCKET_ORDER_RESPONSE_INVALID");
  return { orderId: String(orderId), shipmentId: String(shipmentId), raw: result };
}

export async function assignShiprocketAwb(tenantId: string, shipmentId: number, courierId?: number) {
  if (!Number.isInteger(shipmentId) || shipmentId <= 0 || (courierId !== undefined && (!Number.isInteger(courierId) || courierId <= 0)))
    throw fail("SHIPROCKET_AWB_INPUT_INVALID", 422);
  const result = await call(tenantId, "/v1/external/courier/assign/awb", "POST",
    { shipment_id: shipmentId, ...(courierId === undefined ? {} : { courier_id: courierId }) });
  const data = result.response?.data ?? result.data ?? result;
  const awb = data.awb_code ?? data.awb;
  if (!validText(String(awb ?? ""), 80)) throw fail("SHIPROCKET_AWB_RESPONSE_INVALID");
  return { awb: String(awb), courierName: data.courier_name ?? null, raw: result };
}

export async function requestShiprocketPickup(tenantId: string, shipmentId: number) {
  if (!Number.isInteger(shipmentId) || shipmentId <= 0) throw fail("SHIPROCKET_PICKUP_INPUT_INVALID", 422);
  return call(tenantId, "/v1/external/courier/generate/pickup", "POST", { shipment_id: [shipmentId] });
}

export async function trackShiprocketAwb(tenantId: string, awb: string) {
  if (!validText(awb, 80)) throw fail("SHIPROCKET_TRACKING_AWB_INVALID", 422);
  return call(tenantId, "/v1/external/courier/track/awb/" + encodeURIComponent(awb.trim()), "GET");
}

export async function cancelShiprocketOrders(tenantId: string, orderIds: number[]) {
  if (!Array.isArray(orderIds) || orderIds.length < 1 || orderIds.length > 50 ||
      orderIds.some(id => !Number.isInteger(id) || id <= 0)) throw fail("SHIPROCKET_CANCEL_INPUT_INVALID", 422);
  return call(tenantId, "/v1/external/orders/cancel", "POST", { ids: orderIds });
}

export async function generateShiprocketLabel(tenantId: string, shipmentId: number) {
  if (!Number.isInteger(shipmentId) || shipmentId <= 0) throw fail("SHIPROCKET_LABEL_INPUT_INVALID", 422);
  const result = await call(tenantId, "/v1/external/courier/generate/label", "POST", { shipment_id: [shipmentId] });
  const data = result.label_url ? result : result.data ?? result;
  const labelUrl = data.label_url ?? data.labelUrl ?? data.url ?? null;
  if (labelUrl !== null && !validText(labelUrl, 2048)) throw fail("SHIPROCKET_LABEL_RESPONSE_INVALID");
  return { labelUrl, raw: result };
}

export async function getShiprocketShipmentDetails(tenantId: string, shipmentId: number) {
  if (!Number.isInteger(shipmentId) || shipmentId <= 0) throw fail("SHIPROCKET_SHIPMENT_ID_INVALID", 422);
  return call(tenantId, "/v1/external/shipments/" + shipmentId, "GET");
}
export async function trackShiprocketShipment(tenantId: string, shipmentId: number) {
  if (!Number.isInteger(shipmentId) || shipmentId <= 0) throw fail("SHIPROCKET_TRACKING_SHIPMENT_INVALID", 422);
  return call(tenantId, "/v1/external/courier/track/shipment/" + shipmentId, "GET");
}

export async function cancelShiprocketShipmentByAwb(tenantId:string,awb:string){if(!validText(awb,80))throw fail("SHIPROCKET_CANCEL_AWB_INVALID",422);return call(tenantId,"/v1/external/orders/cancel/shipment/awbs","POST",{awbs:[awb.trim()]});}
export async function listShiprocketNdr(tenantId:string,input:{page:number;perPage:number;from?:string;to?:string;search?:string}){if(!Number.isInteger(input.page)||input.page<1||input.page>10000||!Number.isInteger(input.perPage)||input.perPage<1||input.perPage>100||((input.from!==undefined)&&!/^\d{4}-\d{2}-\d{2}$/.test(input.from))||((input.to!==undefined)&&!/^\d{4}-\d{2}-\d{2}$/.test(input.to))||(input.search!==undefined&&!validText(input.search,80)))throw fail("SHIPROCKET_NDR_QUERY_INVALID",422);const q=new URLSearchParams({page:String(input.page),per_page:String(input.perPage)});if(input.from)q.set("from",input.from);if(input.to)q.set("to",input.to);if(input.search)q.set("search",input.search.trim());return call(tenantId,"/v1/external/ndr/all?"+q.toString(),"GET");}
export async function getShiprocketNdrDetails(tenantId:string,awb:string){if(!validText(awb,80))throw fail("SHIPROCKET_NDR_AWB_INVALID",422);return call(tenantId,"/v1/external/ndr/"+encodeURIComponent(awb.trim()),"GET");}
export async function actShiprocketNdr(tenantId:string,awb:string,input:{action:"re-attempt"|"return";comments:string;phone?:string;address1?:string;address2?:string;deferredDate?:string}){if(!validText(awb,80)||!validText(input.comments,500)||input.comments.trim().length<10||!["re-attempt","return"].includes(input.action)||(input.phone!==undefined&&!/^\\+?[0-9]{8,15}$/.test(input.phone))||(input.address1!==undefined&&!validText(input.address1,200))||(input.address2!==undefined&&!validText(input.address2,200))||(input.deferredDate!==undefined&&!/^\d{4}-\d{2}-\d{2}$/.test(input.deferredDate)))throw fail("SHIPROCKET_NDR_ACTION_INVALID",422);return call(tenantId,"/v1/external/ndr/"+encodeURIComponent(awb.trim())+"/action","POST",{action:input.action,comments:input.comments.trim(),...(input.phone?{phone:input.phone}:{}),...(input.address1?{address1:input.address1}:{}),...(input.address2?{address2:input.address2}:{}),...(input.deferredDate?{deferred_date:input.deferredDate}:{})});}

export async function findShiprocketOrderByChannelOrderId(tenantId:string,channelOrderId:string){
 if(!validText(channelOrderId,50))throw fail("SHIPROCKET_CHANNEL_ORDER_ID_INVALID",422);
 const q=new URLSearchParams({filter_by:"channel_order_id",filter:channelOrderId.trim()});
 const result=await call(tenantId,"/v1/external/orders?"+q.toString(),"GET");
 const root:any=result.data??result;
 const candidates=Array.isArray(root)?root:[root.data,root.orders,root.items,result.data?.data,result.data?.orders].find(Array.isArray)??[];
 const matches=candidates.filter((row:any)=>String(row.channel_order_id??row.channelOrderId??"").trim()===channelOrderId.trim());
 return matches.map((row:any)=>{const shipments=Array.isArray(row.shipments)?row.shipments:row.shipment?[row.shipment]:[];const shipment=shipments[0]??{};return {channelOrderId:String(row.channel_order_id??row.channelOrderId??""),providerOrderId:String(row.id??row.order_id??""),providerShipmentId:String(row.shipment_id??shipment.id??shipment.shipment_id??""),shipmentCount:shipments.length||((row.shipment_id??shipment.id??shipment.shipment_id)?1:0),trackingCode:String(row.awb??row.awb_code??shipment.awb??shipment.awb_code??""),courierName:String(row.courier_name??shipment.courier_name??"")};});
}

export async function getShiprocketAccountStatement(tenantId:string,input:{page:number;perPage:number;from:string;to:string}){if(!Number.isInteger(input.page)||input.page<1||input.page>10000||!Number.isInteger(input.perPage)||input.perPage<1||input.perPage>100||!/^\d{4}-\d{2}-\d{2}$/.test(input.from)||!/^\d{4}-\d{2}-\d{2}$/.test(input.to)||input.from>input.to)throw fail("SHIPROCKET_STATEMENT_QUERY_INVALID",422);const q=new URLSearchParams({page:String(input.page),per_page:String(input.perPage),from:input.from,to:input.to});return call(tenantId,"/v1/external/account/details/statement?"+q.toString(),"GET");}
export async function getShiprocketAccountDiscrepancies(tenantId:string){return call(tenantId,"/v1/external/billing/discrepancy","GET");}
