import { createHash } from "node:crypto";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";

function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export type HeldCart={warehouseId:string;stockLocationId:string;customerReference?:string|null;promotionCode?:string|null;lines:Array<{variantId:string;quantity:string;name?:string;sku?:string}>};
export function validateHeldCart(cart:HeldCart){
 if(!cart||!Array.isArray(cart.lines)||cart.lines.length<1||cart.lines.length>100)fail("HELD_SALE_LINES_REQUIRED",400);
 if(!/^[0-9a-f-]{36}$/i.test(cart.warehouseId)||!/^[0-9a-f-]{36}$/i.test(cart.stockLocationId))fail("HELD_SALE_LOCATION_REQUIRED",400);
 for(const line of cart.lines)if(!/^[0-9a-f-]{36}$/i.test(line.variantId)||!/^\d{1,9}(\.\d{1,3})?$/.test(line.quantity)||Number(line.quantity)<=0)fail("HELD_SALE_LINE_INVALID",400);
}
export async function holdSale(tenantId:string,storeId:string,terminalId:string,cashierId:string,input:{cart:HeldCart;idempotencyKey:string}){
 validateHeldCart(input.cart);if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_IDEMPOTENCY_KEY",400);
 const fingerprint=hash({storeId,terminalId,cashierId,cart:input.cart});
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:`${tenantId}:held-sale:${input.idempotencyKey}`},transaction:tx});
  const old=await sequelize.query<any>(`SELECT id,status,hold_number,request_fingerprint FROM billing.held_sales WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(old.length){if(old[0].request_fingerprint!==fingerprint)fail("HELD_SALE_IDEMPOTENCY_CONFLICT");return {...old[0],replayed:true};}
  const rows=await sequelize.query<any>(`INSERT INTO billing.held_sales(tenant_id,store_id,terminal_id,cashier_user_id,customer_reference,cart_snapshot,idempotency_key,request_fingerprint)
   VALUES(:tenantId,:storeId,:terminalId,:cashierId,:customer,CAST(:snapshot AS jsonb),:key,:fingerprint) RETURNING id,status,hold_number,held_at`,
   {replacements:{tenantId,storeId,terminalId,cashierId,customer:input.cart.customerReference??null,snapshot:JSON.stringify(input.cart),key:input.idempotencyKey,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function listHeldSales(tenantId:string,storeId:string){return withTenantTransaction(tenantId,tx=>sequelize.query<any>(
 `SELECT id,hold_number,status,customer_reference,held_at,cart_snapshot FROM billing.held_sales WHERE tenant_id=:tenantId AND store_id=:storeId AND status='held' ORDER BY held_at`,
 {replacements:{tenantId,storeId},type:QueryTypes.SELECT,transaction:tx}));}
export async function resumeHeldSale(tenantId:string,storeId:string,id:string){return withTenantTransaction(tenantId,async tx=>{
 const rows=await sequelize.query<any>(`SELECT id,status,cart_snapshot FROM billing.held_sales WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id FOR UPDATE`,{replacements:{tenantId,storeId,id},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)fail("HELD_SALE_NOT_FOUND",404);if(rows[0].status!=="held")fail("HELD_SALE_NOT_AVAILABLE");
 await sequelize.query(`UPDATE billing.held_sales SET status='resumed',resumed_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id},transaction:tx});
 return {id,status:"resumed",cart:rows[0].cart_snapshot};
});}
export async function voidHeldSale(tenantId:string,storeId:string,id:string){return withTenantTransaction(tenantId,async tx=>{
 const rows=await sequelize.query<any>(`UPDATE billing.held_sales SET status='voided',voided_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:id AND status='held' RETURNING id,status`,{replacements:{tenantId,storeId,id},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length)fail("HELD_SALE_NOT_AVAILABLE",404);return rows[0];
});}
export async function listBillHistory(tenantId:string,storeId:string,limit:number=50){return withTenantTransaction(tenantId,tx=>sequelize.query<any>(
 `SELECT b.id,b.bill_number,b.status,b.total_minor::text,b.currency_code,b.customer_reference,b.created_at,
  COALESCE(jsonb_agg(jsonb_build_object('method',t.method,'status',t.status,'amountMinor',t.amount_minor::text)) FILTER(WHERE t.id IS NOT NULL),'[]'::jsonb) tenders
  FROM billing.bills b LEFT JOIN billing.tenders t ON t.bill_id=b.id AND t.tenant_id=b.tenant_id
  WHERE b.tenant_id=:tenantId AND b.store_id=:storeId GROUP BY b.id ORDER BY b.created_at DESC LIMIT :limit`,
 {replacements:{tenantId,storeId,limit},type:QueryTypes.SELECT,transaction:tx}));}
export async function searchPosCustomers(tenantId:string,query:string,limit:number=20){return withTenantTransaction(tenantId,tx=>sequelize.query<any>(
 `SELECT id,display_name,email,phone FROM commerce.customers WHERE tenant_id=:tenantId AND status='active'
  AND (:query='' OR display_name ILIKE :pattern OR email ILIKE :pattern OR phone ILIKE :pattern)
  ORDER BY display_name LIMIT :limit`,{replacements:{tenantId,query,pattern:`%${query}%`,limit},type:QueryTypes.SELECT,transaction:tx}));}
