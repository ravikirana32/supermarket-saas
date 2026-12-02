import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
function fail(code:string,statusCode=404):never{throw Object.assign(new Error(code),{statusCode});}

export async function getTenantSubscriptionPaymentHistory(tenantId:string){
 return sequelize.query(`SELECT a.id AS "attemptId",a.invoice_id AS "invoiceId",i.invoice_number AS "invoiceNumber",
  a.provider_code AS "providerCode",a.status,a.amount_minor::text AS "amountMinor",a.currency_code AS "currencyCode",
  a.provider_reference AS "providerReference",a.failure_code AS "failureCode",a.created_at AS "createdAt",
  a.confirmed_at AS "confirmedAt",a.failed_at AS "failedAt",a.provider_session_id AS "providerSessionId",
  a.session_expires_at AS "sessionExpiresAt",a.session_last_error_code AS "sessionLastErrorCode"
  FROM platform.subscription_payment_attempts a JOIN platform.subscription_invoices i ON i.id=a.invoice_id
  WHERE i.tenant_id=:tenantId ORDER BY a.created_at DESC LIMIT 250`,
  {replacements:{tenantId},type:QueryTypes.SELECT});
}

export async function getTenantSubscriptionInvoiceDetail(tenantId:string,invoiceId:string){
 const rows=await sequelize.query<any>(`SELECT i.id,i.invoice_number,i.status,i.invoice_kind,i.currency_code,
  i.subtotal_minor::text subtotal_minor,i.tax_minor::text tax_minor,i.total_minor::text total_minor,
  i.period_start,i.period_end,i.due_at,i.paid_at,i.created_at,
  to_jsonb(tax)-'invoice_id' AS gst_snapshot,
  to_jsonb(profile)-'tenant_id' AS buyer_profile,
  to_jsonb(settings)-'singleton_id' AS seller_profile,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('description',l.description,'quantity',l.quantity::text,
   'unitAmountMinor',l.unit_amount_minor::text,'amountMinor',l.amount_minor::text) ORDER BY l.id)
   FROM platform.subscription_invoice_lines l WHERE l.invoice_id=i.id),'[]'::jsonb) lines,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'providerCode',a.provider_code,'status',a.status,
   'amountMinor',a.amount_minor::text,'currencyCode',a.currency_code,'providerReference',a.provider_reference,
   'failureCode',a.failure_code,'createdAt',a.created_at,'confirmedAt',a.confirmed_at,'failedAt',a.failed_at)
   ORDER BY a.created_at DESC) FROM platform.subscription_payment_attempts a WHERE a.invoice_id=i.id),'[]'::jsonb) payments
  FROM platform.subscription_invoices i
  LEFT JOIN platform.subscription_invoice_tax_snapshots tax ON tax.invoice_id=i.id
  LEFT JOIN platform.tenant_billing_profiles profile ON profile.tenant_id=i.tenant_id
  LEFT JOIN platform.finance_settings settings ON settings.singleton_id=1
  WHERE i.id=:invoiceId AND i.tenant_id=:tenantId LIMIT 1`,
  {replacements:{invoiceId,tenantId},type:QueryTypes.SELECT});
 if(!rows.length)fail("SUBSCRIPTION_INVOICE_NOT_FOUND");
 return rows[0];
}
